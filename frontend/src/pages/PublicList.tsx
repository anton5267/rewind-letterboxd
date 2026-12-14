import { isAxiosError } from "axios";
import CommentThread from "../components/comments/CommentThread";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { getPublicList, getPublicListLikeStatus, likePublicList, unlikePublicList, type MoviePreview, type PublicListDetails, type PublicListLikeStatus } from "../api/lists.api";
import ResilientImage from "../components/ResilientImage";
import RetryButton from "../components/RetryButton";
import ContentReportAction from "../components/ContentReportAction";
import { useAuth } from "../context/AuthContext";
import { editorialText, formatMovieYear, formatRelativeTime, useLocale } from "../i18n";
import { useDialogFocusTrap } from "../hooks/useDialogFocusTrap";
import { readFilmResultOrigin, useFilmResultReturn } from "../hooks/useFilmResultReturn";
import { toTagSlug } from "../utils/tagSlug";
import { getUserInitial, getUserName } from "../utils/userIdentity";
import styles from "./PublicList.module.css";

function MoviePoster({ movie, fallbackTitle }: { movie: MoviePreview; fallbackTitle: string }) {
  const movieTitle = editorialText(movie.title, fallbackTitle);
  return <ResilientImage className={styles.moviePoster} src={movie.photoUrl} alt="" fallback={<div className={styles.moviePosterFallback}>{movieTitle}</div>} />;
}

export default function PublicList() {
  const { id } = useParams();
  const { path, t, lang } = useLocale();
  const { state, search, hash } = useLocation();
  const globalSearch = typeof state?.globalSearch === "string" ? new URLSearchParams(state.globalSearch).toString() : "";
  const fromDiscovery = typeof state?.publicListsSearch === "string";
  const backTarget = globalSearch ? { pathname: path("/search"), search: globalSearch } : {
    pathname: path("/lists/discover"),
    search: fromDiscovery ? new URLSearchParams(state.publicListsSearch).toString() : "",
    hash: typeof state?.publicListsHash === "string" ? state.publicListsHash : "",
  };
  const returnOrigin = readFilmResultOrigin(state?.filmResultOrigin);
  const backState = globalSearch
    ? (returnOrigin?.anchor === `global-search-list-${id}` ? { restoreFilmResult: returnOrigin } : undefined)
    : fromDiscovery
    ? {
      globalSearch: typeof state.publicListsSearchOrigin === "string" ? state.publicListsSearchOrigin : undefined,
      globalSearchTagOrigin: readFilmResultOrigin(state.publicListsSearchTagOrigin),
      restoreFilmResult: returnOrigin,
    }
    : undefined;
  const hasBackContext = Boolean(globalSearch) || fromDiscovery;
  const backLabel = t(globalSearch ? "search" : "discoverLists");
  const { isAuth, user } = useAuth();
  const listId = Number(id);
  const publicListSource = { id: listId, search, hash, state };
  const validListId = Number.isSafeInteger(listId) && listId > 0;
  const likeScope = isAuth && user && validListId ? `${listId}:${user.id}` : null;
  const currentLikeScope = useRef(likeScope);
  currentLikeScope.current = likeScope;
  const [list, setList] = useState<PublicListDetails | null>(null);
  const [likeResult, setLikeResult] = useState<{ scope: string; status: PublicListLikeStatus } | null>(null);
  const likeStatus = likeResult?.scope === likeScope ? likeResult.status : null;
  const [likeStatusLoading, setLikeStatusLoading] = useState(false);
  const [likeStatusLoadError, setLikeStatusLoadError] = useState(false);
  const [likeStatusAttempt, setLikeStatusAttempt] = useState(0);
  const [likeBusy, setLikeBusy] = useState(false);
  const [likeError, setLikeError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<"invalidListId" | "publicListUnavailable" | "loadPublicListError" | null>(null);
  const filmAnchorPrefix = `public-list-film-${listId}-`;
  const { rememberResult } = useFilmResultReturn(!loading && !error && list?.id === listId, filmAnchorPrefix);
  const [attempt, setAttempt] = useState(0);
  const [infoOpen, setInfoOpen] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const heroActionsRef = useRef<HTMLDivElement>(null);
  const likeActionRef = useRef<HTMLButtonElement>(null);
  const informationLikeRef = useRef<HTMLButtonElement>(null);
  const likeRetryFocus = useRef<{ kind: "status" | "mutation"; dialog: boolean; origin: HTMLElement | null; started: boolean } | null>(null);
  const retryFocus = useRef<{ listId: number; lang: string; origin: Element | null } | null>(null);
  const restoreHeadingFocus = useRef(false);
  const closeInformation = useCallback(() => {
    likeRetryFocus.current = null;
    restoreHeadingFocus.current = window.matchMedia("(min-width: 768px)").matches;
    setInfoOpen(false);
  }, []);
  const doneRef = useRef<HTMLButtonElement>(null);
  const informationRef = useDialogFocusTrap<HTMLElement>(infoOpen && !!list && !loading && !error, closeInformation, { initialFocusRef: doneRef });
  useEffect(() => {
    const pending = likeRetryFocus.current;
    if (!pending) return;
    const busy = pending.kind === "status" ? likeStatusLoading : likeBusy;
    if (busy) {
      pending.started = true;
      return;
    }
    if (!pending.started) return;
    const frame = window.requestAnimationFrame(() => {
      if (likeRetryFocus.current !== pending) return;
      likeRetryFocus.current = null;
      if (pending.dialog !== infoOpen) return;
      const active = document.activeElement;
      if (active !== document.body && active !== pending.origin) return;
      const scope = pending.dialog ? informationRef.current : heroActionsRef.current;
      const failed = pending.kind === "status" ? likeStatusLoadError : likeError;
      const retry = scope?.querySelector<HTMLButtonElement>(pending.kind === "status"
        ? "[data-list-like-status-error] [data-retry-button]"
        : "[data-list-like-mutation-error] [data-retry-button]");
      (failed ? retry : pending.dialog ? informationLikeRef.current : likeActionRef.current)?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [infoOpen, likeBusy, likeError, likeStatusLoadError, likeStatusLoading]);
  useEffect(() => {
    if (!infoOpen && restoreHeadingFocus.current) {
      restoreHeadingFocus.current = false;
      headingRef.current?.focus();
    }
  }, [infoOpen]);
  const mutationRequest = useRef(0);

  useEffect(() => { setInfoOpen(false); }, [listId, lang]);

  useEffect(() => {
    const pending = retryFocus.current;
    if (loading || !pending) return;
    const frame = window.requestAnimationFrame(() => {
      if (retryFocus.current !== pending) return;
      retryFocus.current = null;
      if (pending.listId !== listId || pending.lang !== lang) return;
      if (document.activeElement === document.body || document.activeElement === pending.origin) {
        if (error) {
          errorRef.current?.querySelector<HTMLElement>("[data-retry-button]")?.focus();
        } else {
          headingRef.current?.focus();
        }
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [loading, list, error, listId, lang]);

  useLayoutEffect(() => {
    mutationRequest.current += 1;
    setLikeBusy(false);
    setLikeError(false);
    setLikeResult(null);
    likeRetryFocus.current = null;
  }, [likeScope]);

  useEffect(() => {
    let current = true;
    setList(null);
    setLoading(true);
    setError(null);
    if (!validListId) {
      setError("invalidListId");
      setLoading(false);
      return;
    }
    getPublicList(listId)
      .then(({ data }) => { if (current) setList(data); })
      .catch(cause => {
        if (current) setError(isAxiosError(cause) && cause.response?.status === 404
          ? "publicListUnavailable" : "loadPublicListError");
      })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [listId, validListId, lang, attempt]);

  useEffect(() => {
    if (!likeScope) {
      setLikeStatusLoading(false);
      setLikeStatusLoadError(false);
      return;
    }
    let current = true;
    const isCurrentLoad = () => current && currentLikeScope.current === likeScope;
    setLikeStatusLoading(true);
    setLikeResult(null);
    setLikeStatusLoadError(false);
    setLikeError(false);
    getPublicListLikeStatus(listId)
      .then(({ data }) => { if (isCurrentLoad()) setLikeResult({ scope: likeScope, status: data }); })
      .catch(() => {
        if (!isCurrentLoad()) return;
        setLikeStatusLoadError(true);
      })
      .finally(() => { if (isCurrentLoad()) setLikeStatusLoading(false); });
    return () => { current = false; };
  }, [likeScope, listId, likeStatusAttempt]);

  const toggleLike = async () => {
    if (!likeScope || list?.id !== listId || !likeStatus || likeBusy) return;
    const requestId = ++mutationRequest.current;
    const isCurrentMutation = () => requestId === mutationRequest.current && currentLikeScope.current === likeScope;
    const likedAtStart = likeStatus.liked;
    setLikeBusy(true);
    setLikeError(false);
    try {
      if (likedAtStart) await unlikePublicList(listId);
      else await likePublicList(listId);
      if (!isCurrentMutation()) return;
      const liked = !likedAtStart;
      const likes = Math.max(0, likeStatus.likes + (liked ? 1 : -1));
      setLikeResult({ scope: likeScope, status: { liked, likes } });
      setList(current => current?.id === listId ? { ...current, likeCount: likes } : current);
    } catch {
      if (isCurrentMutation()) setLikeError(true);
    } finally {
      if (isCurrentMutation()) setLikeBusy(false);
    }
  };

  const retryLikeStatus = (dialog: boolean) => {
    likeRetryFocus.current = { kind: "status", dialog, origin: document.activeElement instanceof HTMLElement ? document.activeElement : null, started: false };
    setLikeStatusAttempt(value => value + 1);
  };

  const startLikeMutation = (dialog: boolean, origin: HTMLElement) => {
    likeRetryFocus.current = { kind: "mutation", dialog, origin, started: false };
    void toggleLike();
  };

  const retryLikeMutation = (dialog: boolean) => {
    likeRetryFocus.current = { kind: "mutation", dialog, origin: document.activeElement instanceof HTMLElement ? document.activeElement : null, started: false };
    void toggleLike();
  };

  if (error) return <main className={styles.statePage} aria-labelledby="public-list-state-title" aria-busy={false}>
    <h1 id="public-list-state-title" className="srOnly">{t("lists")}</h1>
    <div ref={errorRef} tabIndex={-1} className={`${styles.stateError} ${lang === "en" ? styles.stateErrorEn : ""}`} role="alert">
      <p>{t(error)}</p>
      {validListId && <RetryButton label={t("retry")} onClick={() => {
        errorRef.current?.querySelector<HTMLButtonElement>("[data-retry-button]")?.focus({ preventScroll: true });
        retryFocus.current = { listId, lang, origin: document.activeElement };
        setAttempt(value => value + 1);
      }} />}
    </div>
    {hasBackContext && <Link className={styles.stateBack} to={backTarget} state={backState}>{backLabel}</Link>}
  </main>;
  if (loading || !list) return <main className={styles.page} aria-labelledby="public-list-state-title" aria-busy={true}>
    <h1 id="public-list-state-title" className="srOnly">{t("lists")}</h1><p className="srOnly" role="status">{t("loading")}</p>
    <div aria-hidden="true"><div className={styles.hero}><div className={styles.heroInner}><div className={styles.skeletonTitle} data-public-list-skeleton-title /><div className={styles.skeletonLine} data-public-list-skeleton-metadata /></div></div>
      <div className={styles.content}><div className={styles.movieGrid}>{[0, 1, 2, 3, 4, 5].map(item => <div className={styles.skeletonPoster} data-public-list-skeleton-poster={item + 1} key={item} />)}</div></div>
    </div>
  </main>;

  const heroImage = list.movies.find(movie => movie.backdropUrl)?.backdropUrl ?? list.movies.find(movie => movie.photoUrl)?.photoUrl ?? null;
  const canReport = isAuth && user?.id !== list.ownerId;
  const listName = editorialText(list.name, t("lists"));
  const ownerName = getUserName({ username: list.ownerUsername }, t("someone"));
  const likeCount = likeStatus?.likes ?? list.likeCount ?? 0;
  const likeControls = <>
    {isAuth && likeStatusLoading && <span className={styles.inlineStatus} role="status">{t("loading")}</span>}
    {isAuth && likeStatusLoadError && <span className={styles.inlineError} data-list-like-status-error role="alert">{t("listLikeError")} <RetryButton label={t("retry")} onClick={() => retryLikeStatus(false)} /></span>}
    {isAuth && likeStatus && <button ref={likeActionRef} data-list-like-action type="button" disabled={likeBusy} aria-busy={likeBusy} aria-pressed={likeStatus.liked} onClick={event => startLikeMutation(false, event.currentTarget)}>{likeBusy ? t("loading") : likeStatus.liked ? t("unlikeList") : t("likeList")}</button>}
    {likeError && <span className={styles.inlineError} data-list-like-mutation-error role="alert">{t("listLikeError")} <RetryButton label={t("retry")} disabled={likeBusy || likeStatusLoading} busy={likeBusy} onClick={() => retryLikeMutation(false)} /></span>}
  </>;

  return <main className={styles.page} data-list-ranked={list.isRanked === false ? "false" : "true"} data-list-empty={list.movies.length === 0 ? "true" : "false"} aria-labelledby="public-list-heading" aria-busy={likeStatusLoading || likeBusy}>
    <div aria-hidden={infoOpen || undefined}>
    <section className={styles.hero} aria-labelledby="public-list-heading">
      {list.movies.length === 0
        ? <img className={styles.heroBackdrop} src="/images/public-list-empty-backdrop.png" alt="" aria-hidden="true" />
        : <ResilientImage className={styles.heroBackdrop} src={heroImage} alt="" aria-hidden="true" loading="eager" fallback={null} />}
      <div className={`${styles.mobileToolbar} ${hasBackContext ? styles.returnToolbar : ""}`}>
        <Link className={styles.mobileBack} to={backTarget} state={backState} aria-label={backLabel}><img src="/images/help-icon-back.png" width={25} height={25} alt="" aria-hidden="true" /></Link>
        <span>{t("publicLists")}</span>
        <button type="button" className={styles.mobileMore} aria-label={t("listInformation")} aria-haspopup="dialog" aria-expanded={infoOpen} aria-controls="public-list-information" onClick={event => { event.currentTarget.focus(); setInfoOpen(true); }}><img src="/images/movie-more.png" width={25} height={25} alt="" aria-hidden="true" /></button>
      </div>
      <div className={styles.heroInner}>
        <p className={styles.eyebrow}>{t("listEyebrow")}</p>
        <h1 ref={headingRef} tabIndex={-1} id="public-list-heading">{listName}</h1>
        <p className={styles.ownerLine}>
          <ResilientImage className={styles.ownerAvatar} src={list.ownerAvatarUrl} alt="" width={30} height={30}
            fallback={<span className={styles.ownerAvatar} aria-hidden="true">{getUserInitial({ username: list.ownerUsername })}</span>} />
          <span>{t("listBy")} <Link to={path(`/users/${list.ownerId}`)}>{ownerName}</Link></span>
          <time className={styles.publishedAt} data-list-published-at dateTime={list.publishedAt}>{t("publishedAt")} {formatRelativeTime(list.publishedAt, lang)}</time>
        </p>
        {list.description && <p className={styles.description}>{list.description}</p>}
        {list.tags.length > 0 && <div className={styles.tags} role="group" aria-label={t("tags")}>
          <span className={styles.tagsHeading}>{t("listTagged")}</span>
          {list.tags.map(tag => <Link key={tag} to={path(`/lists/discover?feed=recent&tag=${encodeURIComponent(toTagSlug(tag))}`)}>{tag}</Link>)}
        </div>}
        <div ref={heroActionsRef} data-public-list-actions className={styles.heroActions}>
          {!isAuth && <img className={styles.listLikeIcon} src="/images/movie-action-favorite.png" width={28} height={28} alt="" aria-hidden="true" />}
          {isAuth ? <span className={styles.likeCount}>{likeCount} {t("likes").toLocaleLowerCase(lang)}</span> : <span className={styles.listLikeCount}>{likeCount}</span>}
          {likeControls}
          {canReport && <div className={styles.heroReport}><ContentReportAction key={`${user?.id}:${list.id}`} type="list" id={list.id} /></div>}
        </div>
      </div>
    </section>

    <section className={styles.content} aria-labelledby="public-list-films-heading">
      <div className={styles.sectionHeading}>
        <h2 id="public-list-films-heading">{t("films")}</h2>
        <span>{list.movies.length}</span>
      </div>
      {list.movies.length === 0 ? <p className={styles.empty}>{t("emptyPublicList")}</p> : <div className={styles.movieGrid}>
        {list.movies.map((movie, index) => {
          const movieTitle = editorialText(movie.title, t("untitledFilm"));
          const anchor = `${filmAnchorPrefix}${movie.id}`;
          const returnOrigin = { anchor };
          const filmLinkState = { publicListSource: { ...publicListSource, state: { ...state, restoreFilmResult: returnOrigin } } };
          return <article className={styles.movieCard} key={movie.id}>
          <Link
            id={anchor}
            className={styles.movieMedia}
            to={path(`/films/${movie.id}`)}
            state={filmLinkState}
            onClick={rememberResult(returnOrigin)}
            aria-label={`${movieTitle} ${t("poster")}`}
            aria-describedby={list.isRanked !== false ? `list-${list.id}-rank-${movie.id}` : undefined}
          >
            {list.isRanked !== false && <span className={styles.movieRank} data-list-rank="true" id={`list-${list.id}-rank-${movie.id}`}>{index + 1}</span>}
            <MoviePoster movie={movie} fallbackTitle={movieTitle} />
          </Link>
          <h3><Link to={path(`/films/${movie.id}`)} state={filmLinkState}>{movieTitle}</Link></h3>
          <p>{formatMovieYear(movie.releaseDate, t("unknownYear"))}{movie.rating !== null && <> · ★ {movie.rating}</>}</p>
        </article>;
        })}
      </div>}
    </section>
    <div className={styles.comments}><CommentThread listId={list.id} presentation="public-list" /></div>
    </div>
    {infoOpen && <div className={styles.informationBackdrop} onMouseDown={event => { if (event.target === event.currentTarget) { event.preventDefault(); closeInformation(); } }}>
      <section id="public-list-information" ref={informationRef} className={styles.informationDialog} role="dialog" aria-modal="true" aria-labelledby="public-list-information-title">
        <div className={styles.informationHeading}>
          <h2 id="public-list-information-title">{listName}</h2>
          <p>{t("listBy")} <Link to={path(`/users/${list.ownerId}`)}>{ownerName}</Link></p>
        </div>
        <div className={styles.informationCard}>
          <div className={styles.informationLikes}>
            {isAuth ? <button
              ref={informationLikeRef}
              data-list-like-action
              type="button"
              className={styles.informationHeart}
              aria-label={likeStatus?.liked ? t("unlikeList") : t("likeList")}
              aria-pressed={likeStatus?.liked ?? false}
              aria-busy={likeBusy || likeStatusLoading}
              disabled={likeBusy || likeStatusLoading || !likeStatus}
              onClick={event => startLikeMutation(true, event.currentTarget)}
            ><img src="/images/movie-action-favorite.png" width={51} height={51} alt="" aria-hidden="true" /></button> : <span className={styles.informationHeart} aria-hidden="true"><img src="/images/movie-action-favorite.png" width={51} height={51} alt="" /></span>}
            <span>{likeCount}<span className="srOnly"> {t("likes").toLocaleLowerCase(lang)}</span></span>
            {isAuth && likeStatusLoading && <span className={styles.inlineStatus} role="status">{t("loading")}</span>}
            {isAuth && likeStatusLoadError && <span className={styles.inlineError} data-list-like-status-error role="alert">{t("listLikeError")} <RetryButton label={t("retry")} onClick={() => retryLikeStatus(true)} /></span>}
            {likeError && <span className={styles.inlineError} data-list-like-mutation-error role="alert">{t("listLikeError")} <RetryButton label={t("retry")} disabled={likeBusy || likeStatusLoading} busy={likeBusy} onClick={() => retryLikeMutation(true)} /></span>}
          </div>
          <div className={styles.informationTags}>
            <p>{t("listTagged")}</p>
            {list.tags.length > 0 ? <div className={styles.informationTagLinks}>
              {list.tags.map(tag => <Link key={tag} to={path(`/lists/discover?feed=recent&tag=${encodeURIComponent(toTagSlug(tag))}`)}>{tag}</Link>)}
            </div> : <p className={styles.noTags}>{t("noTags")}</p>}
          </div>
        </div>
        {canReport && <div className={styles.informationReport}><ContentReportAction key={`${user?.id}:${list.id}`} type="list" id={list.id} /></div>}
        <button ref={doneRef} type="button" className={styles.informationDone} onClick={closeInformation}>{t("done")}</button>
      </section>
    </div>}
  </main>;
}
