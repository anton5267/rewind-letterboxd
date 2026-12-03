import { isAxiosError } from "axios";
import api from "./axios";
import { DEFAULT_THEME_COLORS, parseThemeColors, type ThemeColors } from "../utils/themeColors";

export type SiteLocale = "uk" | "en";
export type SiteFont = "sf-pro-display" | "inter";
export type PublicSiteConfig = { defaultLocale: SiteLocale; journalEnabled: boolean; maintenanceMode: boolean; siteName: string; siteTimezone: string; siteFont: SiteFont; siteLogoUrl: string | null; themeColors: ThemeColors };

type PublicSiteConfigPayload = Partial<Record<keyof PublicSiteConfig, unknown>>;
const hostedRewindApi = "https://cuirmicbzspomijgkkwo.supabase.co/functions/v1/rewind-api/api";
const usesHostedRewindApi = import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, "") === hostedRewindApi;

export function parseSiteTimezone(value: unknown): string {
  if (typeof value !== "string" || !value.trim() || value.length > 100) return "Europe/Kyiv";
  try { new Intl.DateTimeFormat("en-US", { timeZone: value }).format(new Date(0)); return value; }
  catch { return "Europe/Kyiv"; }
}

export function parseSiteFont(value: unknown): SiteFont {
  return value === "inter" ? "inter" : "sf-pro-display";
}

export function parseSiteLogoUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    const hostedSupabaseOrigin = url.protocol === "https:" && !url.port && /^[a-z0-9-]+\.supabase\.co$/i.test(url.hostname);
    const localSupabaseOrigin = url.protocol === "http:" && url.port === "54321" && ["localhost", "127.0.0.1"].includes(url.hostname);
    if ((!hostedSupabaseOrigin && !localSupabaseOrigin)
      || url.username || url.password || url.pathname !== "/storage/v1/object/public/rewind-profile-media/site/logo"
      || [...url.searchParams.keys()].length !== 1 || !/^\d+$/.test(url.searchParams.get("v") ?? "")
      || url.hash) return null;
    return url.toString();
  } catch { return null; }
}

let publicSiteConfigRequest: Promise<PublicSiteConfig> | null = null;

function fetchPublicSiteConfig() {
  if (!usesHostedRewindApi) return api.get<PublicSiteConfigPayload>("/site/config");
  // The configuration is read from the Frankfurt database on every request.
  return api.get<PublicSiteConfigPayload>("/site/config", {
    params: { forceFunctionRegion: "eu-central-1" },
    timeout: 5_000,
  }).catch(error => {
    if (!isAxiosError(error) || (error.response && error.response.status < 500)) throw error;
    return api.get<PublicSiteConfigPayload>("/site/config", { timeout: 10_000 });
  });
}

export function getPublicSiteConfig(options: { fresh?: boolean } = {}): Promise<PublicSiteConfig> {
  if (options.fresh) publicSiteConfigRequest = null;
  if (!publicSiteConfigRequest) {
    const request = fetchPublicSiteConfig()
      .then(({ data }) => {
        const rawSiteName = typeof data.siteName === "string" ? data.siteName.replace(/\s+/g, " ").trim().slice(0, 80) : "";
        return {
          defaultLocale: data.defaultLocale === "en" ? "en" as const : "uk" as const,
          journalEnabled: data.journalEnabled !== false,
          maintenanceMode: data.maintenanceMode === true,
          siteName: !rawSiteName || rawSiteName.toLowerCase() === "rewind" ? "REWIND" : rawSiteName,
          siteTimezone: parseSiteTimezone(data.siteTimezone),
          siteFont: parseSiteFont(data.siteFont),
          siteLogoUrl: parseSiteLogoUrl(data.siteLogoUrl),
          themeColors: parseThemeColors(data.themeColors) ?? DEFAULT_THEME_COLORS,
        };
      })
      .catch(error => {
        if (publicSiteConfigRequest === request) publicSiteConfigRequest = null;
        throw error;
      });
    publicSiteConfigRequest = request;
  }
  return publicSiteConfigRequest;
}

export async function getPublicDefaultLocale(): Promise<SiteLocale> {
  return (await getPublicSiteConfig()).defaultLocale;
}
