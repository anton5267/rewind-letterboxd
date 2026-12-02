import { useEffect, useId, useRef, useState } from "react";
import { isAxiosError } from "axios";
import { Link } from "react-router-dom";
import { getPublicList, type PublicListDetails } from "../api/lists.api";
import { editorialText, formatMovieCount, useLocale } from "../i18n";
import CommentThread from "./comments/CommentThread";
import ListPosterStack from "./ListPosterStack";
import RetryNotice from "./RetryNotice";
import styles from "./PinnedProfileList.module.css";

type PinnedListState = { status: "loading" | "retrying" | "error" | "unavailable" }
  | { status: "ready"; list: PublicListDetails };

export default function PinnedProfileList(
  { listId, ownerId }: { listId: number; ownerId: number },
) {
  const { t, path, lang } = useLocale();
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const retryFocus = useRef<{ attempt: number; origin: Element | null } | null>(null);
  const [state, setState] = useState<PinnedListState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setState(previous => previous.status === "retrying" ? previous : { status: "loading" });
    getPublicList(listId).then(({ data }) => {
      if (!current) return;
      setState(data.id === listId && data.ownerId === ownerId ? { status: "ready", list: data } : { status: "unavailable" });
    }).catch((failure) => {
      if (!current) return;
      setState({ status: isAxiosError(failure) && failure.response?.status === 404 ? "unavailable" : "error" });
    });
    return () => {
      current = false;
    };
  }, [listId, ownerId, attempt]);

  useEffect(() => {
    const pending = retryFocus.current;
    if (pending?.attempt !== attempt || state.status === "loading" || state.status === "retrying") return;
    if (state.status !== "ready") {
      retryFocus.current = null;
      return;
    }
    const frame = requestAnimationFrame(() => {
      if (retryFocus.current !== pending) return;
      retryFocus.current = null;
      if (document.activeElement === document.body || document.activeElement === pending.origin) heading.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [attempt, state.status]);

  const retry = () => {
    const nextAttempt = attempt + 1;
    if (state.status !== "error" || retryFocus.current?.attempt === nextAttempt) return;
    retryFocus.current = { attempt: nextAttempt, origin: document.activeElement };
    setState({ status: "retrying" });
    setAttempt(nextAttempt);
  };

  const visibleList = state.status === "ready" && state.list.id === listId && state.list.ownerId === ownerId
    ? state.list
    : null;
  if (state.status === "unavailable" || (state.status === "ready" && !visibleList)) return null;
  const retrying = state.status === "retrying";
  const name = editorialText(visibleList?.name, t("lists"));
  const href = path(`/lists/public/${listId}`);
  return (
    <section
      className={styles.root}
      aria-labelledby={headingId}
      aria-busy={state.status === "loading" || retrying}
    >
      <h2 id={headingId} ref={heading} tabIndex={-1}>{t("pinnedList")}</h2>
      {state.status === "loading" && <p role="status">{t("loading")}</p>}
      {(state.status === "error" || retrying) && (
        <RetryNotice
          className={styles.error}
          message={t("loadPublicListError")}
          retryLabel={t("retry")}
          busy={retrying}
          keepFocusWhileBusy
          onRetry={retry}
        />
      )}
      {visibleList && (
        <>
          <article className={styles.card}>
            <Link className={styles.posters} to={href} aria-label={name}>
              <ListPosterStack
                movies={visibleList.movies}
                label={name}
                fallbackTitle={t("untitledFilm")}
                layout="catalog"
                size="large"
              />
            </Link>
            <div className={styles.copy}>
              <h3>
                <Link to={href}>{name}</Link>
              </h3>
              <p className={styles.count}>
                {formatMovieCount(visibleList.movies.length, lang)}
              </p>
              {visibleList.description && (
                <p className={styles.description}>{visibleList.description}</p>
              )}
            </div>
          </article>
          <CommentThread key={listId} listId={listId} />
        </>
      )}
    </section>
  );
}
