import type { RewindApiRepository } from "../contracts/repository.ts";
import { pool } from "../runtime/database.ts";
import { DEFAULT_THEME_COLORS, parseThemeColors } from "../theme_colors.ts";
import { SITE_POLICY_DEFAULTS, parseSitePolicySetting } from "../site_settings.ts";
import { profileStorage } from "../runtime/profile_media.ts";

export const publicSiteConfigRepository: Pick<RewindApiRepository, "getPublicSiteConfig"> = {
  async getPublicSiteConfig() {
    const connection = await pool.connect();
    try {
      await connection.queryObject("BEGIN");
      await connection.queryObject("SET LOCAL ROLE rewind_edge_app");
      const result = await connection.queryObject<{ setting_key: string; setting_value: string; updated_at: string }>({
        text: "SELECT setting_key, setting_value, updated_at::text AS updated_at FROM rewind.site_settings WHERE setting_key = ANY($1)",
        args: [["default_locale", "journal_enabled", "maintenance_mode", "site_name", "theme_colors", "site_timezone", "site_font", "site_logo_url"]],
      });
      await connection.queryObject("COMMIT");
      const settings = new Map(result.rows.map(row => [row.setting_key, row]));
      const settingValue = (key: string) => settings.get(key)?.setting_value ?? "";
      const rawSiteName = settingValue("site_name").replace(/\s+/g, " ").trim().slice(0, 80);
      const logoSetting = settings.get("site_logo_url");
      let siteLogoUrl: string | null = null;
      if (logoSetting?.setting_value === "site/logo") {
        try {
          const revision = Date.parse(logoSetting.updated_at);
          siteLogoUrl = `${profileStorage.publicUrl("site/logo")}?v=${Number.isFinite(revision) ? revision : 0}`;
        } catch { /* use the bundled logo if storage is unavailable */ }
      }
      return {
        defaultLocale: settingValue("default_locale").toLowerCase() === "en" ? "en" as const : "uk" as const,
        journalEnabled: settingValue("journal_enabled").toLowerCase() !== "false",
        maintenanceMode: settingValue("maintenance_mode").toLowerCase() === "true",
        siteName: !rawSiteName || rawSiteName.toLowerCase() === "rewind" ? "REWIND" : rawSiteName,
        siteTimezone: parseSitePolicySetting("site_timezone", settingValue("site_timezone")) ?? SITE_POLICY_DEFAULTS.site_timezone,
        siteFont: parseSitePolicySetting("site_font", settingValue("site_font")) ?? SITE_POLICY_DEFAULTS.site_font,
        siteLogoUrl,
        themeColors: parseThemeColors(settingValue("theme_colors")) ?? DEFAULT_THEME_COLORS,
      };
    } catch (error) {
      try { await connection.queryObject("ROLLBACK"); } catch { /* transaction may already be closed */ }
      throw error;
    } finally {
      connection.release();
    }
  },
};
