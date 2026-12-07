import { isAxiosError } from "axios";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation, useParams } from "react-router-dom";
import { getReviewDetails, getReviewLikeStatus, likeReview, type ReviewDetails as ReviewDetailsModel, unlikeReview } from "../api/reviews.api";
import RatingSheet from "../components/RatingSheet";
import ResilientImage from "../components/ResilientImage";
import RetryButton from "../components/RetryButton";
import Comments from "../components/comments/CommentThread";
import { useAuth } from "../context/AuthContext";
import { readFilmResultOrigin } from "../hooks/useFilmResultReturn";
import { editorialText, formatMovieDuration, formatMovieYear, formatRelativeTime, useLocale } from "../i18n";
import { safeHttpUrl } from "../utils/externalUrl";
import { getUserName } from "../utils/userIdentity";
import styles from "./ReviewDetails.module.css";

function Initial({ value }: { value: string }) {
  return <span aria-hidden="true">{value.trim().slice(0, 1).toUpperCase() || "R"}</span>;
}

type ReviewReaction = { reviewId: number; viewerId: number; liked: boolean; likes: number };

export default function ReviewDetails() {
  const { id } = useParams();
  const reviewId = Number(id);
  const { isAuth, ready, user } = useAuth();
  const viewerId = isAuth ? user?.id ?? null : null;
  const { lang, path, t } = useLocale();
  const { pathname, search, hash, state } = useLocation();
  const reviewParams = new URLSearchParams(search);
  const origin = reviewParams.get("from");
  const backTarget = origin === "reviews" ? { route: "/reviews", label: "backToReviews" } as const
    : origin === "notifications" ? { route: "/notifications", label: "backToNotifications" } as const
    : origin === "search" ? { route: "/search", label: "search" } as const
    : null;
  reviewParams.delete("from");
  const validReviewId = Number.isSafeInteger(reviewId) && reviewId > 0;
  const [review, setReview] = useState<ReviewDetailsModel | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [retry, setRetry] = useState(0);
  // The viewer's reaction can finish loading before the public review does.
  const [reaction, setReaction] = useState<ReviewReaction | null>(null);
  const viewerReaction = reaction && reaction.reviewId === reviewId && reaction.viewerId === viewerId ? reaction : null;
  const liked = viewerReaction?.liked ?? false;
  const [likeStatusLoading, setLikeStatusLoading] = useState(false);
  const [likeStatusError, setLikeStatusError] = useState(false);
  const [likeStatusAttempt, setLikeStatusAttempt] = useState(0);
  const [likeBusy, setLikeBusy] = useState(false);
  const [likeError, setLikeError] = useState(false);
  const [reviewSheetMode, setReviewSheetMode] = useState<"actions" | "report" | null>(null);
  const ratingSheetOpen = reviewSheetMode !== null;
  const loadRequest = useRef(0);
  const mutationRequest = useRef(0);
  const currentReviewId = useRef(reviewId);
  currentReviewId.current = reviewId;
  const reviewTitle = useRef<HTMLHeadingElement>(null);
  const stateTitle = useRef<HTMLHeadingElement>(null);
  const stateAlert = useRef<HTMLDivElement>(null);
  const likeActionButton = useRef<HTMLButtonElement>(null);
  const pageLikeRetryFocus = useRef<{ kind: "like-status" | "like-mutation"; origin: HTMLElement | null; started: boolean } | null>(null);
  const retryFocus = useRef<{ reviewId: number; origin: Element | null } | null>(null);

  useEffect(() => {
    const pending = pageLikeRetryFocus.current;
    if (!pending || ratingSheetOpen) return;
    const busy = pending.kind === "like-status" ? likeStatusLoading : likeBusy;
    if (busy) {
      pending.started = true;
      return;
    }
    if (!pending.started) return;
    const frame = window.requestAnimationFrame(() => {
      if (pageLikeRetryFocus.current !== pending || ratingSheetOpen) return;
      pageLikeRetryFocus.current = null;
      const active = document.activeElement;
      if (active !== document.body && active !== pending.origin) return;
      const failed = pending.kind === "like-status" ? likeStatusError : likeError;
      const target = failed
        ? document.querySelector<HTMLButtonElement>(pending.kind === "like-status"
          ? "[data-review-like-status-error] [data-retry-button]"
          : "[data-review-like-mutation-error] [data-retry-button]")
        : likeActionButton.current;
      target?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [likeBusy, likeError, likeStatusError, likeStatusLoading, ratingSheetOpen]);

  const retryLikeStatus = () => {
    setLikeStatusLoading(true);
    setLikeStatusError(false);
    setLikeStatusAttempt(value => value + 1);
  };

  const retryPageLikeStatus = () => {
    pageLikeRetryFocus.current = { kind: "like-status", origin: document.activeElement instanceof HTMLElement ? document.activeElement : null, started: false };
    retryLikeStatus();
  };

  const retryPageLikeMutation = () => {
    pageLikeRetryFocus.current = { kind: "like-mutation", origin: document.activeElement instanceof HTMLElement ? document.activeElement : null, started: false };
    void toggleLike();
  };

  const startPageLikeMutation = (origin: HTMLElement) => {
    pageLikeRetryFocus.current = { kind: "like-mutation", origin, started: false };
    void toggleLike();
  };

  useLayoutEffect(() => {
    mutationRequest.current += 1;
    setReaction(null);
    setLikeStatusLoading(ready && viewerId !== null && validReviewId);
    setLikeStatusError(false);
    setLikeBusy(false);
    setLikeError(false);
    setReviewSheetMode(null);
    pageLikeRetryFocus.current = null;
    retryFocus.current = null;
  }, [reviewId, ready, validReviewId, viewerId]);

  useEffect(() => {
    const pending = retryFocus.current;
    if (loading || !pending) return;
    const frame = window.requestAnimationFrame(() => {
      if (retryFocus.current !== pending) return;
      retryFocus.current = null;
      if (pending.reviewId !== currentReviewId.current) return;
      if (document.activeElement === document.body || document.activeElement === pending.origin) {
        const retryButton = stateAlert.current?.querySelector<HTMLButtonElement>("[data-retry-button]");
        (error ? retryButton ?? stateTitle.current : reviewTitle.current)?.focus();
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [loading, error, review]);

  const load = useCallback(async () => {
    const requestId = ++loadRequest.current;
    if (!validReviewId) {
      setReview(null);
      setError(true);
      setNotFound(false);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(false);
    setNotFound(false);
    try {
      const { data } = await getReviewDetails(reviewId);
      if (requestId !== loadRequest.current) return;
      setReview(data);
    } catch (cause) {
      if (requestId === loadRequest.current) {
        setReview(null);
        setNotFound(isAxiosError(cause) && cause.response?.status === 404);
        setError(true);
      }
    } finally {
      if (requestId === loadRequest.current) setLoading(false);
    }
  }, [reviewId, validReviewId]);

  useEffect(() => { void load(); }, [load, retry]);

  useEffect(() => {
    if (!ready || viewerId === null || !validReviewId) {
      setReaction(null);
      setLikeStatusLoading(false);
      setLikeStatusError(false);
      return;
    }
    let current = true;
    setLikeStatusLoading(true);
    setLikeStatusError(false);
    setLikeError(false);
    getReviewLikeStatus(reviewId)
      .then(({ data }) => {
        if (!current) return;
        setReaction({ reviewId, viewerId, liked: data.liked, likes: data.likes });
      })
      .catch(() => {
        if (!current) return;
        setReaction(null);
        setLikeStatusError(true);
      })
      .finally(() => { if (current) setLikeStatusLoading(false); });
    return () => { current = false; };
  }, [viewerId, ready, reviewId, validReviewId, retry, likeStatusAttempt]);

  const toggleLike = async () => {
    if (!review || review.id !== reviewId || !viewerReaction || likeBusy || likeStatusLoading || likeStatusError) return;
    const requestId = ++mutationRequest.current;
    const reviewIdAtStart = review.id;
    const likedAtStart = viewerReaction.liked;
    setLikeBusy(true);
    setLikeError(false);
    try {
      if (likedAtStart) await unlikeReview(reviewIdAtStart);
      else await likeReview(reviewIdAtStart);
      if (requestId !== mutationRequest.current || currentReviewId.current !== reviewIdAtStart) return;
      const nextLiked = !likedAtStart;
      setReaction({
        ...viewerReaction,
        liked: nextLiked,
        likes: Math.max(0, viewerReaction.likes + (nextLiked ? 1 : -1)),
      });
    } catch {
      if (requestId === mutationRequest.current && currentReviewId.current === reviewIdAtStart) setLikeError(true);
    } finally {
      if (requestId === mutationRequest.current && currentReviewId.current === reviewIdAtStart) setLikeBusy(false);
    }
  };

  const closeRatingSheet = useCallback(() => setReviewSheetMode(null), []);

  const filmOrigin = origin === "film" ? state?.filmReturn : undefined;
  const originFilmId = typeof filmOrigin?.movieId === "number" && Number.isSafeInteger(filmOrigin.movieId) && filmOrigin.movieId > 0
    ? filmOrigin.movieId : null;
  const sourceFilmId = review?.id === reviewId ? review.movie.id : originFilmId;
  const sourceFilmPath = sourceFilmId === null ? null : path(`/films/${sourceFilmId}`);
  const filmReturn = sourceFilmId !== null && originFilmId === sourceFilmId ? filmOrigin : undefined;
  const searchOrigin = readFilmResultOrigin(state?.filmResultOrigin);
  const reviewResult = origin === "search" && searchOrigin?.anchor === `global-search-review-${reviewId}` ? searchOrigin : undefined;
  const feedResult = origin === "reviews" && validReviewId ? { anchor: `review-feed-result-${reviewId}` } : undefined;
  const returnResult = reviewResult ?? feedResult;
  const backState = returnResult ? { restoreFilmResult: returnResult } : filmReturn;
  const filmReviewParams = new URLSearchParams();
  if (origin === "film") {
    const reviewPage = reviewParams.get("reviewPage");
    if (reviewPage) filmReviewParams.set("reviewPage", reviewPage);
    if (reviewParams.get("reviewView") === "all") filmReviewParams.set("reviewView", "all");
  }
  const backToReviewSource = backTarget ? { pathname: path(backTarget.route), search: reviewParams.toString() }
    : origin === "film" && sourceFilmPath ? { pathname: sourceFilmPath, search: filmReviewParams.toString(), hash: "#reviews-title" }
    : sourceFilmPath ?? path("/reviews");
  const backLabel = t(backTarget?.label ?? (sourceFilmPath ? "backToMovie" : "backToReviews"));

  if (loading) return <main className={styles.page} aria-labelledby="review-state-title" aria-busy={true}>
    <h1 id="review-state-title" className="srOnly">{t("review")}</h1><p className="srOnly" role="status">{t("loadingReview")}</p>
    <div className={`${styles.back} ${styles.skeleton}`} aria-hidden="true" />
    <div className={styles.hero} aria-hidden="true"><div className={styles.heroInner}><div className={styles.filmBlock}>
      <div className={styles.posterColumn}><div className={`${styles.poster} ${styles.skeleton}`} /></div>
      <div className={styles.filmCopy}><div className={styles.skeletonTitle} /><div className={styles.skeletonLine} /><div className={styles.authorMeta}><div className={styles.skeletonLine} /></div><div className={styles.reviewBody}>{[0, 1, 2, 3, 4].map(item => <div className={styles.skeletonLine} key={item} />)}</div></div>
    </div></div></div>
  </main>;
  if (error || !review) return <main className={styles.state} aria-labelledby="review-state-title" aria-busy={false}>
    <div className={styles.stateError}>
      <div ref={stateAlert} role="alert">
        <h1 id="review-state-title" ref={stateTitle} tabIndex={-1}>{t("reviewUnavailable")}</h1>
        <p>{!validReviewId ? t("invalidReviewId") : notFound ? t("reviewNotFound") : t("loadReviewError")}</p>
        {validReviewId && !notFound && <RetryButton label={t("retry")} onClick={() => {
          stateAlert.current?.querySelector<HTMLButtonElement>("[data-retry-button]")?.focus({ preventScroll: true });
          retryFocus.current = { reviewId, origin: document.activeElement };
          setRetry(value => value + 1);
        }} />}
      </div>
      <Link className={styles.stateBack} to={backToReviewSource} state={backState}>{backLabel}</Link>
    </div>
  </main>;

  const authorName = getUserName(review.author, t("someone"));
  const likes = viewerReaction?.likes ?? review.likes;
  const likeCountLabel = likeBusy ? t("loading") : likes;
  let likedBy = review.likedBy;
  if (viewerReaction && user) {
    if (!liked) likedBy = likedBy.filter(member => member.id !== user.id);
    else if (!likedBy.some(member => member.id === user.id)) {
      likedBy = [...likedBy, { id: user.id, username: user.username, displayName: user.displayName ?? null, avatarUrl: user.avatarUrl ?? null }];
    }
  }
  const movieTitle = editorialText(review.movie.title, t("untitledFilm"));
  const year = formatMovieYear(review.movie.releaseDate, t("unknownYear"));
  const metaItems = [year, review.movie.durationMinutes ? formatMovieDuration(review.movie.durationMinutes, lang) : null, review.movie.ageRating].filter((item): item is string => Boolean(item));
  const trailerUrl = safeHttpUrl(review.movie.trailerUrl);
  const filmPath = path(`/films/${review.movie.id}`);
  const searchReturn = origin === "search" ? { globalSearch: reviewParams.toString(), filmResultOrigin: reviewResult } : undefined;

  return <main className={styles.page} aria-labelledby="review-title" aria-busy={likeStatusLoading || likeBusy}>
    <section className={styles.hero}>
      <ResilientImage className={styles.heroBackdrop} src={review.movie.backdropUrl} alt="" aria-hidden="true" loading="eager" fallback={null} />
      <div className={styles.heroShade} aria-hidden="true" />
      <div className={styles.heroInner}>
        <Link className={`${styles.back} ${backTarget || origin === "film" ? styles.sourceBack : ""}`} to={backToReviewSource} state={backState} aria-label={backLabel}><img className={styles.backIcon} src="/images/help-icon-back.png" alt="" aria-hidden="true" width={25} height={25} /></Link>
        {isAuth && <button className={styles.more} type="button" aria-haspopup="dialog" aria-controls={ratingSheetOpen ? "rating-sheet-dialog" : undefined} aria-expanded={ratingSheetOpen} aria-label={t("moreOptions")} onClick={event => { event.currentTarget.focus(); setReviewSheetMode("actions"); }}>⋯</button>}
        <div className={styles.filmBlock}>
          <div className={styles.posterColumn}>
            <Link className={styles.poster} to={filmPath} state={searchReturn} aria-label={`${t("poster")} ${movieTitle}`}>
              <ResilientImage src={review.movie.photoUrl} alt={`${t("poster")} ${movieTitle}`} fallback={<Initial value={movieTitle} />} />
            </Link>
            {trailerUrl && <a className={styles.trailer} href={trailerUrl} target="_blank" rel="noopener noreferrer"><span aria-hidden="true">▶</span>{t("watchTrailer")}</a>}
          </div>
          <div className={styles.filmCopy}>
            <p className={styles.eyebrow}>{t("review")}</p>
            <h1 id="review-title" ref={reviewTitle} tabIndex={-1}><Link to={filmPath} state={searchReturn}>{movieTitle}</Link></h1>
            {metaItems.length > 0 && <ul className={styles.meta} aria-label={t("filmData")}>{metaItems.map((item, index) => <li className={item === review.movie.ageRating ? styles.ageRating : undefined} key={`${item}-${index}`}>{item}</li>)}</ul>}
            <div className={styles.authorMeta}>
              <Link className={styles.author} to={path(`/users/${review.author.id}`)}>
                <ResilientImage src={review.author.avatarUrl} alt="" fallback={<Initial value={authorName} />} />
                <span><small>{t("reviewBy")}</small>{" "}<strong>{authorName}</strong></span>
              </Link>
              <time className={styles.published} dateTime={review.createdAt}>{t("publishedAt")} {formatRelativeTime(review.createdAt, lang)}</time>
            </div>
            <article className={styles.reviewBody}>
              <p className={styles.reviewText}>{review.content}</p>
            </article>
          </div>
          <aside className={styles.socialPanel}>
            <div className={styles.likeActions}>
              {isAuth && likeStatusLoading && <p className={styles.likeStatus} role="status">{t("loading")}</p>}
              {isAuth && likeStatusError && <p className={styles.likeError} data-review-like-status-error role="alert">{t("likeReviewError")} <RetryButton label={t("retry")} onClick={retryPageLikeStatus} /></p>}
              {isAuth && viewerReaction && !likeStatusLoading && !likeStatusError && <button ref={likeActionButton} data-review-like-action className={`${styles.likeButton} ${liked ? styles.likeButtonActive : ""}`} type="button" aria-label={`${liked ? t("unlike") : t("like")}, ${likeCountLabel}`} aria-busy={likeBusy} aria-pressed={liked} disabled={likeBusy} onClick={event => startPageLikeMutation(event.currentTarget)}>
                <img src="/images/review-like.png" width={36} height={36} alt="" aria-hidden="true" /><span className={styles.likeCount}>{likeCountLabel}</span>
              </button>}
              {!isAuth && <Link className={styles.likeButton} to={path("/login")} state={{ returnTo: `${pathname}${search}${hash}` }} aria-label={`${t("loginToLikeReview")}, ${review.likes}`}><img src="/images/review-like.png" width={36} height={36} alt="" aria-hidden="true" /><span className={styles.likeCount}>{review.likes}</span></Link>}
              {likeError && <p className={styles.likeError} data-review-like-mutation-error role="alert">{t("likeReviewError")} <RetryButton label={t("retry")} disabled={likeBusy} busy={likeBusy} onClick={retryPageLikeMutation} /></p>}
            </div>
            <div className={styles.reviewMeta}>
              <span className={styles.rateLabel}>{t("rate")}</span>
              {isAuth ? <button className={styles.rateTrigger} type="button" aria-label={`${t("rateFilm")} (${review.rating ?? 0}/5)`} aria-haspopup="dialog" aria-controls={ratingSheetOpen ? "rating-sheet-dialog" : undefined} aria-expanded={ratingSheetOpen} onClick={event => { event.currentTarget.focus(); setReviewSheetMode("actions"); }}>
                <span className={styles.stars} aria-hidden="true">{[1, 2, 3, 4, 5].map(star => <img src={`/images/review-star-${review.rating != null && star <= review.rating ? "active" : "empty"}.svg`} alt="" key={star} />)}</span>
              </button> : <div className={styles.stars} role="img" aria-label={`${t("rating")}: ${review.rating ?? 0}/5`}>
                {[1, 2, 3, 4, 5].map(star => <img src={`/images/review-star-${review.rating != null && star <= review.rating ? "active" : "empty"}.svg`} alt="" aria-hidden="true" key={star} />)}
              </div>}
              {user && user.id !== review.author.id && <button type="button" className={styles.reportTrigger} aria-haspopup="dialog" aria-expanded={reviewSheetMode === "report"} aria-controls={reviewSheetMode === "report" ? "rating-sheet-dialog" : undefined} onClick={event => {
                event.currentTarget.focus();
                setReviewSheetMode("report");
              }}>{t("reportReview")}</button>}
            </div>
          </aside>
        </div>
      </div>
    </section>

    <section className={styles.likersSection} aria-labelledby="review-likers-title">
        <div className={styles.likeRow}>
          <div><p className={styles.eyebrow}>{t("community")}</p><h2 id="review-likers-title">{t("membersWhoLikedReview")}</h2></div>
        </div>
      {!isAuth && <Link className={styles.mobileLikeSignIn} to={path("/login")} state={{ returnTo: `${pathname}${search}${hash}` }}>{t("loginToLikeReview")}</Link>}
        {likedBy.length > 0 ? <div className={styles.likers} onFocusCapture={event => {
          if (event.target instanceof HTMLElement) event.target.scrollIntoView({ block: "nearest", inline: "nearest" });
        }}>
          {likedBy.map(user => <Link className={styles.liker} to={path(`/users/${user.id}`)} aria-label={getUserName(user, t("someone"))} title={getUserName(user, t("someone"))} key={user.id}>
            <ResilientImage src={user.avatarUrl} alt={getUserName(user, t("someone"))} fallback={<Initial value={getUserName(user, t("someone"))} />} />
          </Link>)}
        </div> : <p className={styles.noLikes}>{t("noReviewLikes")}</p>}
      <div className={styles.commentsSection}>
        <Comments reviewId={review.id} />
      </div>
    </section>
        {ratingSheetOpen && isAuth && createPortal(<RatingSheet
      movieId={review.movie.id}
      movieTitle={movieTitle}
      subtitle={`${t("reviewBy")} ${authorName}`}
      likes={likes}
      liked={liked}
      likeBusy={likeBusy}
      likeError={likeError}
      likeStatusError={likeStatusError}
      likeStatusLoading={likeStatusLoading}
      onRetryLikeStatus={retryLikeStatus}
      onRetryLike={() => void toggleLike()}
      onToggleLike={() => void toggleLike()}
      onClose={closeRatingSheet}
      reportReviewId={user && user.id !== review.author.id ? review.id : undefined}
      focusReportOnOpen={reviewSheetMode === "report"}
        />, document.body)}
  </main>;
}
