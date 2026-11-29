import { Link } from "react-router-dom";
import { useEffect } from "react";
import { useLocale } from "../i18n";
import { useSiteConfig } from "../context/SiteConfigContext";
import styles from "./MaintenancePage.module.css";

export default function MaintenancePage() {
  const { path, t } = useLocale();
  const { config } = useSiteConfig();
  const siteName = config?.siteName || "REWIND";
  useEffect(() => {
    const previousTitle = document.title;
    document.title = `${t("maintenanceTitle")} | ${siteName}`;
    return () => { document.title = previousTitle; };
  }, [siteName, t]);

  return <main className={styles.page} aria-labelledby="maintenance-title">
    <div className={styles.backdrop} aria-hidden="true"><span /><span /><span /><span /><span /><span /></div>
    <section className={styles.panel}>
      <div className={styles.wordmark} aria-label="REWIND">REWIND<span>.</span></div>
      <p className={styles.eyebrow}>{t("maintenanceEyebrow")}</p>
      <h1 id="maintenance-title">{t("maintenanceTitle")}</h1>
      <p className={styles.message}>{t("maintenanceMessage")}</p>
      <div className={styles.actions}>
        <button type="button" onClick={() => window.location.reload()}>{t("maintenanceRetry")}</button>
        <Link to={path("/login")}>{t("maintenanceAdminLogin")}</Link>
      </div>
      <p className={styles.note}>{t("maintenanceNote")}</p>
    </section>
  </main>;
}
