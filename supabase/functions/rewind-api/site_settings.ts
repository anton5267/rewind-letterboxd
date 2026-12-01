export const SITE_POLICY_DEFAULTS = {
  site_timezone: "Europe/Kyiv",
  site_font: "sf-pro-display",
  publication_policy: "automatic",
  monthly_review_limit: "999",
  monthly_list_limit: "999",
  content_character_limit: "999",
  catalog_refresh_frequency: "daily",
} as const;

export type SitePolicySettingKey = keyof typeof SITE_POLICY_DEFAULTS;

const SITE_POLICY_SETTING_KEYS = new Set<string>(Object.keys(SITE_POLICY_DEFAULTS));

export function isSitePolicySettingKey(key: string): key is SitePolicySettingKey {
  return SITE_POLICY_SETTING_KEYS.has(key);
}

export function parseSitePolicySetting(key: SitePolicySettingKey, value: string): string | null {
  const normalized = value.trim();
  if (!normalized || normalized.length > 100) return null;

  switch (key) {
    case "site_timezone": {
      try {
        new Intl.DateTimeFormat("en-US", { timeZone: normalized }).format(new Date(0));
        return normalized;
      } catch {
        return null;
      }
    }
    case "site_font":
      return normalized === "sf-pro-display" || normalized === "inter" ? normalized : null;
    case "publication_policy":
      return normalized === "automatic" || normalized === "manual" ? normalized : null;
    case "monthly_review_limit":
    case "monthly_list_limit":
    case "content_character_limit": {
      if (!/^\d+$/.test(normalized)) return null;
      const limit = Number(normalized);
      return Number.isSafeInteger(limit) && limit >= 1 && limit <= 999 ? String(limit) : null;
    }
    case "catalog_refresh_frequency":
      return normalized === "daily" || normalized === "weekly" || normalized === "manual" ? normalized : null;
  }
}

export function countContentCodePoints(value: string): number {
  return [...value].length;
}
