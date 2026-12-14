import { useLayoutEffect, useRef, useState } from "react";
import { getMyCommentReport, reportComment } from "../api/comments.api";
import { getMyListReport, reportList } from "../api/lists.api";
import type { ReviewReportReason } from "../api/reviews.api";
import { readReportReceipt, readReportStatus } from "../api/reportResponse";
import { useLocale } from "../i18n";
import styles from "./ContentReportAction.module.css";

type Target = { type: "comment" | "list"; id: number };

export default function ContentReportAction({ type, id }: Target) {
  const { t } = useLocale();
  const reportLabel = t(type === "comment" ? "reportComment" : "reportList");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [reported, setReported] = useState(false);
  const [reason, setReason] = useState<ReviewReportReason>("SPAM");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreTriggerFocus = useRef(false);
  const statusRequest = useRef(0);

  useLayoutEffect(() => {
    if (open) panelRef.current?.focus();
    else if (restoreTriggerFocus.current) {
      restoreTriggerFocus.current = false;
      triggerRef.current?.focus();
    }
  }, [open]);

  const checkStatus = async () => {
    if (busy) return;
    const request = ++statusRequest.current;
    panelRef.current?.focus();
    setLoading(true);
    setError(false);
    try {
      const response = type === "comment" ? await getMyCommentReport(id) : await getMyListReport(id);
      if (request === statusRequest.current) setReported(readReportStatus(response.data).reported);
    } catch {
      if (request === statusRequest.current) setError(true);
    } finally {
      if (request === statusRequest.current) setLoading(false);
    }
  };

  const submit = async () => {
    if (busy || loading || error || reported) return;
    panelRef.current?.focus();
    setBusy(true);
    setError(false);
    try {
      const response = type === "comment" ? await reportComment(id, reason) : await reportList(id, reason);
      readReportReceipt(response.data);
      setReported(true);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return <div className={styles.report} data-content-report-type={type}>
    {!open && <button ref={triggerRef} type="button" className={styles.trigger} onClick={() => { setOpen(true); void checkStatus(); }}>{reportLabel}</button>}
    {open && <div ref={panelRef} className={styles.panel} role="group" aria-label={reportLabel} tabIndex={-1} aria-busy={loading || busy}>
      {loading && <p role="status">{t("loading")}</p>}
      {error && <p className={styles.error} role="alert">{t("contentReportError")} <button type="button" onClick={() => void checkStatus()}>{t("retry")}</button></p>}
      {!loading && !error && reported && <p role="status">{t("contentReported")}</p>}
      {!loading && !error && !reported && <>
        <label className={styles.reason}>{t("reportedReason")}
          <select value={reason} onChange={event => setReason(event.target.value as ReviewReportReason)} disabled={busy}>
            <option value="SPAM">{t("reviewReportReason_SPAM")}</option>
            <option value="INAPPROPRIATE_CONTENT">{t("reviewReportReason_INAPPROPRIATE_CONTENT")}</option>
            <option value="BULLYING">{t("reviewReportReason_BULLYING")}</option>
          </select>
        </label>
        <button type="button" disabled={busy} aria-busy={busy} onClick={() => void submit()}>{busy ? t("loading") : t("submitReport")}</button>
      </>}
      <button type="button" className={styles.close} onClick={() => {
        restoreTriggerFocus.current = true;
        statusRequest.current += 1;
        setLoading(false);
        setOpen(false);
        setError(false);
      }}>{t("cancel")}</button>
    </div>}
  </div>;
}
