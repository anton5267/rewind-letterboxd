import api from "./axios";
import { DEFAULT_THEME_COLORS, parseThemeColors, type ThemeColors } from "../utils/themeColors";

export type SiteLocale = "uk" | "en";
export type PublicSiteConfig = { defaultLocale: SiteLocale; journalEnabled: boolean; maintenanceMode: boolean; siteName: string; themeColors: ThemeColors };

let publicSiteConfigRequest: Promise<PublicSiteConfig> | null = null;

export function getPublicSiteConfig(options: { fresh?: boolean } = {}): Promise<PublicSiteConfig> {
  if (options.fresh) publicSiteConfigRequest = null;
  if (!publicSiteConfigRequest) {
    publicSiteConfigRequest = api.get<{ defaultLocale?: unknown; journalEnabled?: unknown; maintenanceMode?: unknown; siteName?: unknown; themeColors?: unknown }>("/site/config")
      .then(({ data }) => {
        const rawSiteName = typeof data.siteName === "string" ? data.siteName.replace(/\s+/g, " ").trim().slice(0, 80) : "";
        return {
          defaultLocale: data.defaultLocale === "en" ? "en" as const : "uk" as const,
          journalEnabled: data.journalEnabled !== false,
          maintenanceMode: data.maintenanceMode === true,
          siteName: !rawSiteName || rawSiteName.toLowerCase() === "rewind" ? "REWIND" : rawSiteName,
          themeColors: parseThemeColors(data.themeColors) ?? DEFAULT_THEME_COLORS,
        };
      })
      .catch(error => {
        publicSiteConfigRequest = null;
        throw error;
      });
  }
  return publicSiteConfigRequest;
}

export async function getPublicDefaultLocale(): Promise<SiteLocale> {
  return (await getPublicSiteConfig()).defaultLocale;
}
