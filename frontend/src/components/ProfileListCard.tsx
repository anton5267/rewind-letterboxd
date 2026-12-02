import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { getListItems, type UserListItem } from "../api/lists.api";
import type { ProfileList } from "../api/profile.api";
import { editorialText, formatMovieCount, useLocale } from "../i18n";
import ListPosterStack from "./ListPosterStack";
import RetryNotice from "./RetryNotice";
import { toTagSlug } from "../utils/tagSlug";
import styles from "./ProfileListCard.module.css";

type ListPreview = { status: "loading" | "retrying" | "error" } | { status: "ready"; items: UserListItem[] };

export default function ProfileListCard({ list, ownerId, enabled, description, tags }: { list: ProfileList; ownerId: number; enabled: boolean; description?: string | null; tags?: string[] }) {
  const { path, t, lang } = useLocale();
  const [preview, setPreview] = useState<ListPreview>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const card = useRef<HTMLLIElement>(null);
  const posters = useRef<HTMLAnchorElement>(null);
  const retryFocus = useRef<{ attempt: number; origin: Element | null } | null>(null);
  useEffect(() => {
    if (!enabled) {
      retryFocus.current = null;
      setPreview({ status: "loading" });
      return;
    }
    let current = true;
    setPreview(previous => previous.status === "retrying" ? previous : { status: "loading" });
    getListItems(list.id).then(({ data }) => { if (current) setPreview({ status: "ready", items: data }); })
      .catch(() => { if (current) setPreview({ status: "error" }); });
    return () => { current = false; };
  }, [attempt, enabled, list.id, ownerId]);
  useEffect(() => {
    const pending = retryFocus.current;
    if (!enabled || pending?.attempt !== attempt || (preview.status !== "error" && preview.status !== "ready")) return;
    const frame = window.requestAnimationFrame(() => {
      if (retryFocus.current !== pending) return;
      retryFocus.current = null;
      const active = document.activeElement;
      if (active !== document.body && active !== pending.origin) return;
      if (preview.status === "error") {
        card.current?.querySelector<HTMLButtonElement>("[data-retry-button]")?.focus();
      } else {
        posters.current?.focus();
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [attempt, enabled, preview.status]);

  const retry = () => {
    const nextAttempt = attempt + 1;
    if (preview.status !== "error" || retryFocus.current?.attempt === nextAttempt) return;
    retryFocus.current = { attempt: nextAttempt, origin: document.activeElement };
    setPreview({ status: "retrying" });
    setAttempt(nextAttempt);
  };
  const items = preview.status === "ready" ? preview.items : null;
  const retrying = preview.status === "retrying";
  const title = editorialText(list.name, t("searchLists"));
  const href = path(list.isPublic ? `/lists/public/${list.id}` : `/lists?list=${list.id}`);
  return <li ref={card} className={styles.card} data-profile-list-id={list.id} aria-busy={enabled && (retrying || preview.status === "loading")}>
    <div className={styles.heading}><h3><Link to={href}>{title}</Link></h3>{items && <span>{formatMovieCount(items.length, lang)}</span>}</div>
    <div className={styles.preview}>
      {preview.status === "error" || retrying ? (
        <RetryNotice className={styles.error} message={t("loadItemsError")} retryLabel={t("retry")} busy={retrying} keepFocusWhileBusy onRetry={retry} />
      ) : items ? (
        <Link ref={posters} className={styles.posters} data-profile-list-posters={list.id} tabIndex={-1} to={href} aria-label={title}>
          <ListPosterStack movies={items.map(item => item.movie)} label={title} fallbackTitle={t("untitledFilm")} layout="catalog" />
        </Link>
      ) : <p className={styles.loading} role="status">{t("loading")}</p>}
    </div>
    {(description || (tags && tags.length > 0)) && <div className={styles.body} data-profile-list-body>{description && <p className={styles.description}>{description}</p>}{tags && tags.length > 0 && <div className={styles.tags} role="group" aria-label={t("tags")}>{tags.map(tag => <Link key={tag} to={path(`/lists/discover?feed=recent&tag=${encodeURIComponent(toTagSlug(tag))}`)}>#{tag}</Link>)}</div>}</div>}
  </li>;
}
