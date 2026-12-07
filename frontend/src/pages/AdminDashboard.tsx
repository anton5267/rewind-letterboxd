import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { Link, Navigate, useNavigationType, useSearchParams } from "react-router-dom";
import { getAdminDashboard, getAdminSettings, updateAdminSetting, type AdminDashboard as Dashboard, type AdminSetting } from "../api/admin.api";
import AdminAuditLogs from "../components/AdminAuditLogs";
import AdminActivity from "../components/AdminActivity";
import AdminArticles from "../components/AdminArticles";
import AdminComments from "../components/AdminComments";
import AdminConversations from "../components/AdminConversations";
import AdminLists from "../components/AdminLists";
import AdminListDetail from "../components/AdminListDetail";
import AdminModerationQueue from "../components/AdminModerationQueue";
import AdminModerationReports from "../components/AdminModerationReports";
import AdminReportedCommentDetail from "../components/AdminReportedCommentDetail";
import AdminReportedReviewDetail from "../components/AdminReportedReviewDetail";
import AdminReportedReviews from "../components/AdminReportedReviews";
import AdminReportedComments from "../components/AdminReportedComments";
import AdminMovies from "../components/AdminMovies";
import AdminPersonalMetrics from "../components/AdminPersonalMetrics";
import AdminLoading from "../components/AdminLoading";
import AdminSiteLogoEditor from "../components/AdminSiteLogoEditor";
import AdminNotifications from "../components/AdminNotifications";
import AdminReviews from "../components/AdminReviews";
import AdminReviewDetail from "../components/AdminReviewDetail";
import AdminUsers from "../components/AdminUsers";
import ConfirmDialog from "../components/ConfirmDialog";
import RetryButton from "../components/RetryButton";
import RetryNotice from "../components/RetryNotice";
import ResilientImage from "../components/ResilientImage";
import { useAuth } from "../context/AuthContext";
import { useSiteConfig } from "../context/SiteConfigContext";
import { DEFAULT_THEME_COLORS, normalizeThemeColorValues, parseThemeColors } from "../utils/themeColors";
import { localizeUserRole, useLocale } from "../i18n";
import styles from "./AdminDashboard.module.css";

const adminViews = ["dashboard", "users", "more-users", "user-profile", "movies", "reviews", "review-detail", "comments", "lists", "list-detail", "moderation", "queue", "conversations", "notifications", "articles", "logs", "moderator-logs", "reported-comment", "reported-review", "reported-reviews", "reported-comments", "settings"] as const;
const policySettingKeys = new Set(["site_timezone", "site_font", "publication_policy", "monthly_review_limit", "monthly_list_limit", "content_character_limit", "catalog_refresh_frequency", "backup_frequency"]);
const settingOrder = ["site_name", "default_locale", "site_timezone", "publication_policy", "monthly_review_limit", "monthly_list_limit", "content_character_limit", "site_font", "catalog_refresh_frequency", "backup_frequency", "maintenance_mode", "journal_enabled"];

function revealNavigationLink(nav: HTMLElement, link: HTMLElement) {
  const rail = nav.getBoundingClientRect();
  const item = link.getBoundingClientRect();
  const inset = 10;
  if (item.left < rail.left + inset) nav.scrollLeft += item.left - rail.left - inset;
  else if (item.right > rail.right - inset) nav.scrollLeft += item.right - rail.right + inset;
}

export default function AdminDashboard() {
  const { isAuth, ready, user } = useAuth();
  const { config: publicSiteConfig, refresh: refreshSiteConfig } = useSiteConfig();
  const { lang, path, t } = useLocale();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedView = searchParams.get("view") ?? "dashboard";
  const activeView = adminViews.find(view => view === requestedView) ?? "dashboard";
  const [articlesDirty, setArticlesDirty] = useState(false);
  const [pendingArticleNavigation, setPendingArticleNavigation] = useState<{ view: typeof adminViews[number]; trigger: HTMLAnchorElement } | null>(null);
  const sectionsDialog = useRef<HTMLDialogElement>(null);
  const [sectionsOpen, setSectionsOpen] = useState(false);
  const navigationType = useNavigationType();
  useEffect(() => {
    if (!articlesDirty || activeView !== "articles") setPendingArticleNavigation(null);
  }, [activeView, articlesDirty]);
  useLayoutEffect(() => {
    if (navigationType === "POP") sectionsDialog.current?.close();
  }, [activeView, navigationType]);

  const guardArticleNavigation = (event: MouseEvent<HTMLAnchorElement>, view: typeof adminViews[number]) => {
    if (activeView !== "articles" || view === activeView || !articlesDirty) return;
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    setPendingArticleNavigation({ view, trigger: event.currentTarget });
  };
  const moreUsersContext = activeView === "more-users" || (activeView === "user-profile" && searchParams.get("from") === "more-users");
  const rawProfileUserId = searchParams.get("user");
  const parsedProfileUserId = rawProfileUserId && /^\d+$/.test(rawProfileUserId) ? Number(rawProfileUserId) : NaN;
  const profileUserId = Number.isSafeInteger(parsedProfileUserId) && parsedProfileUserId > 0 ? parsedProfileUserId : undefined;
  const navigation = [
    { id: "dashboard", label: t("adminDashboard"), icon: "fa-solid fa-chart-line" },
    { id: "users", label: t("adminUsers"), icon: "fa-solid fa-users" },
    { id: "movies", label: t("adminMovies"), icon: "fa-solid fa-film" },
    { id: "reviews", label: t("adminReviews"), icon: "fa-solid fa-star" },
    { id: "comments", label: t("adminComments"), icon: "fa-solid fa-comment" },
    { id: "lists", label: t("adminLists"), icon: "fa-solid fa-list" },
    { id: "moderation", label: t(activeView === "moderator-logs" ? "moderatorLogs" : "moderationQueue"), icon: "fa-solid fa-shield-halved" },
    { id: "conversations", label: t("adminConversations"), icon: "fa-solid fa-comments" },
    { id: "notifications", label: t("adminNotifications"), icon: "fa-solid fa-bell" },
    { id: "articles", label: t("journalEditor"), icon: "fa-solid fa-newspaper" },
    { id: "logs", label: activeView === "settings" ? t("adminAuditLogNav") : t("adminActivityNav"), icon: "fa-solid fa-clock-rotate-left" },
    { id: "settings", label: t("adminSettings"), icon: "fa-solid fa-gear" },
  ] as const;
  const currentNavigationId = ({
    "list-detail": "lists",
    "reported-comment": "comments",
    "reported-comments": "comments",
    "reported-review": "reviews",
    "reported-reviews": "reviews",
    "review-detail": "reviews",
    "more-users": "logs",
    "user-profile": moreUsersContext ? "logs" : "users",
    queue: "moderation",
    "moderator-logs": "moderation",
  } as Partial<Record<typeof adminViews[number], typeof navigation[number]["id"]>>)[activeView] ?? activeView;
  const navigationLinks = navigation.map(item => ({
    ...item,
    href: `${path("/admin")}${item.id === "dashboard" ? "" : `?view=${activeView === "moderator-logs" && item.id === "moderation" ? "moderator-logs" : item.id}`}`,
    current: currentNavigationId === item.id ? "page" as const : undefined,
  }));
  const heroName = user ? user.displayName?.trim() || user.username : "";
  const navAssets: Record<string, string> = Object.fromEntries(["dashboard", "users", "movies", "reviews", "comments", "lists", "moderation", "settings"].map(id => [id, `/images/admin-nav-${id}.svg`]));
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [settings, setSettings] = useState<AdminSetting[]>([]);
  const [themeColorsOpen, setThemeColorsOpen] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 900px)").matches);
  const [policySettingsOpen, setPolicySettingsOpen] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 900px)").matches);
  const [dashboardError, setDashboardError] = useState(false);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [settingsError, setSettingsError] = useState(false);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [saveError, setSaveError] = useState(false);
  const [failedSettingKey, setFailedSettingKey] = useState<string | null>(null);
  const [saveBusyKey, setSaveBusyKey] = useState<string | null>(null);
  const [dashboardAttempt, setDashboardAttempt] = useState(0);
  const [dashboardSettled, setDashboardSettled] = useState(0);
  const dashboardTitle = useRef<HTMLHeadingElement>(null);
  const dashboardAlert = useRef<HTMLParagraphElement>(null);
  const dashboardMounted = useRef(false);
  const dashboardScope = useRef(0);
  const dashboardFocusScope = useRef(0);
  const dashboardRequest = useRef(0);
  const dashboardFocus = useRef<{ scope: number; request: number; origin: HTMLElement | null } | null>(null);
  const [settingsAttempt, setSettingsAttempt] = useState(0);
  const settingsTitle = useRef<HTMLHeadingElement>(null);
  const settingsSaveAlert = useRef<HTMLParagraphElement>(null);
  const settingButtons = useRef(new Map<string, HTMLButtonElement>());
  const settingsScope = useRef(0);
  const settingsMounted = useRef(false);
  const settingSaveToken = useRef<object | null>(null);
  const settingsFocus = useRef<{ scope: number; origin: HTMLElement | null; target: "title" | "error" | "save" | "retry"; key?: string } | null>(null);
  const retrySettingSaveFocus = useRef(false);
  const adminNavigation = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const nav = adminNavigation.current;
    if (!nav) return;
    const revealSelected = () => {
      const focused = document.activeElement;
      const selected = focused instanceof HTMLElement && nav.contains(focused) ? focused.closest<HTMLElement>("a") : nav.querySelector<HTMLElement>('[aria-current="page"]');
      if (selected) revealNavigationLink(nav, selected);
    };
    revealSelected();
    const observer = new ResizeObserver(revealSelected);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [activeView, lang, ready, isAuth, user?.role]);

  useLayoutEffect(() => {
    dashboardMounted.current = true;
    return () => {
      dashboardMounted.current = false;
      dashboardScope.current += 1;
      dashboardFocus.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    dashboardScope.current += 1;
    setDashboard(null);
    setDashboardLoading(true);
    setDashboardError(false);
  }, [activeView, ready, isAuth, user?.id, user?.role]);

  useLayoutEffect(() => {
    dashboardFocusScope.current += 1;
    dashboardFocus.current = null;
  }, [activeView, lang, ready, isAuth, user?.id, user?.role]);

  useEffect(() => {
    const pending = dashboardFocus.current;
    if (!pending || dashboardLoading || activeView !== "dashboard" || dashboardSettled !== pending.request) return;
    const frame = window.requestAnimationFrame(() => {
      if (dashboardFocus.current !== pending) return;
      dashboardFocus.current = null;
      if (!dashboardMounted.current || dashboardFocusScope.current !== pending.scope) return;
      const active = document.activeElement;
      if (active !== document.body && active !== pending.origin) return;
      if (dashboardError) dashboardAlert.current?.querySelector<HTMLButtonElement>("[data-retry-button]")?.focus();
      else dashboardTitle.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeView, lang, dashboardLoading, dashboardError, dashboardSettled]);

  useLayoutEffect(() => {
    settingsMounted.current = true;
    return () => {
      settingsMounted.current = false;
      settingsScope.current += 1;
      settingsFocus.current = null;
      settingSaveToken.current = null;
    };
  }, []);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 900px)");
    const syncDisclosure = () => setThemeColorsOpen(desktop.matches);
    desktop.addEventListener("change", syncDisclosure);
    return () => desktop.removeEventListener("change", syncDisclosure);
  }, []);

  useLayoutEffect(() => {
    settingsScope.current += 1;
    settingsFocus.current = null;
    retrySettingSaveFocus.current = false;
    settingSaveToken.current = null;
    setSaveBusyKey(null);
    setSaveError(false);
    setFailedSettingKey(null);
    if (activeView === "settings") setSettingsLoading(true);
  }, [activeView, lang, ready, isAuth, user?.id, user?.role]);

  useEffect(() => {
    const pending = settingsFocus.current;
    if (!pending || settingsLoading || saveBusyKey !== null || activeView !== "settings") return;
    const frame = window.requestAnimationFrame(() => {
      if (settingsFocus.current !== pending) return;
      settingsFocus.current = null;
      if (!settingsMounted.current || settingsScope.current !== pending.scope) return;
      const active = document.activeElement;
      if (active !== document.body && active !== pending.origin) return;
      const retryFailedSave = pending.target === "error" && saveError && retrySettingSaveFocus.current;
      retrySettingSaveFocus.current = false;
      const target = retryFailedSave
        ? settingsSaveAlert.current?.querySelector<HTMLButtonElement>("[data-retry-button]")
        : pending.target === "error" ? settingsSaveAlert.current
          : pending.target === "save" && pending.key ? settingButtons.current.get(pending.key)
            : pending.target === "retry" && settingsError
              ? document.querySelector<HTMLButtonElement>('[aria-labelledby="admin-settings-title"] [data-retry-button]')
              : settingsTitle.current;
      target?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [activeView, lang, settingsLoading, settingsError, settings, saveBusyKey, saveError]);

  useEffect(() => {
    if (!ready || !isAuth || user?.role !== "ADMIN" || activeView !== "dashboard") return;
    let current = true;
    const scope = dashboardScope.current;
    const request = ++dashboardRequest.current;
    const isCurrent = () => current && dashboardMounted.current && dashboardScope.current === scope && dashboardRequest.current === request;
    setDashboard(null);
    setDashboardLoading(true);
    setDashboardError(false);
    getAdminDashboard()
      .then(({ data }) => { if (isCurrent()) setDashboard(data); })
      .catch(() => { if (isCurrent()) setDashboardError(true); })
      .finally(() => {
        if (!isCurrent()) return;
        setDashboardSettled(request);
        setDashboardLoading(false);
      });
    return () => { current = false; };
  }, [ready, isAuth, user?.id, user?.role, dashboardAttempt, activeView]);

  useEffect(() => {
    if (!ready || !isAuth || user?.role !== "ADMIN" || activeView !== "settings") return;
    let current = true;
    setSettingsLoading(true);
    setSettingsError(false);
    getAdminSettings()
      .then(({ data }) => { if (current) setSettings(data); })
      .catch(() => { if (current) setSettingsError(true); })
      .finally(() => { if (current) setSettingsLoading(false); });
    return () => { current = false; };
  }, [ready, isAuth, user?.id, user?.role, lang, settingsAttempt, activeView]);

  const updateMovieCount = useCallback((movies: number) => {
    setDashboard(current => current ? { ...current, movies } : current);
  }, []);

  if (!ready) return <main className={styles.page} aria-labelledby="admin-dashboard-loading-title" aria-busy={true}><h1 id="admin-dashboard-loading-title" className="srOnly">{t("adminDashboard")}</h1><p className={styles.feedback} role="status">{t("loading")}</p></main>;
  if (!isAuth || user?.role !== "ADMIN") return <Navigate to={path("/home")} replace />;
  if (activeView === "user-profile" && profileUserId === undefined) return <Navigate to={path("/admin?view=users")} replace />;
  const saveSetting = async (setting: AdminSetting, origin: HTMLElement | null) => {
    if (settingsLoading || settingSaveToken.current !== null) return;
    const token = {};
    settingSaveToken.current = token;
    const scope = settingsScope.current;
    const isCurrent = () => settingsMounted.current && settingsScope.current === scope && settingSaveToken.current === token;
    settingsFocus.current = null;
    setSaveError(false);
    setFailedSettingKey(null);
    setSaveBusyKey(setting.key);
    try {
      const { data } = await updateAdminSetting(setting.key, setting.value);
      if (!isCurrent()) return;
      setSettings(current => current.map(item => item.key === data.key ? data : item));
      if (["journal_enabled", "maintenance_mode", "site_name", "theme_colors", "site_timezone", "site_font"].includes(data.key)) refreshSiteConfig();
      settingsFocus.current = { scope, origin, target: "save", key: setting.key };
    } catch {
      if (!isCurrent()) return;
      setFailedSettingKey(setting.key);
      setSaveError(true);
      settingsFocus.current = { scope, origin, target: "error" };
    } finally {
      if (isCurrent()) {
        settingSaveToken.current = null;
        setSaveBusyKey(null);
      }
    }
  };

  const retrySettingSave = () => {
    if (!failedSettingKey) return;
    const setting = settings.find(item => item.key === failedSettingKey);
    if (setting) {
      retrySettingSaveFocus.current = true;
      void saveSetting(setting, document.activeElement instanceof HTMLElement ? document.activeElement : null);
    }
  };
  const themeSetting = settings.find(item => item.key === "theme_colors");
  const siteLogoSetting = settings.find(item => item.key === "site_logo_url");
  const themeColorValues = normalizeThemeColorValues(themeSetting?.value ? (() => {
    try { return JSON.parse(themeSetting.value) as unknown; } catch { return null; }
  })() : null) ?? DEFAULT_THEME_COLORS;
  const themeColorsValid = themeSetting !== undefined && parseThemeColors(themeSetting.value) !== null;
  const updateThemeColor = (key: keyof typeof DEFAULT_THEME_COLORS, value: string) => {
    if (!themeSetting) return;
    const updated = { ...themeColorValues, [key]: value.toUpperCase() };
    setSettings(current => current.map(item => item.key === "theme_colors" ? { ...item, value: JSON.stringify(updated) } : item));
  };
  const resetThemeColors = () => {
    if (!themeSetting) return;
    setSettings(current => current.map(item => item.key === "theme_colors" ? { ...item, value: JSON.stringify(DEFAULT_THEME_COLORS) } : item));
  };
  const settingLabel = (key: string) => {
    switch (key) {
      case "default_locale": return t("adminSettingDefaultLocale");
      case "backup_frequency": return t("adminSettingBackupFrequency");
      case "journal_enabled": return t("adminSettingJournalEnabled");
      case "maintenance_mode": return t("adminSettingMaintenanceMode");
      case "site_name": return t("adminSettingSiteName");
      case "site_timezone": return t("adminSiteTimezone");
      case "site_font": return t("adminSiteFont");
      case "publication_policy": return t("adminPublicationPolicy");
      case "monthly_review_limit": return t("adminMonthlyReviewLimit");
      case "monthly_list_limit": return t("adminMonthlyListLimit");
      case "content_character_limit": return t("adminContentCharacterLimit");
      case "catalog_refresh_frequency": return t("adminCatalogRefreshFrequency");
      case "theme_colors": return t("adminThemeColors");
      default: return key;
    }
  };
  const settingHint = (key: string) => {
    if (key === "site_timezone") return t("adminSitePolicyTimezoneHint");
    if (key === "site_font") return t("adminSitePolicyFontHint");
    if (key === "publication_policy") return t("adminSitePolicyPublicationHint");
    if (["monthly_review_limit", "monthly_list_limit"].includes(key)) return t("adminSitePolicyLimitHint");
    if (key === "content_character_limit") return t("adminSitePolicyCharacterHint");
    if (key === "catalog_refresh_frequency") return t("adminSitePolicyCatalogHint");
    return null;
  };
  const settingIsValid = (setting: AdminSetting) => {
    const value = setting.value.trim();
    if (setting.key === "site_timezone") {
      try { new Intl.DateTimeFormat("en-US", { timeZone: value }).format(new Date(0)); return value.length <= 100; }
      catch { return false; }
    }
    if (setting.key === "site_font") return value === "sf-pro-display" || value === "inter";
    if (setting.key === "publication_policy") return value === "automatic" || value === "manual";
    if (["monthly_review_limit", "monthly_list_limit", "content_character_limit"].includes(setting.key)) return /^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= 999;
    if (setting.key === "catalog_refresh_frequency" || setting.key === "backup_frequency") return ["daily", "weekly", "manual"].includes(value);
    return true;
  };
  const renderSettingRow = (setting: AdminSetting) => {
    const hint = settingHint(setting.key);
    const valid = settingIsValid(setting);
    const hintId = `admin-setting-${setting.key}-hint`;
    const errorId = `admin-setting-${setting.key}-error`;
    const describedBy = [hint ? hintId : null, !valid ? errorId : null].filter(Boolean).join(" ") || undefined;
    const selectOptions = setting.key === "default_locale" ? [["uk", lang === "uk" ? "Українська" : "Ukrainian"], ["en", lang === "uk" ? "Англійська" : "English"]]
      : setting.key === "backup_frequency" || setting.key === "catalog_refresh_frequency" ? [["daily", t("adminBackupFrequencyDaily")], ["weekly", t("adminBackupFrequencyWeekly")], ["manual", t("adminBackupFrequencyManual")]]
      : setting.key === "site_font" ? [["sf-pro-display", t("adminSiteFontSystem")], ["inter", t("adminSiteFontInter")]]
      : setting.key === "publication_policy" ? [["automatic", t("adminPublicationAutomatic")], ["manual", t("adminPublicationManual")]] : null;
    const control = selectOptions ? <select id={`admin-setting-${setting.key}`} className={styles.settingInput} value={setting.value} disabled={saveBusyKey !== null} aria-invalid={!valid} aria-describedby={describedBy} onChange={event => setSettings(current => current.map(item => item.key === setting.key ? { ...item, value: event.target.value } : item))}>
      {selectOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select>
      : setting.key === "maintenance_mode" || setting.key === "journal_enabled" ? <input id={`admin-setting-${setting.key}`} type="checkbox" checked={setting.value.toLowerCase() === "true"} disabled={saveBusyKey !== null} onChange={event => setSettings(current => current.map(item => item.key === setting.key ? { ...item, value: String(event.target.checked) } : item))} />
        : <input id={`admin-setting-${setting.key}`} className={styles.settingInput} type={["monthly_review_limit", "monthly_list_limit", "content_character_limit"].includes(setting.key) ? "number" : "text"} min={["monthly_review_limit", "monthly_list_limit", "content_character_limit"].includes(setting.key) ? 1 : undefined} max={["monthly_review_limit", "monthly_list_limit", "content_character_limit"].includes(setting.key) ? 999 : undefined} step={["monthly_review_limit", "monthly_list_limit", "content_character_limit"].includes(setting.key) ? 1 : undefined} maxLength={setting.key === "site_name" ? 80 : setting.key === "site_timezone" ? 100 : undefined} value={setting.value} disabled={saveBusyKey !== null} aria-invalid={!valid} aria-describedby={describedBy} onChange={event => setSettings(current => current.map(item => item.key === setting.key ? { ...item, value: event.target.value } : item))} />;
    return <li className={styles.settingRow} key={setting.key}>
      {setting.key === "maintenance_mode" || setting.key === "journal_enabled"
        ? <label className={styles.settingToggle} htmlFor={`admin-setting-${setting.key}`}>{control}<span>{settingLabel(setting.key)}</span></label>
        : <label className={styles.settingField} htmlFor={`admin-setting-${setting.key}`}><span>{settingLabel(setting.key)}</span>{control}
          {hint && <small className={styles.settingHint} id={hintId}>{hint}</small>}
          {!valid && <small className={styles.settingError} id={errorId} role="alert">{t("adminSettingInvalid")}</small>}
        </label>}
      <button ref={button => { if (button) settingButtons.current.set(setting.key, button); else settingButtons.current.delete(setting.key); }} type="button" disabled={saveBusyKey !== null || !valid} aria-busy={saveBusyKey === setting.key} onClick={event => { void saveSetting(setting, event.currentTarget); }}>{saveBusyKey === setting.key ? t("loading") : setting.key === "site_timezone" ? t("adminSiteTimezoneChange") : setting.key === "site_font" ? t("adminSiteFontChange") : t("saveSetting")}</button>
    </li>;
  };
  const orderedSettings = [...settings].filter(setting => setting.key !== "theme_colors" && setting.key !== "site_logo_url").sort((left, right) => settingOrder.indexOf(left.key) - settingOrder.indexOf(right.key));
  const primarySettings = orderedSettings.filter(setting => !policySettingKeys.has(setting.key));
  const policySettings = orderedSettings.filter(setting => policySettingKeys.has(setting.key));
  const pageBusy = (activeView === "dashboard" && dashboardLoading) || (activeView === "settings" && (settingsLoading || saveBusyKey !== null));
  const settingsPanel = (
    <section className={styles.settings} aria-labelledby="admin-settings-title" aria-busy={settingsLoading || saveBusyKey !== null}>
      <h2 className={styles.settingsTitle} id="admin-settings-title" ref={settingsTitle} tabIndex={-1}>{t("adminGeneralSettings")}</h2>
      <div className={styles.settingsWorkspace}>
      {settingsLoading ? <AdminLoading label={t("loading")} layout="settings" />
        : settingsError ? <RetryNotice className={`${styles.error} ${styles.settingsLoadError}`} message={t("adminLoadError")} retryLabel={t("retry")} disabled={settingsLoading} busy={settingsLoading} onRetry={() => {
          settingsFocus.current = { scope: settingsScope.current, origin: document.activeElement instanceof HTMLElement ? document.activeElement : null, target: "retry" };
          setSettingsLoading(true);
          setSettingsAttempt(value => value + 1);
        }} />
          : settings.length === 0 ? <p>{t("noAdminSettings")}</p>
            : <>
              <ul className={styles.settingsList}>{primarySettings.map(renderSettingRow)}</ul>
              {policySettings.length > 0 && <details className={styles.policySettings} open={policySettingsOpen} onToggle={event => setPolicySettingsOpen(event.currentTarget.open)}>
                <summary>{t("adminSitePolicyFields")}</summary>
                <ul className={styles.settingsList}>{policySettings.map(setting => <Fragment key={setting.key}>
                  {renderSettingRow(setting)}
                  {setting.key === "site_timezone" && siteLogoSetting && <li className={styles.settingRow}>
                    <AdminSiteLogoEditor currentUrl={publicSiteConfig?.siteLogoUrl ?? null} hasCustomLogo={siteLogoSetting.value === "site/logo"} onSaved={data => {
                      setSettings(current => current.map(item => item.key === data.key ? data : item));
                      refreshSiteConfig();
                    }} />
                  </li>}
                </Fragment>)}</ul>
              </details>}
            </>}
      {!settingsLoading && !settingsError && themeSetting && <details className={styles.themeColors} open={themeColorsOpen} onToggle={event => setThemeColorsOpen(event.currentTarget.open)}>
        <summary>{t("adminThemeColors")}</summary>
        <div className={styles.themeColorGrid}>
          {([
            ["teal", "adminThemeColorTeal"], ["stone", "adminThemeColorStone"], ["amber", "adminThemeColorAmber"],
            ["background", "adminThemeColorBackground"], ["surface", "adminThemeColorSurface"],
          ] as const).map(([key, label]) => <label className={styles.themeColorField} key={key}>
            <span>{t(label)}</span>
            <input type="color" aria-label={t(label)} value={themeColorValues[key].toLowerCase()} disabled={saveBusyKey !== null} onChange={event => updateThemeColor(key, event.target.value)} />
            <code>{themeColorValues[key]}</code>
          </label>)}
        </div>
        {!themeColorsValid && <p className={styles.themeColorsError} role="alert">{t("adminThemeColorsContrastError")}</p>}
        <div className={styles.themeColorActions}>
          <button type="button" disabled={saveBusyKey !== null} onClick={resetThemeColors}>{t("adminThemeColorsReset")}</button>
          <button type="button" disabled={saveBusyKey !== null || !themeColorsValid} aria-busy={saveBusyKey === "theme_colors"} onClick={event => { void saveSetting(themeSetting, event.currentTarget); }}>
            {saveBusyKey === "theme_colors" ? t("loading") : t("adminThemeColorsSave")}
          </button>
        </div>
      </details>}
      {saveError && <p className={`${styles.error} ${styles.settingsSaveError}`} role="alert" ref={settingsSaveAlert} tabIndex={-1}>{t("adminSaveError")} {failedSettingKey && <RetryButton label={t("retry")} disabled={saveBusyKey !== null} busy={saveBusyKey !== null} onClick={retrySettingSave} />}</p>}
      </div>
    </section>
  );

  return <main
    className={`${styles.page} ${activeView === "dashboard" ? styles.dashboardPage : ""} ${activeView === "users" ? styles.userListPage : ""} ${activeView === "movies" ? styles.moviePage : ""} ${activeView === "settings" ? styles.settingsPage : ""} ${activeView === "moderator-logs" ? styles.moderatorLogsPage : ""} ${activeView === "reviews" || activeView === "comments" || activeView === "moderator-logs" || activeView === "reported-comment" || activeView === "reported-review" || activeView === "reported-reviews" || activeView === "reported-comments" || activeView === "review-detail" ? styles.logsPage : ""} ${activeView === "logs" || moreUsersContext ? styles.activityPage : ""} ${activeView === "moderation" ? styles.moderationPage : ""} ${activeView === "reported-comment" || activeView === "reported-review" || activeView === "review-detail" ? styles.reportedCommentPage : ""} ${activeView === "user-profile" ? styles.userProfilePage : ""} ${activeView === "list-detail" ? styles.listDetailPage : ""}`}
    data-admin-user-list-page={activeView === "users" ? "true" : undefined}
    data-admin-movie-page={activeView === "movies" ? "true" : undefined}
    aria-labelledby="admin-dashboard-title"
    data-document-title={t("adminDashboard")}
    aria-busy={pageBusy}
  >
    <header className={styles.hero}>
      <div className={styles.profileHeader}>
      <div className={styles.avatar} aria-hidden="true"><ResilientImage src={user.avatarUrl} alt="" fallback={user.username.slice(0, 1).toUpperCase()} /></div>
      <div className={styles.identity}>
      <h1 className={styles.title} id="admin-dashboard-title">{heroName}</h1>
      <p>{localizeUserRole(user.role, t)}</p>
      </div>
      </div>
      <button type="button" className={styles.sectionsLauncher} aria-haspopup="dialog" aria-controls="admin-sections-dialog" aria-label={t("adminAllSections")} onClick={event => {
        event.currentTarget.focus();
        sectionsDialog.current?.showModal();
        setSectionsOpen(true);
      }}>
        <img src="/images/admin-nav-lists.svg" alt="" width={20} height={20} />
        <span>{t("adminAllSections")}</span>
      </button>
      <nav className={styles.adminNav} ref={adminNavigation} aria-label={t("adminDashboard")} onFocusCapture={event => {
        const link = (event.target as HTMLElement).closest("a");
        if (link) revealNavigationLink(event.currentTarget, link);
      }}>
        {navigationLinks.map(item => <Link key={item.id} to={item.href} aria-label={item.label} aria-current={item.current} title={item.label} onClick={event => guardArticleNavigation(event, item.id)}>
          {activeView === "moderator-logs" && item.id === "moderation" ? <i className="fa-solid fa-clock-rotate-left" aria-hidden="true" /> : navAssets[item.id] ? <img src={navAssets[item.id]} alt="" /> : <i className={item.icon} aria-hidden="true" />}
          <span className={styles.navLabel} aria-hidden="true">{item.label}</span>
          {activeView === "moderator-logs" && item.id === "moderation" && <span className={styles.mobileNavLabel} aria-hidden="true">{t("adminAuditLogNav")}</span>}
        </Link>)}
      </nav>
    </header>
    <dialog ref={sectionsDialog} id="admin-sections-dialog" className={styles.sectionsDialog} aria-labelledby="admin-sections-title" onClose={event => {
      if (!event.currentTarget.open) setSectionsOpen(false);
    }}>
      <div className={styles.sectionsDialogHeader}>
        <h2 id="admin-sections-title">{t("adminAllSections")}</h2>
        <button type="button" onClick={() => sectionsDialog.current?.close()}>{t("close")}</button>
      </div>
      {sectionsOpen && <nav aria-labelledby="admin-sections-title">
        {navigationLinks.map(item => <Link key={item.id} to={item.href} aria-current={item.current} onClick={event => {
          guardArticleNavigation(event, item.id);
          if (!event.defaultPrevented && event.button === 0 && !event.metaKey && !event.altKey && !event.ctrlKey && !event.shiftKey) sectionsDialog.current?.close();
        }}>{item.label}</Link>)}
      </nav>}
    </dialog>
    {activeView === "dashboard" && <h2 className={styles.workspaceTitle}>{t("adminWorkspace")}</h2>}
    {activeView === "dashboard" && <>
    <AdminPersonalMetrics key={user.id} userId={user.id} className={styles.dashboardMetrics} />
    <details className={styles.platformDetails}>
    <summary className={styles.platformSummary}>
      <h3 className={styles.platformTitle} ref={dashboardTitle} tabIndex={-1}>{t("adminPlatformMetrics")}</h3>
    </summary>
    {dashboardLoading && <section className={styles.summary} aria-label={t("loading")} aria-busy={true}>{Array.from({ length: 6 }, (_, index) => <div className={`${styles.summaryCard} ${styles.skeleton}`} key={index} aria-hidden="true" />)}</section>}
    {!dashboardLoading && !dashboardError && dashboard && <section className={styles.summary} aria-label={t("adminPlatformMetrics")}>
      {([["users", dashboard.users], ["activeUsers", dashboard.activeUsers], ["hqUsers", dashboard.hqUsers], ["movies", dashboard.movies], ["reviews", dashboard.reviews], ["hiddenReviews", dashboard.hiddenReviews]] as const).map(([key, value]) => <div className={styles.summaryCard} key={key}><strong>{t(key)}</strong><div className={styles.summaryValue}>{value}</div></div>)}
    </section>}
    </details>
    {dashboardError && <p className={styles.error} role="alert" ref={dashboardAlert} tabIndex={-1}>{t("adminLoadError")} <RetryButton label={t("retry")} disabled={dashboardLoading} busy={dashboardLoading} onClick={() => {
      if (dashboardLoading) return;
      dashboardFocus.current = { scope: dashboardFocusScope.current, request: dashboardRequest.current + 1, origin: document.activeElement instanceof HTMLElement ? document.activeElement : null };
      setDashboard(null);
      setDashboardError(false);
      setDashboardLoading(true);
      setDashboardAttempt(value => value + 1);
    }} /></p>}
    </>}
    {activeView === "logs" && <AdminActivity />}
    {(activeView === "users" || activeView === "more-users" || activeView === "user-profile") && <AdminUsers
      onHqCountChange={delta => setDashboard(current => current ? { ...current, hqUsers: Math.max(0, current.hqUsers + delta) } : current)}
      activityMode={moreUsersContext}
      profileUserId={activeView === "user-profile" ? profileUserId : undefined}
      onOpenUserProfile={id => setSearchParams({ view: "user-profile", user: String(id), ...(moreUsersContext ? { from: "more-users" } : {}) })}
      onCloseUserProfile={() => {
        const logId = searchParams.get("focusLog");
        const logPage = searchParams.get("logPage");
        if (searchParams.get("from") === "moderator-logs" && logId && /^\d+$/.test(logId)) {
          setSearchParams({ view: "moderator-logs", focusLog: logId, ...(logPage ? { logPage } : {}) });
        }
        else if (searchParams.get("from") === "more-users") setSearchParams({ view: "more-users" });
        else setSearchParams({ view: "users" });
      }}
    />}
    {activeView === "movies" && <AdminMovies onTotalChange={updateMovieCount} />}
    {activeView === "reviews" && <AdminReviews />}
    {activeView === "review-detail" && <AdminReviewDetail />}
    {activeView === "comments" && <AdminComments />}
    {activeView === "lists" && <AdminLists />}
    {activeView === "list-detail" && <AdminListDetail />}
    {activeView === "moderation" && <AdminModerationReports className={styles.moderationFrameSection} />}
    {activeView === "queue" && <AdminModerationQueue />}
    {activeView === "conversations" && <AdminConversations />}
    {activeView === "notifications" && <AdminNotifications />}
    {activeView === "articles" && <AdminArticles key={user.id} onDirtyChange={setArticlesDirty} />}
    {activeView === "moderator-logs" && <AdminAuditLogs className={styles.logFrameSection} rowClassName={styles.logFrameCard} onOpenUserProfile={(id, logId, page) => setSearchParams({ view: "user-profile", user: String(id), from: "moderator-logs", focusLog: String(logId), ...(page > 0 ? { logPage: String(page) } : {}) })} />}
    {activeView === "reported-comment" && <AdminReportedCommentDetail />}
    {activeView === "reported-review" && <AdminReportedReviewDetail />}
    {activeView === "reported-reviews" && <AdminReportedReviews />}
    {activeView === "reported-comments" && <AdminReportedComments />}
    {activeView === "settings" && settingsPanel}
    <ConfirmDialog
      open={pendingArticleNavigation !== null}
      title={t("articleDiscardTitle")}
      description={t("articleDiscardDescription")}
      cancelLabel={t("articleKeepEditing")}
      confirmLabel={t("articleDiscardChanges")}
      trigger={pendingArticleNavigation?.trigger ?? null}
      onCancel={() => setPendingArticleNavigation(null)}
      onConfirm={() => {
        if (!pendingArticleNavigation) return;
        const { view } = pendingArticleNavigation;
        setPendingArticleNavigation(null);
        sectionsDialog.current?.close();
        setSearchParams(view === "dashboard" ? {} : { view });
      }}
    />
  </main>;
}
