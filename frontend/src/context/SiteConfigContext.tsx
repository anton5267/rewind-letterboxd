import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { getPublicSiteConfig, type PublicSiteConfig } from "../api/site.api";
import { DEFAULT_THEME_COLORS } from "../utils/themeColors";

type SiteConfigState = { config: PublicSiteConfig | null; loaded: boolean; refresh: () => void };
const SiteConfigContext = createContext<SiteConfigState>({ config: null, loaded: false, refresh: () => undefined });

export function SiteConfigProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Omit<SiteConfigState, "refresh">>({ config: null, loaded: false });
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion(current => current + 1), []);
  useEffect(() => {
    let active = true;
    getPublicSiteConfig({ fresh: version > 0 })
      .then(config => { if (active) setState({ config, loaded: true }); })
      .catch(() => { if (active) setState({ config: { defaultLocale: "uk", journalEnabled: true, maintenanceMode: false, siteName: "REWIND", themeColors: DEFAULT_THEME_COLORS }, loaded: true }); });
    return () => { active = false; };
  }, [version]);
  useEffect(() => {
    const colors = state.config?.themeColors ?? DEFAULT_THEME_COLORS;
    const root = document.documentElement;
    root.style.setProperty("--rewind-brand-teal", colors.teal);
    root.style.setProperty("--rewind-brand-stone", colors.stone);
    root.style.setProperty("--rewind-brand-amber", colors.amber);
    root.style.setProperty("--rewind-black", colors.background);
    root.style.setProperty("--rewind-paper", colors.surface);
  }, [state.config]);
  return <SiteConfigContext.Provider value={{ ...state, refresh }}>{children}</SiteConfigContext.Provider>;
}

export function useSiteConfig() {
  return useContext(SiteConfigContext);
}
