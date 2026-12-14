import styles from "./Header.module.css";
import MobileNavIcon from "./MobileNavIcon";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useLocale } from "../i18n";
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { getUnreadMessageCount } from "../api/messages.api";
import { getUnreadNotificationCount } from "../api/notifications.api";
import { getAuthReturnTo } from "../auth/authReturnTo";
import LanguageSwitchLink from "./LanguageSwitchLink";
import { UNREAD_COUNTS_CHANGED_EVENT } from "../utils/unreadEvents";
import { isDocumentVisible } from "../utils/documentVisibility";
import { toTagSlug } from "../utils/tagSlug";
import { useSiteConfig } from "../context/SiteConfigContext";

// WebKit otherwise blurs the account toggle and dismisses its menu before click.
function focusMenuControl(event: MouseEvent<HTMLElement>) {
  if (event.button !== 0 || !(event.target instanceof Element)) return;
  const control = event.target.closest<HTMLElement>("button, a[href]");
  if (!control || !event.currentTarget.contains(control)) return;
  event.preventDefault();
  control.focus({ preventScroll: true });
}

export default function Header() {
  const { user } = useAuth();
  return <HeaderContent key={user?.id ?? "guest"} />;
}

function HeaderContent() {
  const { isAuth, user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { path, t } = useLocale();
  const returnTo = getAuthReturnTo({ returnTo: location.pathname + location.search + location.hash }, path)
    ?? getAuthReturnTo(location.state, path);
  const guestAuthState = returnTo ? { returnTo } : undefined;
  const { config, loaded: siteConfigLoaded } = useSiteConfig();
  const journalEnabled = !siteConfigLoaded || config?.journalEnabled !== false;
  const [logoutError, setLogoutError] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const logoutPending = useRef(false);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [scrolled, setScrolled] = useState(() => window.scrollY > 0);
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const mobileMenuRef = useRef<HTMLElement>(null);
  const accountToggleRef = useRef<HTMLButtonElement>(null);
  const accountAreaRef = useRef<HTMLDivElement>(null);
  const mobileNavRef = useRef<HTMLElement>(null);
  const lastLocation = useRef(location);

  const focusVisibleNavigation = () => {
    const targets = [accountToggleRef.current, menuToggleRef.current, mobileNavRef.current?.querySelector<HTMLAnchorElement>("a")];
    targets.find(target => target && target.getClientRects().length > 0)?.focus();
  };

  useEffect(() => {
    const updateScrolled = () => setScrolled(window.scrollY > 0);
    updateScrolled();
    window.addEventListener("scroll", updateScrolled, { passive: true });
    return () => window.removeEventListener("scroll", updateScrolled);
  }, []);

  useEffect(() => {
    if (!isAuth) {
      setUnreadMessages(0);
      setUnreadNotifications(0);
      return;
    }
    let active = true;
    let unreadRequest = 0;
    const refreshUnread = () => {
      if (!isDocumentVisible()) return;
      const requestId = ++unreadRequest;
      const isCurrentRequest = () => active && requestId === unreadRequest;
      void getUnreadMessageCount()
        .then(({ data }) => { if (isCurrentRequest()) setUnreadMessages(data.count); })
        .catch(() => {
          // The navigation remains usable when the optional message counter fails.
        });
      void getUnreadNotificationCount()
        .then(({ data }) => { if (isCurrentRequest()) setUnreadNotifications(data.count); })
        .catch(() => {
          // The navigation remains usable when the optional notification counter fails.
        });
    };
    refreshUnread();
    window.addEventListener(UNREAD_COUNTS_CHANGED_EVENT, refreshUnread);
    const timer = window.setInterval(refreshUnread, 30_000);
    return () => {
      active = false;
      window.removeEventListener(UNREAD_COUNTS_CHANGED_EVENT, refreshUnread);
      window.clearInterval(timer);
    };
  }, [isAuth]);

  useEffect(() => {
    const previous = lastLocation.current;
    if (previous.key === location.key) return;
    lastLocation.current = location;
    if (accountOpen && previous.pathname === location.pathname && previous.search === location.search
      && previous.hash === location.hash && accountAreaRef.current?.contains(document.activeElement)) {
      accountToggleRef.current?.focus();
    }
    setAccountOpen(false);
    if (mobileMenuOpen) {
      setMobileMenuOpen(false);
      window.requestAnimationFrame(() => menuToggleRef.current?.focus());
    }
  }, [location, accountOpen, mobileMenuOpen]);

  useEffect(() => {
    if (!accountOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !accountAreaRef.current?.contains(event.target)) setAccountOpen(false);
    };
    const desktop = window.matchMedia("(min-width: 768px)");
    const closeAtBreakpoint = () => {
      if (desktop.matches) return;
      setAccountOpen(false);
      window.requestAnimationFrame(focusVisibleNavigation);
    };
    document.addEventListener("pointerdown", closeOutside);
    desktop.addEventListener("change", closeAtBreakpoint);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      desktop.removeEventListener("change", closeAtBreakpoint);
    };
  }, [accountOpen]);

  const closeMobileMenu = () => {
    setMobileMenuOpen(false);
    window.requestAnimationFrame(() => menuToggleRef.current?.focus());
  };

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const firstFocusable = mobileMenuRef.current?.querySelector<HTMLElement>("a, button");
    firstFocusable?.focus();
    const mobile = window.matchMedia("(max-width: 767px)");
    const closeAtBreakpoint = () => {
      if (mobile.matches) return;
      setMobileMenuOpen(false);
      window.requestAnimationFrame(focusVisibleNavigation);
    };
    mobile.addEventListener("change", closeAtBreakpoint);
    return () => mobile.removeEventListener("change", closeAtBreakpoint);
  }, [mobileMenuOpen]);

  const handleMobileMenuKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeMobileMenu();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = mobileMenuRef.current?.querySelectorAll<HTMLElement>("a, button");
    if (!focusable?.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  const handleLogout = async () => {
    if (logoutPending.current) return;
    logoutPending.current = true;
    setLogoutBusy(true);
    setLogoutError(false);
    try {
      await logout();
      navigate(path("/login"));
    } catch {
      setLogoutError(true);
    } finally {
      logoutPending.current = false;
      setLogoutBusy(false);
    }
  };

  // Person/filmography pages use the same dark canvas as the Figma Actor frames;
  // only Journal keeps its light editorial header treatment.
  const mobileDetailHeader = /^\/(uk|en)\/(films|reviews)\/[^/]+\/?$/.test(location.pathname);
  const mobilePopularReviewsHeader = /^\/(uk|en)\/reviews\/?$/.test(location.pathname);
  const mobileFilmsHeader = /^\/(uk|en)\/films\/?$/.test(location.pathname);
  const mobileListDetailHeader = /^\/(uk|en)\/lists\/public\/[^/]+\/?$/.test(location.pathname);
  const searchPageHeader = /^\/(uk|en)\/search\/?$/.test(location.pathname);
  const mobileSearchHeader = searchPageHeader;
  const mobileHomeHeader = /^\/(uk|en)\/home\/?$/.test(location.pathname);
  const mobileCommunityHeader = /^\/(uk|en)\/community(?:\/reviewers)?\/?$/.test(location.pathname);
  const mobilePersonHeader = /^\/(uk|en)\/people\/(actor|director|producer|writer)\/[^/]+\/?$/.test(location.pathname);
  const mobilePublicProfileHeader = /^\/(uk|en)\/users\/\d+\/?$/.test(location.pathname);
  const mobileProfileHeader = /^\/(uk|en)\/profile\/?$/.test(location.pathname);
  const mobileUserListsHeader = /^\/(uk|en)\/lists\/?$/.test(location.pathname);
  const settingsView = new URLSearchParams(location.search).get("settings");
  const mobileProfileSettingsHeader = mobileProfileHeader && ["profile", "authentication", "avatar", "connections"].includes(settingsView ?? "");
  const mobileEmailActionHeader = /^\/(uk|en)\/email-action\/?$/.test(location.pathname);
  const mobileAuthHeader = /^\/(uk|en)\/(auth|login|register|forgot-password|reset-password|email-action|link-account)\/?$/.test(location.pathname) && !mobileEmailActionHeader;
  const accountLinkHeader = /^\/(uk|en)\/link-account\/?$/.test(location.pathname);
  const listParams = new URLSearchParams(location.search);
  const listsLandingHeader = /^\/(uk|en)\/lists\/discover\/?$/.test(location.pathname)
    && !toTagSlug(listParams.get("tag") ?? "");
  const mobileTaggedListsHeader = /^\/(uk|en)\/lists\/discover\/?$/.test(location.pathname)
    && Boolean(toTagSlug(listParams.get("tag") ?? ""));
  const listsFeedHeader = listsLandingHeader && Boolean(listParams.get("feed"));

  return (
    <header className={`
      ${styles.header}
      ${scrolled ? styles.scrolled : ""}
      ${mobileDetailHeader ? styles.mobileDetail : ""}
      ${mobilePopularReviewsHeader ? styles.mobilePopularReviews : ""}
      ${mobileFilmsHeader ? styles.mobileFilms : ""}
      ${mobileListDetailHeader ? styles.mobileListDetail : ""}
      ${mobileSearchHeader ? styles.mobileSearch : ""}
      ${searchPageHeader ? styles.searchPage : ""}
      ${mobileHomeHeader ? styles.mobileHome : ""}
      ${mobileCommunityHeader ? styles.mobileCommunity : ""}
      ${mobilePersonHeader ? styles.mobilePerson : ""}
      ${mobilePublicProfileHeader ? styles.mobilePublicProfile : ""}
      ${mobileProfileHeader ? styles.mobileProfile : ""}
      ${mobileUserListsHeader ? styles.mobileUserLists : ""}
      ${mobileProfileSettingsHeader ? styles.mobileProfileSettings : ""}
      ${mobileAuthHeader ? styles.mobileAuth : ""}
      ${mobileEmailActionHeader ? styles.mobileEmailAction : ""}
      ${accountLinkHeader ? styles.accountLinkDesktop : ""}
      ${listsLandingHeader ? styles.listsLanding : ""}
      ${mobileTaggedListsHeader ? styles.mobileTaggedLists : ""}
    `}>

      {listsLandingHeader && <div className={styles.listLandingControls}>
        <Link to={path(listsFeedHeader ? "/lists/discover" : "/home")} aria-label={listsFeedHeader ? t("discoverLists") : t("home")}><i className="fa-solid fa-chevron-left" aria-hidden="true" /></Link>
        <Link to={path("/lists/discover?feed=recent")} aria-label={t("listFeedRecent")}><i className="fa-solid fa-clock-rotate-left" aria-hidden="true" /></Link>
      </div>}

      {/* LOGO */}
      <Link to={path("/home")} className={styles.logo}>
        <img
          src={config?.siteLogoUrl ?? `${import.meta.env.BASE_URL}logo.png`}
          alt={config?.siteName ?? "REWIND"}
          width={184}
          height={30}
          className={styles.logoImage}
        />
      </Link>

      <nav className={styles.desktopNav} aria-label={t("mainNavigation")}>
        <Link to={path("/films/discover")}>{t("films")}</Link>
        <Link to={path("/lists/discover")}>{t("searchLists")}</Link>
        <Link to={path("/community")}>{t("searchMembers")}</Link>
        {journalEnabled && <Link to={path("/journal")}>{t("journal")}</Link>}
        <div ref={accountAreaRef} className={styles.accountArea}
          onMouseDown={focusMenuControl}
          onBlurCapture={event => {
            if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setAccountOpen(false);
          }}
          onKeyDown={event => {
            if (event.key !== "Escape" || !accountOpen) return;
            event.preventDefault();
            setAccountOpen(false);
            accountToggleRef.current?.focus();
          }}>
          <button ref={accountToggleRef} className={styles.accountToggle} type="button" aria-expanded={accountOpen} aria-controls={accountOpen ? "desktop-account-links" : undefined}
            onClick={event => {
              // WebKit can leave focus on the document after a pointer click.
              event.currentTarget.focus({ preventScroll: true });
              setAccountOpen(open => !open);
            }}>
            <span>{t("account")}</span>
            {isAuth && unreadMessages + unreadNotifications > 0 && <span className={styles.badge} aria-label={`${t("unread")}: ${unreadMessages + unreadNotifications}`}>{unreadMessages + unreadNotifications > 99 ? "99+" : unreadMessages + unreadNotifications}</span>}
          </button>
          {accountOpen && <div className={styles.accountPopover} id="desktop-account-links">
            {isAuth ? <>
              <Link to={path("/profile")}>{t("profile")}</Link>
              <Link to={path("/lists")}>{t("lists")}</Link>
              <Link to={`${path("/profile")}?settings=profile`}>{t("accountSettings")}</Link>
              <Link to={path("/notifications")}><span>{t("notifications")}</span>{unreadNotifications > 0 && <span className={styles.badge} aria-label={`${t("unread")}: ${unreadNotifications}`}>{unreadNotifications > 99 ? "99+" : unreadNotifications}</span>}</Link>
              <Link to={path("/messages")}><span>{t("messages")}</span>{unreadMessages > 0 && <span className={styles.badge} aria-label={`${t("unread")}: ${unreadMessages}`}>{unreadMessages > 99 ? "99+" : unreadMessages}</span>}</Link>
              {user?.role === "ADMIN" && <Link to={path("/admin")}>{t("adminDashboard")}</Link>}
              <button type="button" aria-disabled={logoutBusy || undefined} aria-busy={logoutBusy} onClick={() => { void handleLogout(); }}>{t("logout")}</button>
            </> : <>
              <Link to={path("/auth")} state={guestAuthState}>{t("account")}</Link>
              <Link to={path("/login")} state={guestAuthState}>{t("login")}</Link>
              <Link to={path("/register")} state={guestAuthState}>{t("register")}</Link>
            </>}
            <LanguageSwitchLink compact />
          </div>}
        </div>
      </nav>
      {logoutError && <p className={styles.logoutError} role="alert">{t("logoutError")}</p>}

      {/* SEARCH */}
      <Link to={path("/search")} className={styles.search} aria-label={t("globalSearch")}>
        <span className={styles.searchIcon} aria-hidden="true">
          <img src={`${import.meta.env.BASE_URL}images/header-search.svg`} alt="" />
        </span>
      </Link>

      <button ref={menuToggleRef} className={styles.menuToggle} type="button" aria-expanded={mobileMenuOpen} aria-controls={mobileMenuOpen ? "mobile-more-menu" : undefined} aria-label={mobileMenuOpen ? t("closeMenu") : t("menu")} onClick={() => mobileMenuOpen ? closeMobileMenu() : setMobileMenuOpen(true)}>
        <i className={`fa-solid ${mobileMenuOpen ? "fa-xmark" : "fa-bars"}`} aria-hidden="true"></i>
      </button>

      {mobileMenuOpen && <>
        <button className={styles.menuBackdrop} type="button" aria-label={t("closeMenu")} onClick={closeMobileMenu} />
        <nav ref={mobileMenuRef} className={styles.mobileMenu} id="mobile-more-menu" aria-label={t("moreNavigation")} onKeyDown={handleMobileMenuKeyDown}>
          <Link to={path("/films")}>{t("films")}</Link>
          <Link to={path("/community")}>{t("community")}</Link>
          {isAuth ? <>
            <Link to={path("/lists")}>{t("lists")}</Link>
            <Link to={path("/notifications")}><span>{t("notifications")}</span>{unreadNotifications > 0 && <span className={styles.badge} aria-label={`${t("unread")}: ${unreadNotifications}`}>{unreadNotifications > 99 ? "99+" : unreadNotifications}</span>}</Link>
            <Link to={path("/messages")}><span>{t("messages")}</span>{unreadMessages > 0 && <span className={styles.badge} aria-label={`${t("unread")}: ${unreadMessages}`}>{unreadMessages > 99 ? "99+" : unreadMessages}</span>}</Link>
            {user?.role === "ADMIN" && <Link to={path("/admin")}>{t("adminDashboard")}</Link>}
            <button type="button" onMouseDown={focusMenuControl} aria-disabled={logoutBusy || undefined} aria-busy={logoutBusy} onClick={() => { void handleLogout(); }}>{t("logout")}</button>
          </> : <>
            <Link to={path("/auth")} state={guestAuthState}>{t("account")}</Link>
            <Link to={path("/login")} state={guestAuthState}>{t("login")}</Link>
            <Link to={path("/register")} state={guestAuthState}>{t("register")}</Link>
          </>}
          <LanguageSwitchLink compact />
        </nav>
      </>}

      <nav ref={mobileNavRef} className={styles.mobileNav} aria-label={t("mainNavigation")}>
        <NavLink end to={path("/home")} aria-label={t("home")}><MobileNavIcon name="home" /><span className={mobilePopularReviewsHeader ? styles.visuallyHidden : mobileHomeHeader || mobileDetailHeader || mobileListDetailHeader ? undefined : styles.visuallyHidden}>{t("home")}</span></NavLink>
        <NavLink to={path("/search")} aria-label={t("search")}><MobileNavIcon name="search" /><span className={mobilePopularReviewsHeader ? styles.visuallyHidden : mobileHomeHeader || mobileDetailHeader || mobileListDetailHeader ? undefined : styles.visuallyHidden}>{t("search")}</span></NavLink>
        <NavLink to={path("/films")} aria-label={t("add")}><MobileNavIcon name="add" /><span className={mobilePopularReviewsHeader ? styles.visuallyHidden : mobileHomeHeader || mobileDetailHeader || mobileListDetailHeader ? undefined : styles.visuallyHidden}>{t("add")}</span></NavLink>
        {journalEnabled && <NavLink to={path("/journal")} aria-label={t("journal")}><MobileNavIcon name="journal" /><span className={mobilePopularReviewsHeader ? styles.visuallyHidden : mobileHomeHeader || mobileDetailHeader || mobileListDetailHeader ? undefined : styles.visuallyHidden}>{t("journal")}</span></NavLink>}
        <NavLink to={path(isAuth ? "/profile" : "/auth")} state={isAuth ? undefined : { returnTo: path("/profile") }} aria-label={t("profile")}><MobileNavIcon name="profile" /><span className={mobilePopularReviewsHeader ? styles.visuallyHidden : mobileHomeHeader || mobileDetailHeader || mobileListDetailHeader ? undefined : styles.visuallyHidden}>{t("profile")}</span></NavLink>
      </nav>

    </header>
  );
}
