import { useEffect, useRef, useState } from "react";
import { restoreAdminSiteLogo, uploadAdminSiteLogo, type AdminSetting } from "../api/admin.api";
import { useLocale } from "../i18n";
import styles from "./AdminSiteLogoEditor.module.css";

const MAX_LOGO_BYTES = 2 * 1024 * 1024;

type Props = {
  currentUrl: string | null;
  hasCustomLogo: boolean;
  onSaved: (setting: AdminSetting) => void;
};

export default function AdminSiteLogoEditor({ currentUrl, hasCustomLogo, onSaved }: Props) {
  const { t } = useLocale();
  const inputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageFailed, setImageFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<"saved" | "restored" | "error" | null>(null);

  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);
  useEffect(() => { setImageFailed(false); }, [currentUrl]);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (!(["image/png", "image/jpeg"].includes(file.type)) || file.size > MAX_LOGO_BYTES) {
      setFeedback("error");
      return;
    }
    setFeedback(null);
    setPreviewUrl(URL.createObjectURL(file));
    setBusy(true);
    try {
      const { data } = await uploadAdminSiteLogo(file);
      onSaved(data);
      setPreviewUrl(null);
      setFeedback("saved");
    } catch {
      setPreviewUrl(null);
      setFeedback("error");
    } finally {
      setBusy(false);
    }
  };

  const restoreDefault = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const { data } = await restoreAdminSiteLogo();
      onSaved(data);
      setFeedback("restored");
    } catch {
      setFeedback("error");
    } finally {
      setBusy(false);
    }
  };

  const fallbackLogo = `${import.meta.env.BASE_URL}logo.png`;
  const src = previewUrl ?? (!imageFailed && currentUrl ? currentUrl : fallbackLogo);

  return <div className={styles.editor}>
    <div className={styles.preview}>
      <img src={src} alt={t("adminSiteLogoPreview")} onError={() => setImageFailed(true)} />
    </div>
    <div className={styles.actions}>
      <span className={styles.label}>{t("adminSiteLogo")}</span>
      <input
        ref={inputRef}
        className={styles.fileInput}
        type="file"
        accept="image/png,image/jpeg"
        aria-label={t("adminSiteLogo")}
        disabled={busy}
        onChange={event => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          void handleFile(file);
        }}
      />
      <button type="button" className={styles.change} aria-label={t("adminSiteLogoChange")} disabled={busy} onClick={() => inputRef.current?.click()}>
        <span aria-hidden="true">+</span>
      </button>
      {hasCustomLogo && <button type="button" className={styles.restore} disabled={busy} onClick={() => void restoreDefault()}>
        {busy ? t("loading") : t("adminSiteLogoRestore")}
      </button>}
    </div>
    <p className={styles.hint}>{t("adminSiteLogoHint")}</p>
    {feedback && <p className={feedback === "error" ? styles.error : styles.status} role={feedback === "error" ? "alert" : "status"}>
      {feedback === "saved" ? t("adminSiteLogoSaved") : feedback === "restored" ? t("adminSiteLogoRestored") : t("adminSiteLogoError")}
    </p>}
  </div>;
}
