import type { HttpRouteContext } from "../context.ts";
import { json } from "../response.ts";
import { DEFAULT_THEME_COLORS, parseThemeColors } from "../../theme_colors.ts";
import { SITE_POLICY_DEFAULTS, parseSitePolicySetting } from "../../site_settings.ts";
import { PROFILE_MEDIA_BUCKET } from "../../profile_storage.ts";

const SITE_CONFIG_PATH = "/api/site/config";

function safeSiteLogoUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    const hostedSupabaseOrigin = url.protocol === "https:" && !url.port && /^[a-z0-9-]+\.supabase\.co$/i.test(url.hostname);
    const localSupabaseOrigin = url.protocol === "http:" && url.port === "54321" && ["localhost", "127.0.0.1"].includes(url.hostname);
    if ((!hostedSupabaseOrigin && !localSupabaseOrigin)
      || url.username || url.password || url.pathname !== `/storage/v1/object/public/${PROFILE_MEDIA_BUCKET}/site/logo`
      || [...url.searchParams.keys()].length !== 1 || !/^\d+$/.test(url.searchParams.get("v") ?? "")
      || url.hash) return null;
    return url.toString();
  } catch { return null; }
}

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
      siteTimezone: parseSitePolicySetting("site_timezone", config.siteTimezone ?? "") ?? SITE_POLICY_DEFAULTS.site_timezone,
      siteFont: parseSitePolicySetting("site_font", config.siteFont ?? "") ?? SITE_POLICY_DEFAULTS.site_font,
      siteLogoUrl: safeSiteLogoUrl(config.siteLogoUrl),
      themeColors: parseThemeColors(config.themeColors) ?? DEFAULT_THEME_COLORS,
    };
    corsHeaders.set("Cache-Control", "no-store");
    return json(publicConfig, 200, corsHeaders);
  } catch {
    return json({ message: "Unable to read site configuration" }, 503, corsHeaders);
  }
}
