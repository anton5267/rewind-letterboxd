import type { PgConnection } from "../../runtime/database.ts";

export async function getProfileWebsite(connection: PgConnection, userId: number): Promise<string | null> {
  const result = await connection.queryObject<{ url: string }>({
    text: "SELECT url FROM rewind.user_social_links WHERE user_id = $1 AND platform = 'website'",
    args: [userId],
  });
  return result.rows[0]?.url ?? null;
}

export async function saveProfileWebsite(connection: PgConnection, userId: number, website: string | undefined) {
  if (website === undefined) return;
  await connection.queryObject({
    text: "DELETE FROM rewind.user_social_links WHERE user_id = $1 AND platform = 'website'",
    args: [userId],
  });
  if (website) {
    await connection.queryObject({
      text: "INSERT INTO rewind.user_social_links (user_id, platform, url) VALUES ($1, 'website', $2)",
      args: [userId, website],
    });
  }
}
