import type { HttpRouteContext } from "../context.ts";
import { json } from "../response.ts";
import { DEFAULT_THEME_COLORS, parseThemeColors } from "../../theme_colors.ts";

const SITE_CONFIG_PATH = "/api/site/config";

export async function handleSiteConfigRoute(context: HttpRouteContext): Promise<Response | null> {
  const { request, path, corsHeaders, repository } = context;
  if (path !== SITE_CONFIG_PATH) return null;
  if (request.method !== "GET") {
    corsHeaders.set("Allow", "GET, OPTIONS");
    return json({ message: "Method not allowed" }, 405, corsHeaders);
  }
  if (!repository.getPublicSiteConfig) return json({ message: "Not found" }, 404, corsHeaders);
  try {
    const config = await repository.getPublicSiteConfig();
    const rawSiteName = typeof config.siteName === "string" ? config.siteName.replace(/\s+/g, " ").trim().slice(0, 80) : "";
    const publicConfig = {
      defaultLocale: config.defaultLocale === "en" ? "en" : "uk",
      journalEnabled: config.journalEnabled !== false,
      maintenanceMode: config.maintenanceMode === true,
      siteName: !rawSiteName || rawSiteName.toLowerCase() === "rewind" ? "REWIND" : rawSiteName,
      themeColors: parseThemeColors(config.themeColors) ?? DEFAULT_THEME_COLORS,
    };
    corsHeaders.set("Cache-Control", "no-store");
    return json(publicConfig, 200, corsHeaders);
  } catch {
    return json({ message: "Unable to read site configuration" }, 503, corsHeaders);
  }
}
