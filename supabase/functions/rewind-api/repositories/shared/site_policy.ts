import type { PoolClient } from "@db/postgres";
import { RewindApiError } from "../../http/errors.ts";
import { SITE_POLICY_DEFAULTS, countContentCodePoints, parseSitePolicySetting } from "../../site_settings.ts";

type MonthlyQuota = "reviews" | "lists";

export function isWithinContentLimit(content: string, limit: number): boolean {
  return countContentCodePoints(content) <= limit;
}

export function isMonthlyQuotaReached(existingCount: number, limit: number): boolean {
  return existingCount >= limit;
}

export function shouldPendPublicContent(policy: "automatic" | "manual", isPublic: boolean): boolean {
  return policy === "manual" && isPublic;
}

async function readSetting(connection: PoolClient, key: "content_character_limit" | "monthly_review_limit" | "monthly_list_limit" | "publication_policy" | "catalog_refresh_frequency"): Promise<string> {
  await connection.queryObject({
    text: "SELECT set_config('rewind.internal_site_policy_read', 'true', TRUE)",
  });
  const result = await connection.queryObject<{ setting_value: string }>({
    text: "SELECT setting_value FROM rewind.site_settings WHERE setting_key = $1",
    args: [key],
  });
  const parsed = result.rows[0] ? parseSitePolicySetting(key, result.rows[0].setting_value) : null;
  return parsed ?? SITE_POLICY_DEFAULTS[key];
}

export async function getCatalogRefreshFrequency(connection: PoolClient): Promise<"daily" | "weekly" | "manual"> {
  const frequency = await readSetting(connection, "catalog_refresh_frequency");
  return frequency === "weekly" || frequency === "manual" ? frequency : "daily";
}

async function readNumericSetting(connection: PoolClient, key: "content_character_limit" | "monthly_review_limit" | "monthly_list_limit"): Promise<number> {
  return Number(await readSetting(connection, key));
}

export async function getMyContentUsage(connection: PoolClient, userId: number) {
  const monthlyReviewLimit = await readNumericSetting(connection, "monthly_review_limit");
  const monthlyListLimit = await readNumericSetting(connection, "monthly_list_limit");
  const contentCharacterLimit = await readNumericSetting(connection, "content_character_limit");
  const counts = await connection.queryObject<{ reviews_used: string; lists_used: string }>({
    text: `SELECT
            (SELECT COUNT(*)::text FROM rewind.reviews
             WHERE user_id = $1
               AND created_at >= date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
               AND created_at < (date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'UTC') + INTERVAL '1 month') AT TIME ZONE 'UTC') AS reviews_used,
            (SELECT COUNT(*)::text FROM rewind.lists
             WHERE user_id = $1 AND list_type = 'CUSTOM'
               AND created_at >= date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
               AND created_at < (date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'UTC') + INTERVAL '1 month') AT TIME ZONE 'UTC') AS lists_used`,
    args: [userId],
  });
  const reviewsUsed = Number(counts.rows[0]?.reviews_used ?? "0");
  const listsUsed = Number(counts.rows[0]?.lists_used ?? "0");
  return {
    monthlyReviewLimit, reviewsUsed, reviewsRemaining: Math.max(0, monthlyReviewLimit - reviewsUsed),
    monthlyListLimit, listsUsed, listsRemaining: Math.max(0, monthlyListLimit - listsUsed), contentCharacterLimit,
  };
}

export async function assertContentWithinLimit(connection: PoolClient, content: string): Promise<void> {
  const limit = await readNumericSetting(connection, "content_character_limit");
  if (!isWithinContentLimit(content, limit)) {
    throw new RewindApiError(400, "content_character_limit_exceeded");
  }
}

export async function enforceMonthlyQuota(connection: PoolClient, userId: number, quota: MonthlyQuota): Promise<void> {
  const locked = await connection.queryObject({
    text: "SELECT id FROM rewind.users WHERE id = $1 FOR UPDATE",
    args: [userId],
  });
  if (!locked.rows.length) throw new RewindApiError(404, "User not found");

  const settingKey = quota === "reviews" ? "monthly_review_limit" : "monthly_list_limit";
  const limit = await readNumericSetting(connection, settingKey);
  const count = quota === "reviews"
    ? await connection.queryObject<{ total: string }>({
      text: `SELECT COUNT(*)::text AS total FROM rewind.reviews
             WHERE user_id = $1
               AND created_at >= date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
               AND created_at < (date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'UTC') + INTERVAL '1 month') AT TIME ZONE 'UTC'`,
      args: [userId],
    })
    : await connection.queryObject<{ total: string }>({
      text: `SELECT COUNT(*)::text AS total FROM rewind.lists
             WHERE user_id = $1 AND list_type = 'CUSTOM'
               AND created_at >= date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
               AND created_at < (date_trunc('month', CURRENT_TIMESTAMP AT TIME ZONE 'UTC') + INTERVAL '1 month') AT TIME ZONE 'UTC'`,
      args: [userId],
    });
  const existingCount = Number(count.rows[0]?.total ?? "0");
  if (isMonthlyQuotaReached(existingCount, limit)) {
    throw new RewindApiError(429, quota === "reviews" ? "monthly_review_limit_reached" : "monthly_list_limit_reached");
  }
}

export async function getPublicationPolicy(connection: PoolClient): Promise<"automatic" | "manual"> {
  return await readSetting(connection, "publication_policy") === "manual" ? "manual" : "automatic";
}
