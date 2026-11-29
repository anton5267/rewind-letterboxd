import type { RewindApiRepository } from "../contracts/repository.ts";
import { pool } from "../runtime/database.ts";

export const publicSiteConfigRepository: Pick<RewindApiRepository, "getPublicSiteConfig"> = {
  async getPublicSiteConfig() {
    const connection = await pool.connect();
    try {
      await connection.queryObject("BEGIN");
      await connection.queryObject("SET LOCAL ROLE rewind_edge_app");
      const result = await connection.queryObject<{ setting_key: string; setting_value: string }>({
        text: "SELECT setting_key, setting_value FROM rewind.site_settings WHERE setting_key = ANY($1)",
        args: [["default_locale", "journal_enabled", "maintenance_mode", "site_name"]],
      });
      await connection.queryObject("COMMIT");
      const settings = new Map(result.rows.map(row => [row.setting_key, row.setting_value.toLowerCase()]));
      const rawSiteName = settings.get("site_name")?.replace(/\s+/g, " ").trim().slice(0, 80) ?? "";
      return {
        defaultLocale: settings.get("default_locale") === "en" ? "en" as const : "uk" as const,
        journalEnabled: settings.get("journal_enabled") !== "false",
        maintenanceMode: settings.get("maintenance_mode") === "true",
        siteName: !rawSiteName || rawSiteName.toLowerCase() === "rewind" ? "REWIND" : rawSiteName,
      };
    } catch (error) {
      try { await connection.queryObject("ROLLBACK"); } catch { /* transaction may already be closed */ }
      throw error;
    } finally {
      connection.release();
    }
  },
};
