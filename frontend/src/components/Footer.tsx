import styles from "./Footer.module.css";
import { Link, useLocation } from "react-router-dom";
import { useLocale } from "../i18n";
import { useSiteConfig } from "../context/SiteConfigContext";

export default function Footer() {
  const { path, t } = useLocale();
  const { config, loaded } = useSiteConfig();
  const journalEnabled = !loaded || config?.journalEnabled !== false;
  const location = useLocation();
  const mobileAuthFooter = /^\/(uk|en)\/(auth|login|register|forgot-password|reset-password|email-action|link-account)\/?$/.test(location.pathname);
  const loginDesktopFigmaFooter = /^\/(uk|en)\/login\/?$/.test(location.pathname);
  const mobileDetailFooter = /^\/(uk|en)\/(films|reviews)\/\d+\/?$/.test(location.pathname);
  const mobilePopularReviewsFooter = /^\/(uk|en)\/reviews\/?$/.test(location.pathname);
  const mobileSearchFooter = /^\/(uk|en)\/search\/?$/.test(location.pathname);
  const mobileHomeFooter = /^\/(uk|en)\/home\/?$/.test(location.pathname);
  const mobilePersonFooter = /^\/(uk|en)\/people\/(actor|director|producer|writer)\/[^/]+\/?$/.test(location.pathname);
  const hqAccountsFooter = /^\/(uk|en)\/hq-accounts\/?$/.test(location.pathname);
  const mobileAboutFooter = /^\/(uk|en)\/about\/?$/.test(location.pathname);
  const settingsTab = new URLSearchParams(location.search).get("settings");
  const mobileSettingsFooter = /^\/(uk|en)\/profile\/?$/.test(location.pathname)
    && ["profile", "authentication", "avatar", "connections"].includes(settingsTab ?? "");
  const mobileServiceCompact = /^\/(uk|en)\/(help|faq|contact|rules|terms|conditions|safety-notice|hq-accounts|privacy|film-data|important-data|delete-account)\/?$/.test(location.pathname);
  const mobileFooterHidden = mobileAuthFooter || mobileDetailFooter || mobilePopularReviewsFooter || mobileSearchFooter
    || mobileHomeFooter || mobilePersonFooter || mobileSettingsFooter;
  return (
      <footer className={`${styles.footer} ${mobileFooterHidden ? styles.mobileHidden : ""} ${mobileServiceCompact ? styles.mobileServiceCompact : ""} ${mobileAboutFooter ? styles.mobileAboutFooter : ""} ${hqAccountsFooter ? styles.hqAccountsDesktopParity : ""} ${loginDesktopFigmaFooter ? styles.loginDesktopFigmaParity : ""}`}>

      {/* TOP LINE */}
      <div className={styles.top}>

        {/* LOGO */}
        <div className={styles.logo}>
          <img src={config?.siteLogoUrl ?? `${import.meta.env.BASE_URL}logo.png`} alt={config?.siteName ?? "REWIND"} width={184} height={30} />
        </div>

        {/* NAV */}
        <nav className={styles.nav} aria-label={t("moreNavigation")}>
          <Link to={path("/about")}>{t("about")}</Link>
          {journalEnabled && <Link to={path("/journal")}>{t("journalNews")}</Link>}
          <Link to={path("/help")}>{t("help")}</Link>
          <Link to={path("/terms")}>{t("footerTerms")}</Link>
          <Link to={path("/contact")}>{t("footerContacts")}</Link>
        </nav>

      </div>

      {/* SOCIAL — */}
      <div className={styles.socialCenter} aria-hidden="true">
        <img src={`${import.meta.env.BASE_URL}images/footer-social.svg`} alt="" />
      </div>

      {/* BOTTOM */}
      <div className={styles.bottom}>
        © {new Date().getFullYear()} Rewind. {t("footerMade")} {t("filmDataFrom")} <Link to={path("/about#about-credits-title")}>{t("credits")}</Link>
      </div>
      <nav className={styles.secondaryNav} aria-label={t("footerInformation")}>
        <Link to={path("/privacy")}>{t("privacy")}</Link>
        <Link to={path("/film-data")}>{t("filmData")}</Link>
        <Link to={path("/delete-account")}>{t("deleteAccount")}</Link>
      </nav>

    </footer>
  );
}
