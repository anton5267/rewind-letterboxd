import RetryNotice from "../../components/RetryNotice";
import { useLocale } from "../../i18n";
import styles from "../Profile.module.css";
import type { ProfileNewsletterModel } from "./useProfileNewsletter";

export default function ProfileNewsletterSettings({ newsletter, className }: {
  newsletter: ProfileNewsletterModel;
  className?: string;
}) {
  const { t } = useLocale();
  const {
    newsletterLoading, newsletterLoadError, newsletterBusy, newsletterSaveError,
    newsletterSaved, newsletterSubscribed, retryNewsletterLoad, retryNewsletter, toggleNewsletter,
  } = newsletter;

  return <section
    className={className ?? `${styles.section} ${styles.settingsSection}`}
    aria-labelledby="newsletter-settings"
    aria-busy={newsletterLoading || newsletterBusy}
  >
    <h2 id="newsletter-settings" tabIndex={-1} className={styles.retryFocusHeading}>{t("newsletter")}</h2>
    {newsletterLoading && <p className={styles.feedback} role="status">{t("loading")}</p>}
    {newsletterLoadError && <RetryNotice className={styles.feedback} message={t("loadNewsletterError")} retryLabel={t("retry")} onRetry={retryNewsletterLoad} />}
    {newsletterSaveError && <RetryNotice className={styles.feedback} message={t("newsletterError")} retryLabel={t("retry")} onRetry={retryNewsletter} />}
    {!newsletterLoading && !newsletterLoadError && <label>
      <input
        type="checkbox"
        aria-busy={newsletterBusy}
        checked={newsletterSubscribed}
        disabled={newsletterBusy}
        onChange={event => { void toggleNewsletter(event.currentTarget.checked, event.currentTarget); }}
      /> {t("newsletterEnabled")}
    </label>}
    {newsletterSaved && <p className={styles.feedback} role="status">{t("newsletterSaved")}</p>}
  </section>;
}
