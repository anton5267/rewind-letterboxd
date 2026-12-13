import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { MovieDetails } from "../api/movies.api";
import type { UserList } from "../api/lists.api";
import { getWatchedDate, setWatchedDate } from "../api/ratings.api";
import RetryButton from "./RetryButton";
import { editorialText, formatMovieYear, useLocale } from "../i18n";
import { useDialogFocusTrap } from "../hooks/useDialogFocusTrap";
import styles from "./MovieActionSheet.module.css";

type MovieFlag = "watched" | "watchlist" | "favorite";

function RatingStar() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
      <path d="M12 2 15 9H22L16.5 13.7 18.5 21 12 16.8 5.5 21 7.5 13.7 2 9H9Z" />
    </svg>
  );
}

interface MovieActionSheetProps {
  open: boolean;
  movie: MovieDetails;
  rating: number;
  ratingLoading: boolean;
  ratingLoadError: boolean;
  mutationBusy: string | null;
  error: string;
  message: string;
  lists: UserList[];
  listsLoading: boolean;
  listsLoadError: boolean;
  selectedList: string;
  listFeedback: "added" | "failed" | null;
  onToggle: (kind: MovieFlag, enabled: boolean) => void;
  onSaveRating: (value: number) => void;
  onRetryRating: () => void;
  onRetryReview?: () => void;
  onDeleteRating?: () => void;
  onSelectedListChange: (value: string) => void;
  onAddToList: () => void;
  onRetryLists: () => void;
  onReview: () => void;
  onShare: () => void;
  onWatchedDateSaved: () => void;
  onClose: () => void;
}

export default function MovieActionSheet({
  open,
  movie,
  rating,
  ratingLoading,
  ratingLoadError,
  mutationBusy,
  error,
  message,
  lists,
  listsLoading,
  listsLoadError,
  selectedList,
  listFeedback,
  onToggle,
  onSaveRating,
  onRetryRating,
  onRetryReview,
  onDeleteRating,
  onSelectedListChange,
  onAddToList,
  onRetryLists,
  onReview,
  onShare,
  onWatchedDateSaved,
  onClose,
}: MovieActionSheetProps) {
  const { lang, t } = useLocale();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const listFeedbackRef = useRef<HTMLParagraphElement>(null);
  const dateEditorHeadingRef = useRef<HTMLHeadingElement>(null);
  const sheetRef = useDialogFocusTrap<HTMLElement>(open, onClose, { initialFocusRef: closeButtonRef });
  const [listPickerOpen, setListPickerOpen] = useState(false);
  const [watchedOn, setWatchedOn] = useState<string | null>(null);
  const [watchedOnDraft, setWatchedOnDraft] = useState("");
  const [watchedDateLoading, setWatchedDateLoading] = useState(false);
  const [watchedDateLoadError, setWatchedDateLoadError] = useState(false);
  const [watchedDateSaveError, setWatchedDateSaveError] = useState(false);
  const [watchedDateSaving, setWatchedDateSaving] = useState(false);
  const [dateEditorOpen, setDateEditorOpen] = useState(false);
  const [watchedDateAttempt, setWatchedDateAttempt] = useState(0);
  const sheetSession = useRef(0);

  useLayoutEffect(() => {
    return () => { sheetSession.current++; };
  }, [open]);

  useLayoutEffect(() => {
    const message = listFeedbackRef.current;
    if (!message || !listFeedback || !listPickerOpen || mutationBusy !== null) return;
    if (message.parentElement?.contains(document.activeElement)) {
      message.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
  }, [listFeedback, listPickerOpen, mutationBusy]);

  useLayoutEffect(() => {
    if (open && dateEditorOpen) dateEditorHeadingRef.current?.focus({ preventScroll: true });
  }, [open, dateEditorOpen]);

  useEffect(() => {
    if (!open) {
      setListPickerOpen(false);
      setDateEditorOpen(false);
      setWatchedDateSaveError(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open || !movie.myFlags?.watched) {
      setWatchedOn(null);
      setWatchedOnDraft("");
      setWatchedDateLoadError(false);
      setWatchedDateLoading(false);
      return;
    }
    let current = true;
    setWatchedDateLoading(true); setWatchedDateLoadError(false);
    getWatchedDate(movie.id).then(({ data }) => {
      if (!current) return;
      setWatchedOn(data.watchedOn); setWatchedOnDraft(data.watchedOn ?? "");
    }).catch(() => { if (current) setWatchedDateLoadError(true); })
      .finally(() => { if (current) setWatchedDateLoading(false); });
    return () => { current = false; };
  }, [open, movie.id, movie.myFlags?.watched, watchedDateAttempt]);

  if (!open) return null;

  const busy = mutationBusy !== null;
  const movieTitle = editorialText(movie.title, t("untitledFilm"));
  const localToday = new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
  const displayWatchedDate = (value: string | null) => {
    if (!value) return t("watchedDatePlaceholder");
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat(lang === "uk" ? "uk-UA" : "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(date);
  };
  const saveWatchedDate = async () => {
    if (!watchedOnDraft || watchedDateLoading || watchedDateSaving || busy) return;
    const session = sheetSession.current;
    setWatchedDateSaving(true);
    try {
      await setWatchedDate(movie.id, watchedOnDraft);
      if (session !== sheetSession.current) {
        // A reopened sheet may have read the date before the save finished.
        setWatchedDateAttempt(attempt => attempt + 1);
        return;
      }
      setWatchedOn(watchedOnDraft); onWatchedDateSaved(); onClose();
    } catch {
      if (session === sheetSession.current) setWatchedDateSaveError(true);
    }
    finally { setWatchedDateSaving(false); }
  };
  const flagActions: { kind: MovieFlag; label: string; icon: string; enabled: boolean }[] = [
    { kind: "watched", label: t("watched"), icon: "/images/movie-action-eye.png", enabled: movie.myFlags?.watched ?? false },
    { kind: "favorite", label: t("favorite"), icon: "/images/movie-action-favorite.png", enabled: movie.myFlags?.favorites ?? false },
    { kind: "watchlist", label: t("watchlist"), icon: "/images/movie-action-watchlist.png", enabled: movie.myFlags?.watchlist ?? false },
  ];
  const feedback = (error || message) && <div className={styles.feedback}>
    {error && <p className={styles.inlineError} role="alert">{error}</p>}
    {message && <p className={styles.inlineStatus} role="status">{message}</p>}
  </div>;
  const ratingBlocked = busy || ratingLoading || Boolean(onRetryReview);
  const ratingFeedback = <>
    {ratingLoading && <span className={styles.inlineStatus} role="status">{t("loading")}</span>}
    {ratingLoadError && <span className={styles.inlineError} role="alert" data-rating-error="true">{t("loadRatingsError")} <RetryButton label={t("retry")} onClick={onRetryRating} /></span>}
    {onRetryReview && <span className={styles.inlineError} role="alert" data-rating-review-error="true">{t("loadMyReviewError")} <RetryButton label={t("retry")} onClick={onRetryReview} /></span>}
  </>;

  return <div className={styles.backdrop} role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section id="movie-action-sheet" ref={sheetRef} className={`${styles.sheet} ${dateEditorOpen ? styles.dateEditor : ""}`} role="dialog" aria-modal="true" aria-labelledby="movie-action-title">
      {dateEditorOpen ? <>
      <div className={styles.dateEditorHeading}>
        <h2 id="movie-action-title" ref={dateEditorHeadingRef} tabIndex={-1}>{movieTitle}</h2>
        <p>{formatMovieYear(movie.releaseDate, t("unknownYear"))}</p>
      </div>
      <div className={styles.dateEditorContent}>
        <label className={styles.dateRow}><span>{t("watchedDateLabel")}</span><span className={styles.dateRowValue}>{displayWatchedDate(watchedOnDraft || null)}</span><input type="date" aria-label={t("watchedDateLabel")} value={watchedOnDraft} max={localToday} disabled={watchedDateLoading || watchedDateSaving} onChange={event => setWatchedOnDraft(event.target.value)} /></label>
        {feedback}
        <div className={styles.dateRatingRow}>
          <div className={styles.dateRating}><span>{t("rated")}</span><div role="group" aria-label={t("myRating")} data-movie-rating-focus="true" tabIndex={-1}>{[1,2,3,4,5].map(value => <button className={value <= rating ? styles.dateRatingActive : ""} key={value} type="button" aria-label={`${t("rateAs")} ${value}`} aria-pressed={rating === value} disabled={ratingBlocked} onClick={() => onSaveRating(value)}><RatingStar /></button>)}</div></div>
          <div className={styles.dateLike}><span>{t("like")}</span><button type="button" aria-label={`${movie.myFlags?.favorites ? t("unlike") : t("like")} ${movieTitle}`} aria-pressed={movie.myFlags?.favorites ?? false} disabled={busy} onClick={() => onToggle("favorite", movie.myFlags?.favorites ?? false)}>{movie.myFlags?.favorites ? "♥" : "♡"}</button></div>
        </div>
        {ratingFeedback}
        <p className={styles.dateSynopsis}>{movie.shortPlot ?? ""}</p>
        {watchedDateLoading && <p className={styles.inlineStatus} role="status">{t("loading")}</p>}
        {watchedDateSaveError ? <p className={styles.inlineError} role="alert">{t("watchedDateSaveError")} <RetryButton label={t("retry")} busy={watchedDateSaving} disabled={!watchedOnDraft || watchedDateLoading || watchedDateSaving || busy} onClick={() => void saveWatchedDate()} /></p>
          : watchedDateLoadError && <p className={styles.inlineError} role="alert">{t("watchedDateLoadError")} <RetryButton label={t("watchedDateRetry")} disabled={watchedDateSaving} onClick={() => setWatchedDateAttempt(value => value + 1)} /></p>}
      </div>
      <div className={styles.dateEditorActions}><button type="button" onClick={onClose}>{t("cancel")}</button><button type="button" disabled={!watchedOnDraft || watchedDateLoading || watchedDateSaving || busy} aria-busy={watchedDateSaving} onClick={() => void saveWatchedDate()}>{watchedDateSaving ? t("saving") : t("saveSetting")}</button></div>
      </> : <>
      <div className={styles.heading}>
        <div>
          <h2 id="movie-action-title">{movieTitle}</h2>
          <p>{formatMovieYear(movie.releaseDate, t("unknownYear"))}</p>
        </div>
      </div>

      <div className={styles.actionPanel}>
        {movie.myFlags?.watched && <>
        <button className={styles.watchedDateRow} type="button" aria-label={`${t("watchedDateEdit")}: ${displayWatchedDate(watchedOn)}`} onClick={() => { setWatchedOnDraft(watchedOn ?? ""); setDateEditorOpen(true); }}>
          <span>{t("watchedDateLabel")}</span><span>{watchedDateLoading ? t("loading") : displayWatchedDate(watchedOn)}</span>
        </button>
        {watchedDateLoadError && <p className={styles.inlineError} role="alert">{t("watchedDateLoadError")} <RetryButton label={t("watchedDateRetry")} onClick={() => setWatchedDateAttempt(value => value + 1)} /></p>}
        </>}
        <div className={styles.flagGrid}>
          {flagActions.map(action => <button
            className={`${styles.flagButton} ${action.enabled ? styles.active : ""}`}
            key={action.kind}
            type="button"
            disabled={busy}
            aria-pressed={action.enabled}
            aria-busy={mutationBusy === action.kind}
            onClick={() => onToggle(action.kind, action.enabled)}
          >
            <img className={styles.symbol} src={action.icon} width={51} height={51} alt="" aria-hidden="true" />
            <span>{mutationBusy === action.kind ? t("loading") : action.kind === "favorite" ? t("like") : action.label}</span>
          </button>)}
        </div>

        {feedback}
        <div className={styles.ratingBlock}>
          <span className={styles.blockLabel}>{t("rate")}</span>
          <div className={styles.stars} role="group" aria-label={t("myRating")} data-movie-rating-focus="true" tabIndex={-1}>
            {[1, 2, 3, 4, 5].map(value => <button
              className={`${styles.star} ${rating === value ? styles.starActive : ""}`}
              key={value}
              type="button"
              disabled={ratingBlocked}
              aria-pressed={rating === value}
              aria-label={`${t("rateAs")} ${value}`}
              onClick={() => onSaveRating(value)}
            ><RatingStar /></button>)}
          </div>
          {ratingFeedback}
          {onDeleteRating && rating > 0 && !ratingLoading && !busy && <button className={styles.removeRating} type="button" onClick={onDeleteRating}>{t("deleteRating")}</button>}
        </div>

        <div className={styles.sheetRow}>
          <label className={styles.desktopListLabel} htmlFor="mobile-movie-list">{t("addToLists")}</label>
          <button
            className={styles.mobileListToggle}
            type="button"
            data-movie-list-focus="true"
            aria-expanded={listPickerOpen}
            aria-controls="mobile-movie-list-picker"
            disabled={busy}
            onClick={() => setListPickerOpen(value => !value)}
          >{t("addToLists")}</button>
          <div id="mobile-movie-list-picker" className={`${styles.listPicker} ${listPickerOpen ? styles.listPickerOpen : ""}`}>
            {listsLoading && <span className={styles.inlineStatus} role="status">{t("loading")}</span>}
            {listsLoadError && <span className={styles.inlineError} role="alert">{t("loadListsError")} <RetryButton label={t("retry")} onClick={onRetryLists} /></span>}
            {!listsLoading && !listsLoadError && lists.length === 0 && <span className={styles.inlineStatus}>{t("noLists")}</span>}
            {!listsLoading && !listsLoadError && lists.length > 0 && <div className={styles.listControl}>
              <select id="mobile-movie-list" aria-label={t("chooseList")} value={selectedList} onChange={event => onSelectedListChange(event.target.value)} disabled={busy}>
                <option value="">{t("chooseList")}</option>
                {lists.map(list => <option key={list.id} value={list.id}>{editorialText(list.name, t("lists"))}</option>)}
              </select>
              <button type="button" disabled={!selectedList} aria-disabled={busy} aria-busy={mutationBusy === "list"} onClick={event => {
                event.currentTarget.focus({ preventScroll: true });
                onAddToList();
              }}>{mutationBusy === "list" ? t("saving") : t("add")}</button>
            </div>}
            {listFeedback === "added" && <p ref={listFeedbackRef} className={styles.inlineStatus} role="status">{t("filmAdded")}</p>}
            {listFeedback === "failed" && <p ref={listFeedbackRef} className={styles.inlineError} role="alert">{t("addFilmError")}</p>}
          </div>
        </div>

        <div className={styles.secondaryActions}>
          <button type="button" onClick={onReview}>{t("review")}</button>
          <button type="button" onClick={onShare}>{t("share")}</button>
        </div>
      </div>

      <button className={styles.doneButton} ref={closeButtonRef} type="button" onClick={onClose}>{t("done")}</button>
      </>}
    </section>
  </div>;
}
