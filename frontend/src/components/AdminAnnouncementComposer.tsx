import { useEffect, useRef, useState } from "react";
import { getAdminAnnouncementAudienceCount, sendAdminAnnouncement, sendAdminUserNotice } from "../api/admin.api";
import { useLocale } from "../i18n";
import styles from "./AdminActivity.module.css";

type Kind = "FEATURES" | "UPDATES";
type Draft = { titleUk: string; bodyUk: string; titleEn: string; bodyEn: string };
export type PendingAnnouncementRequest = { fingerprint: string; key: string };
const emptyDraft: Draft = { titleUk: "", bodyUk: "", titleEn: "", bodyEn: "" };

export default function AdminAnnouncementComposer({
  initialKind,
  onClose,
  pendingRequest,
  recipient,
}: {
  initialKind: Kind;
  onClose: () => void;
  pendingRequest: React.MutableRefObject<PendingAnnouncementRequest | null>;
  recipient?: { id: number; name: string; reason: "COMPLAINT" | "BLOCKING" };
}) {
  const { lang, t } = useLocale();
  const en = lang === "en";
  const [kind, setKind] = useState<Kind>(initialKind);
  const [draft, setDraft] = useState(emptyDraft);
  const [audience, setAudience] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const campaignSelect = useRef<HTMLSelectElement>(null);
  const firstTitle = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    if (!recipient) {
      getAdminAnnouncementAudienceCount().then(({ data }) => { if (active) setAudience(data.count); })
        .catch(() => { if (active) setAudience(null); });
    }
    const frame = window.requestAnimationFrame(() => recipient ? firstTitle.current?.focus() : campaignSelect.current?.focus());
    return () => { active = false; window.cancelAnimationFrame(frame); };
  }, []);

  const update = (key: keyof Draft, value: string) => setDraft(current => ({ ...current, [key]: value }));
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy || (!recipient && (audience === null || audience < 1))) return;
    const prompt = recipient
      ? en
        ? `Send this ${recipient.reason === "COMPLAINT" ? "complaint" : "blocking"} notice to ${recipient.name}? It will appear only in this user's REWIND notification inbox.`
        : `Надіслати це сповіщення про ${recipient.reason === "COMPLAINT" ? "скаргу" : "блокування"} користувачу ${recipient.name}? Воно з’явиться лише у його сповіщеннях REWIND.`
      : en
        ? `Send this in-app announcement to ${audience} active users? It will appear in their REWIND notification inbox.`
        : `Надіслати це оголошення ${audience} активним користувачам? Воно з’явиться у їхній скриньці сповіщень REWIND.`;
    if (!window.confirm(prompt)) return;
    setBusy(true); setError(false); setMessage("");
    try {
      const fingerprint = JSON.stringify({ kind, recipientId: recipient?.id, reason: recipient?.reason, ...draft });
      if (!pendingRequest.current || pendingRequest.current.fingerprint !== fingerprint) {
        pendingRequest.current = { fingerprint, key: crypto.randomUUID() };
      }
      if (recipient) {
        await sendAdminUserNotice(recipient.id, { reason: recipient.reason, idempotencyKey: pendingRequest.current.key, ...draft });
      } else {
        const { data } = await sendAdminAnnouncement({ kind, idempotencyKey: pendingRequest.current.key, ...draft });
        setMessage(en ? `Sent to ${data.deliveredCount} users.` : `Надіслано користувачам: ${data.deliveredCount}.`);
      }
      pendingRequest.current = null;
      setDraft(emptyDraft);
      if (recipient) setMessage(en ? "Notice sent to this user's REWIND inbox." : "Сповіщення надіслано у REWIND цього користувача.");
    } catch {
      setError(true);
      setMessage(en ? `Could not send the ${recipient ? "notice" : "announcement"}. Please retry.` : `Не вдалося надіслати ${recipient ? "сповіщення" : "оголошення"}. Спробуй ще раз.`);
    } finally { setBusy(false); }
  };

  const title = (key: keyof Draft) => key.startsWith("title");
  const maxLength = (key: keyof Draft) => title(key) ? 120 : 1000;
  return <form className={styles.announcementForm} onSubmit={event => { void submit(event); }} aria-busy={busy}>
    <button className={styles.announcementCancel} type="button" disabled={busy} onClick={onClose}>{t("cancel")}</button>
    {!recipient && <label>{en ? "Campaign" : "Тип оголошення"}<select ref={campaignSelect} value={kind} disabled={busy} onChange={event => setKind(event.target.value as Kind)}>
      <option value="FEATURES">{en ? "New features" : "Нові функції"}</option><option value="UPDATES">{en ? "Updates" : "Оновлення"}</option>
    </select></label>}
    {(["titleUk", "bodyUk", "titleEn", "bodyEn"] as const).map(key => {
      const langLabel = key.endsWith("Uk") ? "Українською" : "In English";
      const fieldLabel = title(key) ? (en ? "Title" : "Заголовок") : (en ? "Message" : "Текст повідомлення");
      const label = `${fieldLabel} · ${langLabel}`;
      return <label key={key}>{label}{title(key)
        ? <input ref={key === "titleUk" ? firstTitle : undefined} required maxLength={maxLength(key)} value={draft[key]} disabled={busy} onChange={event => update(key, event.target.value)} />
        : <textarea required maxLength={maxLength(key)} rows={3} value={draft[key]} disabled={busy} onChange={event => update(key, event.target.value)} />}</label>;
    })}
    <p className={styles.campaignHint}>{recipient
      ? (en ? `Recipient: ${recipient.name}. In-app only; no email or push.` : `Отримувач: ${recipient.name}. Лише у REWIND, без email і push.`)
      : audience === null
      ? (en ? "Loading active audience…" : "Завантажую кількість активних користувачів…")
      : (en ? `Recipients: ${audience} active users. In-app only; no email or push.` : `Отримувачі: ${audience} активних користувачів. Лише у сайті, без email і push.`)}</p>
    <button type="submit" disabled={busy || (!recipient && (audience === null || audience < 1)) || Object.values(draft).some(value => !value.trim())}>
      {busy ? (en ? "Sending…" : "Надсилаю…") : (en ? "Review and send" : "Перевірити й надіслати")}
    </button>
    {message && <p role={error ? "alert" : "status"}>{message}</p>}
  </form>;
}
