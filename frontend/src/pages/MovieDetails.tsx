import { isAxiosError } from "axios";
import ReplyPreferenceField from "../components/ReplyPreferenceField";
import { getMyContentUsage, type MyContentUsage, type ProfileReplyPreference } from "../api/profile.api";
import { usesHostedSupabaseAuth } from "../api/supabaseClient";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FocusEvent } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { clearMovieFlag, getMovieDetails, setMovieFlag, type MovieDetails as MovieDetailsResponse, type MovieFlag } from "../api/movies.api";
import { getSitePolicyErrorKey } from "../api/site-policy-errors";
import ResilientImage from "../components/ResilientImage";
import RetryButton from "../components/RetryButton";
import RetryNotice from "../components/RetryNotice";
import MovieActionSheet from "../components/MovieActionSheet";
import ConfirmDialog from "../components/ConfirmDialog";
import { addMovieToList, getUserLists, type UserList } from "../api/lists.api";
import { deleteRating as deleteMovieRating, getUserRating, setRating as setMovieRating } from "../api/ratings.api";
import { createMovieReview, deleteReview as deleteReviewRequest, getMovieReviews, getMyMovieReview, getReviewLikeStatus, getReviewLikes, likeReview, unlikeReview, updateReview, type MovieReview } from "../api/reviews.api";
import { useAuth } from "../context/AuthContext";
import { editorialText, formatMovieDuration, formatMovieYear, localizeGenreName, useLocale } from "../i18n";
import Pagination from "../components/Pagination";
import { imdbRatingsUrl, safeHttpUrl } from "../utils/externalUrl";
import { readFilmResultOrigin, useFilmResultReturn } from "../hooks/useFilmResultReturn";
import type { FilmographyType } from "../api/people.api";
import { getLastPageIndex, isPageOutOfRange } from "../utils/pagination";
import { getUserName } from "../utils/userIdentity";
import { quotaText } from "../utils/quotaText";
import { shareLink } from "../utils/shareLink";
import { getTmdbPreviewBackdrop } from "../utils/tmdbResponsiveImage";
import Comments from "../components/comments/CommentThread";
import styles from "./MovieDetails.module.css";

type PendingReviewDeletion = {
  reviewId: number;
  movieId: number;
  actorId: number;
  trigger: HTMLButtonElement;
};

const emptyMovieFlags = { watched: false, watchlist: false, favorites: false };

function revealFocusedRailCard({ currentTarget: rail, target }: FocusEvent<HTMLDivElement>) {
  if (!(target instanceof HTMLElement) || rail.scrollWidth <= rail.clientWidth) return;

  const card = target.getBoundingClientRect();
  const viewport = rail.getBoundingClientRect();
  if (card.left >= viewport.left && card.right <= viewport.right) return;

  // A small scroll can snap back to the previous card and leave the focused card clipped.
  rail.scrollBy({
    left: card.left + card.width / 2 - (viewport.left + viewport.width / 2),
    behavior: "instant",
  });
}

function formatExternalRating(source: string, rating: number): string {
  if (/^(imdb|tmdb)$/i.test(source)) return rating.toFixed(1);
  if (/^(rt|rotten tomatoes)$/i.test(source)) return `${Math.round(rating)}%`;
  return String(rating);
}

function ReviewLikeButton({ reviewId }: { reviewId: number }) {
  const { isAuth, user } = useAuth();
  const { t } = useLocale();
  const [likes, setLikes] = useState<number | null>(null);
  const [liked, setLiked] = useState(false);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState(false);
  const [statusAttempt, setStatusAttempt] = useState(0);
  const [actionError, setActionError] = useState(false);
  const [busy, setBusy] = useState(false);
  const requestIdentity = useRef(0);

  useEffect(() => {
    const requestId = ++requestIdentity.current;
    let current = true;
    setLikes(null);
    setLiked(false);
    setStatusLoading(true);
    setStatusError(false);
    setActionError(false);
    setBusy(false);
    const request = isAuth
      ? getReviewLikeStatus(reviewId).then(({ data }) => {
        if (!current || requestId !== requestIdentity.current) return;
        setLiked(data.liked);
        setLikes(data.likes);
      })
      : getReviewLikes(reviewId).then(({ data }) => {
        if (current && requestId === requestIdentity.current) setLikes(data);
      });
    request
      .catch(() => { if (current && requestId === requestIdentity.current) setStatusError(true); })
      .finally(() => { if (current && requestId === requestIdentity.current) setStatusLoading(false); });
    return () => { current = false; requestIdentity.current += 1; };
  }, [isAuth, reviewId, statusAttempt, user?.id]);

  const toggle = async () => {
    if (statusLoading || statusError) return;
    const requestId = ++requestIdentity.current;
    const wasLiked = liked;
    setBusy(true);
    setActionError(false);
    try {
      await (wasLiked ? unlikeReview(reviewId) : likeReview(reviewId));
      if (requestId !== requestIdentity.current) return;
      setLiked(!wasLiked);
      setLikes(value => Math.max(0, (value ?? 0) + (wasLiked ? -1 : 1)));
    } catch {
      if (requestId === requestIdentity.current) setActionError(true);
    } finally {
      if (requestId === requestIdentity.current) setBusy(false);
    }
  };

  return <p>
    <span>{t("likes")}: {likes ?? "—"}</span>
    {statusLoading && <span className={styles.inlineStatus} role="status"> {t("loading")}</span>}
    {statusError && <span className={styles.inlineError} role="alert"> {t("likeReviewError")} <RetryButton label={t("retry")} onClick={() => setStatusAttempt(value => value + 1)} /></span>}
    {isAuth && !statusLoading && !statusError && <> {" "}<button type="button" disabled={busy} aria-busy={busy} aria-pressed={liked} onClick={() => void toggle()}>{busy ? t("loading") : liked ? t("unlike") : t("like")}</button></>}
    {actionError && <span className={styles.inlineError} role="alert"> {t("likeReviewError")} <RetryButton label={t("retry")} disabled={busy} busy={busy} onClick={() => void toggle()} /></span>}
  </p>;
}

export default function MovieDetails() {
  const [compactLayout, setCompactLayout] = useState(() => window.matchMedia("(max-width: 767px)").matches);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 767px)");
    const update = () => setCompactLayout(query.matches);
    query.addEventListener("change", update);
    update();
    return () => query.removeEventListener("change", update);
  }, []);
  const { id } = useParams();
  const location = useLocation();
  const { pathname, search, hash, state } = location;
  const navigate = useNavigate();
  const currentLocation = useRef(location);
  currentLocation.current = location;
  const searchParams = new URLSearchParams(search);
  const requestedReviewPage = Number(searchParams.get("reviewPage"));
  const reviewsPage = Number.isSafeInteger(requestedReviewPage) && requestedReviewPage > 0 && requestedReviewPage <= 2_147_483_648
    ? requestedReviewPage - 1
    : 0;
  const showAllReviews = searchParams.get("reviewView") === "all";
  const changeReviewPage = useCallback((page: number, expanded: boolean, replace = false) => {
    const current = currentLocation.current;
    const params = new URLSearchParams(current.search);
    if (page > 0) params.set("reviewPage", String(page + 1));
    else params.delete("reviewPage");
    if (expanded) params.set("reviewView", "all");
    else params.delete("reviewView");
    navigate({ search: params.toString(), hash: current.hash }, { replace, state: current.state });
  }, [navigate]);
  const catalogSearch = typeof state?.catalogSearch === "string" ? new URLSearchParams(state.catalogSearch).toString() : "";
  const globalSearch = typeof state?.globalSearch === "string" ? new URLSearchParams(state.globalSearch).toString() : "";
  const filmResultOrigin = readFilmResultOrigin(state?.filmResultOrigin);
  const filmography = state?.filmography;
  const fromFilmography = typeof filmography?.type === "string" && /^(actor|director|producer|writer)$/.test(filmography.type)
    && Number.isSafeInteger(filmography.id) && filmography.id > 0;
  const filmographySearch = fromFilmography && typeof filmography.search === "string"
    ? new URLSearchParams(filmography.search).toString() : "";
  const movieId = Number(id);
  const similarFilmSource = state?.similarFilmSource;
  const similarFilmId = similarFilmSource?.id;
  const fromSimilarFilm = Number.isSafeInteger(similarFilmId) && similarFilmId > 0 && similarFilmId !== movieId;
  const publicListSource = state?.publicListSource;
  const publicListId = publicListSource?.id;
  const fromPublicList = Number.isSafeInteger(publicListId) && publicListId > 0;
  const filmSource = { catalogSearch, globalSearch, filmography, similarFilmSource, publicListSource, filmResultOrigin };
  const personSource = { personFromFilmId: movieId, personFromFilmSearch: search, personFromFilmHash: hash, ...filmSource };
  const validMovieId = Number.isSafeInteger(movieId) && movieId > 0;
  const { isAuth, user } = useAuth();
  const { lang, path, t } = useLocale();
  const reviewOrigin = new URLSearchParams({ from: "film" });
  if (reviewsPage > 0) reviewOrigin.set("reviewPage", String(reviewsPage + 1));
  if (showAllReviews) reviewOrigin.set("reviewView", "all");
  const reviewLink = (reviewId: number) => `${path(`/reviews/${reviewId}`)}?${reviewOrigin}`;
  const reviewLinkState = { filmReturn: { movieId, ...filmSource } };
  const similarFilmLinkState = { similarFilmSource: { id: movieId, search, state: filmSource } };
  const backPath = fromSimilarFilm
    ? { pathname: path(`/films/${similarFilmId}`), search: typeof similarFilmSource.search === "string" ? similarFilmSource.search : "", hash: "#similar-title" }
    : fromFilmography ? {
      pathname: path(`/people/${filmography.type}/${filmography.id}`),
      search: filmographySearch,
      hash: typeof filmography.hash === "string" ? filmography.hash : "",
    }
    : fromPublicList ? {
      pathname: path(`/lists/public/${publicListId}`),
      search: typeof publicListSource.search === "string" ? publicListSource.search : "",
      hash: typeof publicListSource.hash === "string" ? publicListSource.hash : "",
    }
    : filmResultOrigin?.discoverySearch !== undefined
      ? { pathname: path("/films/discover"), search: filmResultOrigin.discoverySearch }
      : globalSearch ? `${path("/search")}?${globalSearch}` : `${path("/films")}${catalogSearch ? `?${catalogSearch}` : ""}`;
  const backState = fromSimilarFilm ? { ...similarFilmSource.state, restoreFilmResult: { anchor: `film-similar-${movieId}` } }
    : fromFilmography ? filmography.source : fromPublicList ? publicListSource.state
    : filmResultOrigin ? { restoreFilmResult: filmResultOrigin } : undefined;
  const backLabel = fromSimilarFilm ? "backToMovie" : fromFilmography ? "back" : fromPublicList ? "backToPublicList" : globalSearch ? "search" : "films";
  const hasContextualBack = backLabel !== "films" || Boolean(catalogSearch || filmResultOrigin);
  const [movie, setMovie] = useState<MovieDetailsResponse | null>(null);
  const [reviews, setReviews] = useState<MovieReview[]>([]);
  const [reviewsTotalPages, setReviewsTotalPages] = useState(0);
  const [myReview, setMyReview] = useState<MovieReview | null>(null);
  const [myReviewReady, setMyReviewReady] = useState(false);
  const [myReviewError, setMyReviewError] = useState(false);
  const [myReviewAttempt, setMyReviewAttempt] = useState(0);
  const [contentUsage, setContentUsage] = useState<MyContentUsage | null>(null);
  const [usageAttempt, setUsageAttempt] = useState(0);
  const [editingReview, setEditingReview] = useState(false);
  const [reviewComposerOpen, setReviewComposerOpen] = useState(false);
  const editReviewButtonRef = useRef<HTMLButtonElement>(null);
  const openReviewButtonRef = useRef<HTMLButtonElement>(null);
  const mobileActionsButtonRef = useRef<HTMLButtonElement>(null);
  const desktopActionsRef = useRef<HTMLElement>(null);
  const restoreDesktopActions = useRef(false);
  const shareInProgress = useRef(false);
  const [reviewRating, setReviewRating] = useState(0);
  const [lists, setLists] = useState<UserList[]>([]);
  const [listsLoading, setListsLoading] = useState(false);
  const [listsLoadError, setListsLoadError] = useState(false);
  const [listsAttempt, setListsAttempt] = useState(0);
  const [selectedList, setSelectedList] = useState("");
  const [listFeedback, setListFeedback] = useState<"added" | "failed" | null>(null);
  const [rating, setRating] = useState(0);
  const [ratingLoading, setRatingLoading] = useState(false);
  const [ratingLoadError, setRatingLoadError] = useState(false);
  const [ratingAttempt, setRatingAttempt] = useState(0);
  const [reviewText, setReviewText] = useState("");
  const [reviewReplyPreference, setReviewReplyPreference] = useState<ProfileReplyPreference | null>(null);
  const [reviewError, setReviewError] = useState("");
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  // The recommendations move when the review placeholders above them disappear.
  const reviewsSettled = !reviewsLoading && (!isAuth || myReviewReady);
  const { result: returnTarget, resultLink, rememberResult } = useFilmResultReturn(!loading && movie?.id === movieId && reviewsSettled);
  const returnAnchor = returnTarget?.anchor;
  const creditLink = (type: FilmographyType, personId: number) => {
    const anchor = `film-credit-${type}-${personId}`;
    return {
      to: path(`/people/${type}/${personId}`),
      "data-return-anchor": anchor,
      ...resultLink({ anchor }, personSource, "personFromFilmCredit"),
    };
  };
  const [reviewsLoadError, setReviewsLoadError] = useState(false);
  const [reviewsAttempt, setReviewsAttempt] = useState(0);
  const [mutationBusy, setMutationBusy] = useState<string | null>(null);
  const [pendingReviewDeletion, setPendingReviewDeletion] = useState<PendingReviewDeletion | null>(null);
  const [reviewDeletionResult, setReviewDeletionResult] = useState<{ deleted: boolean; target: PendingReviewDeletion } | null>(null);
  const [message, setMessage] = useState("");
  const [mobileActionOpen, setMobileActionOpen] = useState(false);
  const [desktopListPickerOpen, setDesktopListPickerOpen] = useState(false);
  const loadRequest = useRef(0);
  const loadedMovieActor = useRef<number | null>(null);
  const flagChangesDuringLoad = useRef<Partial<typeof emptyMovieFlags>>({});
  const reviewsRequest = useRef(0);
  const loadedReviewsPage = useRef<{ movieId: number; page: number } | null>(null);
  const myReviewRequest = useRef(0);
  const usageRequest = useRef(0);
  const listsRequest = useRef(0);
  const ratingRequest = useRef(0);
  const mutationRequest = useRef(0);
  const currentMovieId = useRef(movieId);
  currentMovieId.current = movieId;
  const currentActorId = useRef(user?.id ?? null);
  currentActorId.current = user?.id ?? null;
  const mutationActorId = useRef<number | null>(null);
  const movieStateRef = useRef<HTMLElement>(null);
  const movieTitleRef = useRef<HTMLHeadingElement>(null);
  const reviewsSectionRef = useRef<HTMLElement>(null);
  const myReviewHeadingRef = useRef<HTMLHeadingElement>(null);
  const savedReviewFocus = useRef<{ movieId: number; actorId: number | null; form: HTMLFormElement } | null>(null);
  const movieRetryFocus = useRef<{ movieId: number; lang: string; origin: HTMLElement; userTabbed: boolean } | null>(null);
  const reviewsRetryFocus = useRef<{ movieId: number; lang: string; origin: HTMLElement } | null>(null);
  const myReviewRetryFocus = useRef<{ movieId: number; lang: string; origin: HTMLElement | null; request: number; actorId: number | null; fromRating: boolean; userTabbed: boolean } | null>(null);
  const listsRetryFocus = useRef<{ movieId: number; lang: string; origin: HTMLElement | null; userId: number | null } | null>(null);
  const ratingRetryFocus = useRef<{ movieId: number; lang: string; origin: HTMLElement | null; userId: number | null } | null>(null);

  useLayoutEffect(() => {
    const pending = savedReviewFocus.current;
    if (!pending || editingReview || reviewComposerOpen) return;
    savedReviewFocus.current = null;
    if (pending.movieId !== currentMovieId.current || pending.actorId !== currentActorId.current) return;
    const active = document.activeElement;
    if (active !== document.body && !pending.form.contains(active)) return;
    const target = myReviewHeadingRef.current ?? reviewsSectionRef.current;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "center", behavior: "instant" });
  }, [editingReview, reviewComposerOpen]);

  useLayoutEffect(() => {
    if (!reviewDeletionResult) return;
    const { deleted, target } = reviewDeletionResult;
    if (target.movieId !== currentMovieId.current || target.actorId !== currentActorId.current) return;
    const active = document.activeElement;
    if (active !== document.body && active !== target.trigger) return;
    const heading = document.getElementById("reviews-title");
    const focusTarget = deleted ? heading : target.trigger;
    focusTarget?.focus({ preventScroll: true });
    const feedback = deleted ? heading : document.getElementById("review-delete-error");
    feedback?.scrollIntoView({ block: "center", behavior: "instant" });
  }, [reviewDeletionResult]);

  useEffect(() => {
    if ((hash !== "#reviews-title" && hash !== "#similar-title") || loading || movie?.id !== movieId) return;
    if (returnAnchor?.startsWith("film-similar-")) return;
    const heading = document.getElementById(hash.slice(1));
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "center" });
  }, [hash, loading, movie?.id, movieId, returnAnchor]);

  useEffect(() => {
    movieRetryFocus.current = null;
    reviewsRetryFocus.current = null;
    myReviewRetryFocus.current = null;
    listsRetryFocus.current = null;
    ratingRetryFocus.current = null;
  }, [movieId, lang]);

  useEffect(() => {
    const pending = ratingRetryFocus.current;
    if (!pending || ratingLoading) return;
    const frame = window.requestAnimationFrame(() => {
      if (ratingRetryFocus.current !== pending) return;
      ratingRetryFocus.current = null;
      if (pending.movieId !== currentMovieId.current || pending.lang !== lang || pending.userId !== (user?.id ?? null)) return;
      const active = document.activeElement;
      if (active !== document.body && active !== pending.origin) return;
      if (ratingLoadError) {
        [...document.querySelectorAll<HTMLButtonElement>("[data-rating-error] [data-retry-button]")]
          .find(button => button.getClientRects().length > 0)?.focus();
        return;
      }
      [...document.querySelectorAll<HTMLElement>("[data-movie-rating-focus]")]
        .find(element => element.getClientRects().length > 0)?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [lang, movieId, ratingLoadError, ratingLoading, user?.id]);

  useEffect(() => {
    const pending = listsRetryFocus.current;
    if (!pending || listsLoading) return;
    const frame = window.requestAnimationFrame(() => {
      if (listsRetryFocus.current !== pending) return;
      listsRetryFocus.current = null;
      if (pending.movieId !== currentMovieId.current || pending.lang !== lang || pending.userId !== (user?.id ?? null)) return;
      const active = document.activeElement;
      if (active !== document.body && active !== pending.origin) return;
      if (listsLoadError) {
        [...document.querySelectorAll<HTMLButtonElement>("#desktop-movie-list-picker [data-retry-button], #mobile-movie-list-picker [data-retry-button]")]
          .find(button => button.getClientRects().length > 0)?.focus();
        return;
      }
      const target = [...document.querySelectorAll<HTMLElement>("[data-movie-list-focus]")]
        .find(element => element.getClientRects().length > 0);
      target?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [lang, lists, listsLoadError, listsLoading, movieId, user?.id]);

  useEffect(() => {
    const pending = movieRetryFocus.current;
    if (!pending) return;
    const markManualNavigation = (event: KeyboardEvent) => {
      if (event.key === "Tab") pending.userTabbed = true;
    };
    document.addEventListener("keydown", markManualNavigation, true);
    if (loading) return () => document.removeEventListener("keydown", markManualNavigation, true);
    const frame = window.requestAnimationFrame(() => {
      if (movieRetryFocus.current !== pending) return;
      movieRetryFocus.current = null;
      if (pending.movieId !== currentMovieId.current || pending.lang !== lang || pending.userTabbed) return;
      const active = document.activeElement;
      if (active !== document.body && active !== pending.origin) return;
      if (loadError) movieStateRef.current?.querySelector<HTMLButtonElement>("[data-retry-button]")?.focus();
      else if (movie) movieTitleRef.current?.focus();
    });
    return () => {
      document.removeEventListener("keydown", markManualNavigation, true);
      window.cancelAnimationFrame(frame);
    };
  }, [lang, loading, loadError, movie, movieId]);

  useEffect(() => {
    const pending = reviewsRetryFocus.current;
    if (!pending || reviewsLoading) return;
    const frame = window.requestAnimationFrame(() => {
      if (reviewsRetryFocus.current !== pending) return;
      reviewsRetryFocus.current = null;
      if (pending.movieId !== currentMovieId.current || pending.lang !== lang) return;
      const active = document.activeElement;
      if (active !== document.body && active !== pending.origin) return;
      if (reviewsLoadError) reviewsSectionRef.current?.querySelector<HTMLButtonElement>("[data-retry-button]")?.focus();
      else reviewsSectionRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [lang, movieId, reviews, reviewsLoadError, reviewsLoading]);

  const retryMovieLoad = () => {
    if (document.activeElement instanceof HTMLElement) movieRetryFocus.current = { movieId, lang, origin: document.activeElement, userTabbed: false };
    setLoading(true);
    setLoadError(false);
    setLoadAttempt(value => value + 1);
  };

  const retryMovieReviews = () => {
    if (document.activeElement instanceof HTMLElement) reviewsRetryFocus.current = { movieId, lang, origin: document.activeElement };
    setReviewsLoading(true);
    setReviewsLoadError(false);
    setReviewsAttempt(value => value + 1);
  };

  const retryMovieLists = () => {
    listsRetryFocus.current = {
      movieId,
      lang,
      origin: document.activeElement instanceof HTMLElement ? document.activeElement : null,
      userId: user?.id ?? null,
    };
    setListsLoading(true);
    setListsLoadError(false);
    setListsAttempt(value => value + 1);
  };

  const retryMovieRating = () => {
    ratingRetryFocus.current = {
      movieId,
      lang,
      origin: document.activeElement instanceof HTMLElement ? document.activeElement : null,
      userId: user?.id ?? null,
    };
    setRatingLoading(true);
    setRatingLoadError(false);
    setRatingAttempt(value => value + 1);
  };

  const retryMyReview = (fromRating: boolean) => {
    myReviewRetryFocus.current = {
      movieId,
      lang,
      origin: document.activeElement instanceof HTMLElement ? document.activeElement : null,
      request: myReviewRequest.current + 1,
      actorId: currentActorId.current,
      fromRating,
      userTabbed: false,
    };
    setMyReviewReady(false);
    setMyReviewError(false);
    setMyReviewAttempt(value => value + 1);
  };

  useEffect(() => {
    mutationRequest.current += 1;
    setMovie(null);
    loadedReviewsPage.current = null;
    setReviews([]);
    setReviewsTotalPages(0);
    setMyReview(null);
    setMyReviewReady(false);
    setMyReviewError(false);
    setEditingReview(false);
    setReviewComposerOpen(false);
    setReviewText("");
    setReviewReplyPreference(null);
    setReviewError("");
    setReviewRating(0);
    setRating(0);
    setRatingLoadError(false);
    setSelectedList("");
    setListFeedback(null);
    setError("");
    setMessage("");
    setMutationBusy(null);
    setPendingReviewDeletion(null);
    setReviewDeletionResult(null);
    setMobileActionOpen(false);
    setDesktopListPickerOpen(false);
  }, [movieId]);

  useEffect(() => {
    mutationRequest.current += 1;
    setMutationBusy(null);
    setSelectedList("");
    setListFeedback(null);
    setPendingReviewDeletion(null);
    setReviewDeletionResult(null);
    setError("");
    setMessage("");
    setMobileActionOpen(false);
    setDesktopListPickerOpen(false);
    setEditingReview(false);
    setReviewComposerOpen(false);
    setReviewText("");
    setReviewReplyPreference(null);
    setReviewError("");
    setReviewRating(0);
    setMyReview(null);
    setMyReviewReady(false);
    setMyReviewError(false);
  }, [isAuth, user?.id]);

  const loadMovie = useCallback(async () => {
    if (!validMovieId || currentMovieId.current !== movieId) return;
    const requestId = ++loadRequest.current;
    const actorId = currentActorId.current;
    const isCurrentLoad = () => requestId === loadRequest.current
      && currentMovieId.current === movieId && currentActorId.current === actorId;
    const confirmedFlags: Partial<typeof emptyMovieFlags> = {};
    flagChangesDuringLoad.current = confirmedFlags;
    setLoading(true);
    setLoadError(false);
    try {
      const details = await getMovieDetails(movieId);
      if (!isCurrentLoad()) return;
      const data = details.data;
      if (data?.id !== movieId || ![data.genres, data.actors, data.directors, data.producers,
        data.externalRatings, data.similarMovies, data.writers ?? []].every(Array.isArray)) {
        throw new Error("Missing or mismatched film details");
      }
      loadedMovieActor.current = actorId;
      // The response can predate a flag change confirmed during this request.
      setMovie({
        ...data,
        similarMovies: data.similarMovies.filter(item => item.id !== movieId),
        myFlags: Object.keys(confirmedFlags).length > 0
          ? { ...emptyMovieFlags, ...data.myFlags, ...confirmedFlags }
          : data.myFlags,
      });
    } catch {
      if (!isCurrentLoad()) return;
      if (loadedMovieActor.current !== actorId) setMovie(null);
      setLoadError(true);
    } finally {
      if (isCurrentLoad()) setLoading(false);
    }
  }, [lang, loadAttempt, movieId, validMovieId]);

  const loadReviews = useCallback(async () => {
    if (!validMovieId || currentMovieId.current !== movieId) return;
    const requestId = ++reviewsRequest.current;
    setReviewsLoading(true);
    setReviewsLoadError(false);
    try {
      const reviewPage = await getMovieReviews(movieId, reviewsPage);
      if (requestId !== reviewsRequest.current || currentMovieId.current !== movieId) return;
      if (isPageOutOfRange(reviewsPage, reviewPage.data.totalPages)) {
        setReviewsTotalPages(reviewPage.data.totalPages);
        changeReviewPage(getLastPageIndex(reviewPage.data.totalPages), false, true);
        return;
      }
      loadedReviewsPage.current = { movieId, page: reviewsPage };
      setReviews(reviewPage.data.content);
      setReviewsTotalPages(reviewPage.data.totalPages);
    } catch {
      if (requestId !== reviewsRequest.current || currentMovieId.current !== movieId) return;
      if (loadedReviewsPage.current?.movieId !== movieId || loadedReviewsPage.current.page !== reviewsPage) {
        loadedReviewsPage.current = null;
        setReviews([]);
        setReviewsTotalPages(0);
      }
      setReviewsLoadError(true);
    } finally { if (requestId === reviewsRequest.current && currentMovieId.current === movieId) setReviewsLoading(false); }
  }, [changeReviewPage, movieId, reviewsAttempt, reviewsPage, validMovieId]);

  const load = useCallback(async () => {
    await Promise.all([loadMovie(), loadReviews()]);
  }, [loadMovie, loadReviews]);

  const loadMyReview = useCallback(async () => {
    if (!validMovieId || currentMovieId.current !== movieId) return;
    const requestId = ++myReviewRequest.current;
    const actorId = user?.id ?? null;
    setMyReviewReady(false);
    setMyReviewError(false);
    try {
      const response = await getMyMovieReview(movieId);
      if (requestId !== myReviewRequest.current || currentMovieId.current !== movieId || currentActorId.current !== actorId) return;
      setMyReview(response.status === 204 ? null : response.data);
      setMyReviewError(false);
      setMyReviewReady(true);
    } catch {
      if (requestId === myReviewRequest.current && currentMovieId.current === movieId && currentActorId.current === actorId) {
        setMyReviewError(true);
        setMyReviewReady(true);
      }
    }
  }, [movieId, validMovieId, user?.id]);

  useEffect(() => {
    let current = true;
    const requestId = ++listsRequest.current;
    if (!isAuth || !validMovieId) {
      setLists([]);
      setListsLoading(false);
      setListsLoadError(false);
      return () => { current = false; };
    }

    setListsLoading(true);
    setListsLoadError(false);
    getUserLists()
      .then(({ data }) => { if (current && requestId === listsRequest.current) setLists(data); })
      .catch(() => {
        if (!current || requestId !== listsRequest.current) return;
        setLists([]);
        setListsLoadError(true);
      })
      .finally(() => { if (current && requestId === listsRequest.current) setListsLoading(false); });

    return () => { current = false; };
  }, [isAuth, listsAttempt, user?.id, validMovieId]);

  useEffect(() => {
    let current = true;
    const requestId = ++ratingRequest.current;
    if (!isAuth || !validMovieId) {
      setRating(0);
      setRatingLoading(false);
      setRatingLoadError(false);
      return () => { current = false; };
    }

    setRatingLoading(true);
    setRatingLoadError(false);
    getUserRating(movieId)
      .then(({ data }) => { if (current && requestId === ratingRequest.current) setRating(data?.rating ?? 0); })
      .catch(() => {
        if (!current || requestId !== ratingRequest.current) return;
        setRating(0);
        setRatingLoadError(true);
      })
      .finally(() => { if (current && requestId === ratingRequest.current) setRatingLoading(false); });

    return () => { current = false; };
  }, [isAuth, movieId, ratingAttempt, user?.id, validMovieId]);

  useEffect(() => {
    let current = true;
    const requestId = ++usageRequest.current;
    const actorId = user?.id ?? null;
    setContentUsage(null);
    if (!isAuth || actorId === null) return () => { current = false; };
    getMyContentUsage()
      .then(({ data }) => {
        if (current && requestId === usageRequest.current && currentActorId.current === actorId) setContentUsage(data);
      })
      .catch(() => {
        if (current && requestId === usageRequest.current && currentActorId.current === actorId) setContentUsage(null);
      });
    return () => { current = false; usageRequest.current += 1; };
  }, [isAuth, usageAttempt, user?.id]);

  useEffect(() => {
    if (validMovieId) void loadMovie();
    if (isAuth) {
      setMyReview(null);
      setMyReviewReady(false);
      setMyReviewError(false);
      void loadMyReview();
    } else {
      setMyReview(null);
    }
  }, [isAuth, loadMovie, loadMyReview, movieId, myReviewAttempt, validMovieId]);

  useEffect(() => {
    const pending = myReviewRetryFocus.current;
    if (!pending) return;
    const markManualNavigation = (event: KeyboardEvent) => {
      if (event.key === "Tab") pending.userTabbed = true;
    };
    document.addEventListener("keydown", markManualNavigation, true);
    if (!myReviewReady || pending.movieId !== movieId || pending.lang !== lang || !isAuth || pending.actorId !== currentActorId.current || pending.request !== myReviewRequest.current) {
      return () => document.removeEventListener("keydown", markManualNavigation, true);
    }
    const frame = window.requestAnimationFrame(() => {
      if (myReviewRetryFocus.current !== pending) return;
      myReviewRetryFocus.current = null;
      if (pending.movieId !== currentMovieId.current || pending.lang !== lang || pending.actorId !== currentActorId.current || pending.request !== myReviewRequest.current) return;
      if (pending.userTabbed) return;
      const active = document.activeElement;
      if (active !== document.body && active !== pending.origin) return;
      if (pending.fromRating) {
        const target = myReviewError ? "[data-rating-review-error] [data-retry-button]" : "[data-movie-rating-focus]";
        [...document.querySelectorAll<HTMLElement>(target)].find(element => !element.closest("[inert]") && element.getClientRects().length > 0)?.focus();
      } else if (myReviewError) {
        const message = t("loadMyReviewError");
        [...(reviewsSectionRef.current?.querySelectorAll<HTMLElement>("[role=alert]") ?? [])].find(alert => alert.textContent?.includes(message))?.querySelector<HTMLButtonElement>("[data-retry-button]:not(:disabled)")?.focus();
      } else reviewsSectionRef.current?.focus();
    });
    return () => {
      document.removeEventListener("keydown", markManualNavigation, true);
      window.cancelAnimationFrame(frame);
    };
  }, [isAuth, lang, movieId, myReviewAttempt, myReviewError, myReviewReady, myReview, user?.id]);

  useEffect(() => {
    if (validMovieId) void loadReviews();
    return () => { reviewsRequest.current += 1; };
  }, [loadReviews, validMovieId]);

  const startMutation = (kind: string) => {
    if (mutationBusy || currentMovieId.current !== movieId) return null;
    const requestId = ++mutationRequest.current;
    mutationActorId.current = currentActorId.current;
    setError("");
    setMessage("");
    setListFeedback(null);
    setReviewDeletionResult(null);
    setMutationBusy(kind);
    return requestId;
  };

  const isCurrentMutation = (requestId: number) =>
    requestId === mutationRequest.current && currentMovieId.current === movieId
      && mutationActorId.current === currentActorId.current;

  const setConfirmedReview = (review: MovieReview | null) => {
    myReviewRequest.current += 1;
    setMyReview(review);
    setMyReviewReady(true);
    setMyReviewError(false);
  };

  const toggle = async (kind: MovieFlag, enabled: boolean) => {
    const requestId = startMutation(kind);
    if (requestId === null) return;
    try {
      await (enabled ? clearMovieFlag(movieId, kind) : setMovieFlag(movieId, kind));
      if (!isCurrentMutation(requestId)) return;
      const flag = kind === "favorite" ? "favorites" : kind;
      flagChangesDuringLoad.current[flag] = !enabled;
      setMovie(current => current?.id === movieId
        ? { ...current, myFlags: { ...emptyMovieFlags, ...current.myFlags, [flag]: !enabled } }
        : current);
      setMessage(t("saved"));
    } catch {
      if (isCurrentMutation(requestId)) setError(t("changeListError"));
    } finally {
      if (isCurrentMutation(requestId)) setMutationBusy(null);
    }
  };

  const saveRating = async (value: number) => {
    if (!myReviewReady || myReviewError) return;
    const requestId = startMutation("rating");
    if (requestId === null) return;
    try {
      if (myReview) {
        const { data } = await updateReview(myReview.id, { rating: value });
        if (!isCurrentMutation(requestId)) return;
        setConfirmedReview(data?.id ? data : { ...myReview, rating: value });
      } else {
        await setMovieRating(movieId, value);
      }
      if (!isCurrentMutation(requestId)) return;
      setRating(value);
      setRatingLoadError(false);
      if (editingReview) setReviewRating(value);
      await loadMovie();
      if (!isCurrentMutation(requestId)) return;
      setError("");
    } catch {
      if (isCurrentMutation(requestId)) setError(t("saveRatingError"));
    } finally {
      if (isCurrentMutation(requestId)) setMutationBusy(null);
    }
  };

  const chosenReviewRating = reviewRating || (ratingLoading || ratingLoadError ? 0 : rating);
  const reviewSaving = mutationBusy === "review";

  const createReview = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutationBusy || currentMovieId.current !== movieId) return;
    const content = reviewText.trim();
    if (!content) return;
    if (!chosenReviewRating) return;
    const form = event.currentTarget;
    const wasEditing = editingReview;
    const requestId = startMutation("review");
    if (requestId === null) return;
    setReviewError("");
    try {
      const { data } = wasEditing && myReview
        ? await updateReview(myReview.id, { content, rating: chosenReviewRating,
          ...(usesHostedSupabaseAuth ? { replyPreference: reviewReplyPreference } : {}),
        })
        : await createMovieReview(movieId, content, chosenReviewRating, usesHostedSupabaseAuth ? reviewReplyPreference : undefined);
      if (!isCurrentMutation(requestId)) return;
      if (data?.id) setConfirmedReview(data);
      ratingRequest.current += 1;
      setRating(chosenReviewRating);
      setRatingLoading(false);
      setRatingLoadError(false);
      setReviewRating(0);
      setReviewText("");
      setReviewReplyPreference(null);
      savedReviewFocus.current = { movieId, actorId: currentActorId.current, form };
      setEditingReview(false);
      setReviewComposerOpen(false);
      if (!data?.publicationPending) setMessage(t(wasEditing ? "reviewUpdated" : "reviewPublished"));
      setError("");
      if (!wasEditing) setUsageAttempt(value => value + 1);
      await Promise.all([load(), data?.id ? null : loadMyReview()]);
      if (!isCurrentMutation(requestId)) return;
    } catch (cause) {
      if (isCurrentMutation(requestId)) {
        const duplicate = !wasEditing && isAxiosError(cause) && cause.response?.status === 409;
        const errorKey = wasEditing ? "updateReviewError" : duplicate ? "reviewAlreadyExists" : "createReviewError";
        setReviewError(t(getSitePolicyErrorKey(cause) ?? errorKey));
      }
    } finally {
      if (isCurrentMutation(requestId)) setMutationBusy(null);
    }
  };

  const activeReviewDeletion = isAuth && pendingReviewDeletion
    && pendingReviewDeletion.actorId === user?.id
    && pendingReviewDeletion.movieId === movieId
    && pendingReviewDeletion.reviewId === myReview?.id ? pendingReviewDeletion : null;

  const deleteReview = async (target: PendingReviewDeletion) => {
    if (target.actorId !== currentActorId.current || target.movieId !== currentMovieId.current || myReview?.id !== target.reviewId) return;
    const requestId = startMutation("delete-review");
    if (requestId === null) return;
    try {
      await deleteReviewRequest(target.reviewId);
      if (!isCurrentMutation(requestId)) return;
      setConfirmedReview(null);
      setReviews(current => current.filter(review => review.id !== target.reviewId));
      setEditingReview(false);
      setReviewComposerOpen(false);
      setReviewText("");
      setReviewReplyPreference(null);
      setReviewRating(0);
      setReviewDeletionResult({ deleted: true, target });
      setError("");
      await load();
      if (!isCurrentMutation(requestId)) return;
    } catch {
      if (isCurrentMutation(requestId)) setReviewDeletionResult({ deleted: false, target });
    } finally {
      if (isCurrentMutation(requestId)) setMutationBusy(null);
    }
  };

  const canDeleteRating = myReviewReady && !myReviewError && !myReview;
  const deleteRating = async () => {
    if (!canDeleteRating) return;
    const requestId = startMutation("delete-rating");
    if (requestId === null) return;
    try {
      await deleteMovieRating(movieId);
      if (!isCurrentMutation(requestId)) return;
      setRating(0);
      setRatingLoadError(false);
      setMessage(t("ratingDeleted"));
      setError("");
      await loadMovie();
      if (!isCurrentMutation(requestId)) return;
    } catch {
      if (isCurrentMutation(requestId)) setError(t("deleteRatingError"));
    } finally {
      if (isCurrentMutation(requestId)) setMutationBusy(null);
    }
  };

  const changeSelectedList = (value: string) => {
    setSelectedList(value);
    setListFeedback(null);
  };

  const addToList = async () => {
    const list = lists.find(item => String(item.id) === selectedList);
    if (!list || listsLoading || listsLoadError) return;
    const requestId = startMutation("list");
    if (requestId === null) return;
    try {
      await addMovieToList(list.id, movieId);
      if (!isCurrentMutation(requestId)) return;
      setListFeedback("added");
    } catch {
      if (isCurrentMutation(requestId)) setListFeedback("failed");
    } finally {
      if (isCurrentMutation(requestId)) setMutationBusy(null);
    }
  };

  const closeMobileActions = useCallback(() => {
    restoreDesktopActions.current = window.matchMedia("(min-width: 768px)").matches;
    setMobileActionOpen(false);
  }, []);

  useEffect(() => {
    if (mobileActionOpen || !restoreDesktopActions.current) return;
    restoreDesktopActions.current = false;
    // The mobile trigger disappears when the phone rotates to a wide viewport.
    if (document.activeElement === document.body) desktopActionsRef.current?.focus();
  }, [mobileActionOpen]);

  const focusReview = () => {
    const actorId = currentActorId.current;
    const origin = document.activeElement;
    setMobileActionOpen(false);
    setReviewComposerOpen(true);
    // Run after the sheet's focus-return cleanup so the destination keeps focus.
    window.requestAnimationFrame(() => {
      if (currentMovieId.current !== movieId || currentActorId.current !== actorId) return;
      const active = document.activeElement;
      if (active !== document.body && active !== origin && active !== mobileActionsButtonRef.current) return;
      const composer = document.getElementById("review-content");
      const destination = composer instanceof HTMLTextAreaElement && !composer.disabled
        ? composer : document.getElementById("reviews-title");
      destination?.focus({ preventScroll: true });
      destination?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  const cancelReview = () => {
    setEditingReview(false);
    setReviewComposerOpen(false);
    setReviewText("");
    setReviewReplyPreference(null);
    setReviewRating(0);
    setReviewError("");
    const actorId = currentActorId.current;
    const origin = document.activeElement;
    window.requestAnimationFrame(() => {
      if (currentMovieId.current !== movieId || currentActorId.current !== actorId) return;
      if (document.activeElement !== document.body && document.activeElement !== origin) return;
      const trigger = editingReview ? editReviewButtonRef.current
        : [openReviewButtonRef.current, mobileActionsButtonRef.current].find(button => button?.getClientRects().length);
      (trigger ?? document.getElementById("reviews-title"))?.focus();
    });
  };

  const shareMovie = useCallback(async () => {
    if (!movie || shareInProgress.current) return;
    shareInProgress.current = true;
    try {
      const result = await shareLink(editorialText(movie.title, t("untitledFilm")), window.location.href);
      if (result === "copied") setMessage(t("linkCopied"));
      if (result === "failed") setMessage(t("shareFailed"));
    } finally {
      shareInProgress.current = false;
    }
  }, [movie, t]);

  const otherReviews = reviews.filter(item => item.id !== myReview?.id);
  const signInInReviewHeading = !isAuth && !reviewsLoading && !reviewsLoadError && otherReviews.length > 0;
  const reviewSignInLink = !isAuth && !reviewsLoading && (
    <Link className={styles.reviewSignInLink} to={path("/login")} state={{ returnTo: `${pathname}${search}#reviews-title` }}>
      {t("signInToReview")}
    </Link>
  );
  const renderReviewCard = (item: MovieReview) => {
    const reviewerName = getUserName({ username: item.username }, t("someone"));
    const createdDate = new Date(item.createdAt);
    const reviewDate = Number.isNaN(createdDate.getTime())
      ? item.createdAt
      : new Intl.DateTimeFormat(lang === "uk" ? "uk-UA" : "en-US", { dateStyle: "medium" }).format(createdDate);
    return <article className={styles.review} key={item.id}>
      <h3 className={styles.desktopReviewTitle}><Link to={reviewLink(item.id)} state={reviewLinkState}>{reviewerName} · {item.rating ?? "—"}/5</Link></h3>
      <div className={styles.mobileReviewHeading}>
        <ResilientImage className={styles.mobileReviewAvatar} src={item.userAvatarUrl} alt="" aria-hidden="true" fallback={<span className={styles.mobileReviewAvatar} aria-hidden="true">{reviewerName.slice(0, 1).toLocaleUpperCase(lang === "uk" ? "uk-UA" : "en-US")}</span>} />
        <span className={styles.mobileReviewByline}><Link to={reviewLink(item.id)} state={reviewLinkState}>{reviewerName}</Link><time dateTime={item.createdAt}>{reviewDate}</time></span>
        <strong className={styles.mobileReviewRating}>{item.rating == null ? "—" : <><img src="/images/movie-star.png" width={8} height={8} alt="" aria-hidden="true" />{item.rating}</>}</strong>
      </div>
      <p>{item.content}</p><ReviewLikeButton reviewId={item.id} /><Comments reviewId={item.id} />
    </article>;
  };
  const backdrop = safeHttpUrl(movie?.backdropUrl);
  const heroImage = backdrop ? getTmdbPreviewBackdrop(backdrop, compactLayout ? 780 : 1280) : movie?.photoUrl;
  const trailerUrl = safeHttpUrl(movie?.trailerUrl);
  const imdbId = movie?.imdbId?.trim();
  // The Dune reference layout follows the film across catalogue imports.
  const isDune = movie?.tmdbId === 438631 || (!movie?.tmdbId && imdbId === "tt1160419");
  const imdbUrl = imdbRatingsUrl(imdbId);
  const imdbRatingsLink = imdbUrl ? (
    <a className={`${styles.textLink} ${styles.imdbRatingsLink}`} href={imdbUrl} target="_blank" rel="noopener noreferrer">
      {t("ratingsOnImdb")} <span aria-hidden="true">↗</span>
    </a>
  ) : null;
  const mobileCrew = movie ? [
    ...movie.directors.slice(0, 2).map(item => ({ id: `director-${item.id}`, personId: item.id, name: editorialText(item.name, t("unknownPerson")), photoUrl: item.photoUrl, type: "director" as const, role: t("personDirectorRole") })),
    ...movie.actors.slice(0, 7).map(item => ({ id: `actor-${item.id}`, personId: item.id, name: editorialText(item.name, t("unknownPerson")), photoUrl: item.photoUrl, type: "actor" as const, role: editorialText(item.characterName, t("actors")) })),
    ...(movie.writers ?? []).slice(0, 2).map(item => ({ id: `writer-${item.tmdbId}`, personId: item.tmdbId, name: editorialText(item.name, t("unknownPerson")), photoUrl: item.photoUrl, type: "writer" as const, role: t("writers") })),
    ...movie.producers.slice(0, 2).map(item => ({ id: `producer-${item.id}`, personId: item.id, name: editorialText(item.name, t("unknownPerson")), photoUrl: item.photoUrl, type: "producer" as const, role: t("personProducerRole") })),
  ] : [];
  const movieTitle = movie ? editorialText(movie.title, t("untitledFilm")) : t("untitledFilm");
  const storylineGenre = movie?.genres[0]?.name.trim();
  const discoveryGenreId = movie?.genres.find(({ tmdbId }) => tmdbId != null && Number.isSafeInteger(tmdbId) && tmdbId > 0)?.tmdbId;
  const movieYear = formatMovieYear(movie?.releaseDate, "");
  const documentTitle = movieYear ? `${movieTitle} (${movieYear})` : movieTitle;
  const pageBusy = (movie !== null && movie.id !== movieId) || loading || reviewsLoading || listsLoading || ratingLoading
    || (isAuth && !myReviewReady) || mutationBusy !== null;

  if (!validMovieId) return <main className={styles.state} aria-labelledby="movie-state-title" aria-busy={false}><h1 id="movie-state-title" className="srOnly">{t("films")}</h1><p role="alert">{t("invalidMovieId")}</p></main>;
  return <main ref={movieStateRef} className={styles.page} data-movie-id={movie?.id} data-film-layout={isDune ? "dune" : undefined} aria-labelledby={movie ? "movie-title" : "movie-state-title"} aria-busy={pageBusy}>
    <div className={styles.shell}>
      {!movie && <h1 id="movie-state-title" className="srOnly">{t("films")}</h1>}
      {(loadError || (!mobileActionOpen && (error || message))) && <div className={styles.pageFeedback}>
        {loadError && <RetryNotice className={styles.alert} message={t(movie ? "refreshMovieError" : "loadMovieError")} retryLabel={t("retry")} onRetry={retryMovieLoad} />}
        {loadError && !movie && hasContextualBack && <Link className={styles.stateBack} to={backPath} state={backState}><span aria-hidden="true">←</span> {t(backLabel)}</Link>}
        {!mobileActionOpen && error && <div className={styles.alert} role="alert">{error}</div>}
        {!mobileActionOpen && message && <div className={styles.status} role="status">{message}</div>}
      </div>}
      {loading && !movie && <><p className="srOnly" role="status">{t("loading")}</p>
        <div className={styles.hero} aria-hidden="true"><div className={styles.heroGrid}>
          <div className={styles.posterFrame}><div className={`${styles.poster} ${styles.skeleton}`} /></div>
          <div className={styles.heroCopy}><div className={styles.mobileTitleControls}><div className={styles.skeletonLine} /></div><div className={styles.skeletonTitle} /><div className={styles.skeletonLine} /><div className={styles.plot}>{[0, 1, 2, 3].map(item => <div className={styles.skeletonLine} key={item} />)}</div></div>
        </div></div>
      </>}
      {movie && <>
        <section className={styles.hero} aria-labelledby="movie-title">
          <ResilientImage className={styles.heroBackdrop} src={heroImage} alt="" aria-hidden="true" loading="eager" fallback={null} />
          <div className={`${styles.heroToolbar} ${hasContextualBack ? styles.contextReturnToolbar : ""}`}>
            <Link className={styles.heroToolbarButton} to={backPath} state={backState} aria-label={t(backLabel)}><img src="/images/help-icon-back.png" width={25} height={25} alt="" aria-hidden="true" /></Link>
            <span aria-hidden="true">{movieTitle}</span>
            {isAuth ? <button ref={mobileActionsButtonRef} className={styles.heroToolbarButton} type="button" aria-haspopup="dialog" aria-controls={mobileActionOpen ? "movie-action-sheet" : undefined} aria-expanded={mobileActionOpen} onClick={event => { event.currentTarget.focus(); setMobileActionOpen(true); }} aria-label={t("myActions")}><img src="/images/movie-more.png" width={25} height={25} alt="" aria-hidden="true" /></button> : <Link className={styles.heroToolbarButton} to={path("/search")} aria-label={t("globalSearch")}>⌕</Link>}
          </div>
          <div className={styles.heroGrid}>
            <div className={styles.posterFrame}>
              <ResilientImage className={styles.poster} src={movie.photoUrl} alt={`${t("poster")} ${movieTitle}`} fallback={<div className={styles.posterFallback} aria-hidden="true">{movieTitle.slice(0, 1)}</div>} />
              <div className={styles.posterTrailer}>{trailerUrl ? <a className={styles.textLink} href={trailerUrl} target="_blank" rel="noopener noreferrer">{t("watchTrailer")}</a> : <p>{t("trailerUnavailable")}</p>}</div>
            </div>
            <div className={styles.heroCopy}>
              <div className={styles.mobileTitleControls}>
                {movie.ageRating && <span className={styles.mobileAgeRating}>{movie.ageRating}</span>}
                {trailerUrl ? <a href={trailerUrl} target="_blank" rel="noopener noreferrer">{t("watchTrailer")}</a> : <span className={styles.mobileTrailerUnavailable}>{t("trailerUnavailable")}</span>}
              </div>
              <h1 id="movie-title" ref={movieTitleRef} tabIndex={-1} data-document-title={documentTitle}>{movieTitle}</h1>
              <ul className={styles.meta} aria-label={t("filmData")}>
                <li>{formatMovieYear(movie.releaseDate, t("unknownYear"))}</li>
                {movie.durationMinutes ? <li>{compactLayout ? formatMovieDuration(movie.durationMinutes, lang) : `${movie.durationMinutes} ${t("minutes")}`}</li> : null}
                {movie.ageRating ? <li className={styles.desktopMeta}>{movie.ageRating}</li> : null}
                {movie.rating != null ? <li className={`${styles.desktopMeta} ${styles.desktopRating}`}>★ {movie.rating}</li> : null}
              </ul>
              {movie.genres.length > 0 && <div className={styles.genres}>{movie.genres.map(item => <span key={item.id}>{localizeGenreName(item.name, lang)}</span>)}</div>}
              {movie.shortPlot && <p className={styles.plot}>{movie.shortPlot}</p>}
              <div className={styles.credits}>
                <p><strong>{t("directors")}:</strong> {movie.directors.length ? movie.directors.map(item => <Link key={item.id} {...creditLink("director", item.id)}>{editorialText(item.name, t("unknownPerson"))}</Link>).reduce<React.ReactNode[]>((all, node, index) => index ? [...all, ", ", node] : [node], []) : "—"}</p>
                <p><strong>{t("producers")}:</strong> {movie.producers.length ? movie.producers.map(item => <Link key={item.id} {...creditLink("producer", item.id)}>{editorialText(item.name, t("unknownPerson"))}</Link>).reduce<React.ReactNode[]>((all, node, index) => index ? [...all, ", ", node] : [node], []) : "—"}</p>
                {movie.writers?.length ? <p><strong>{t("writers")}:</strong> {movie.writers.map(item => <Link key={item.tmdbId} {...creditLink("writer", item.tmdbId)}>{editorialText(item.name, t("unknownPerson"))}</Link>).reduce<React.ReactNode[]>((all, node, index) => index ? [...all, ", ", node] : [node], [])}</p> : null}
                <p><strong>{t("actors")}:</strong> {movie.actors.length ? movie.actors.slice(0, 5).map(item => <Link key={item.id} {...creditLink("actor", item.id)}>{editorialText(item.name, t("unknownPerson"))}{item.characterName?.trim() ? ` (${item.characterName.trim()})` : ""}</Link>).reduce<React.ReactNode[]>((all, node, index) => index ? [...all, ", ", node] : [node], []) : "—"}</p>
              </div>
              <div className={styles.heroLinks}>
                <div>
                  <h2>{t("trailer")}</h2>
                  {trailerUrl ? <a className={styles.textLink} href={trailerUrl} target="_blank" rel="noopener noreferrer">{t("watchTrailer")}</a> : <p>{t("trailerUnavailable")}</p>}
                </div>
                {(movie.externalRatings.length > 0 || imdbRatingsLink) && <div className={styles.externalRatings} role="group" aria-label={t("ratings")}>
                  {movie.externalRatings.map(item => <span key={item.source}><strong>{item.source}</strong> {formatExternalRating(item.source, item.rating)}</span>)}
                  {imdbRatingsLink}
                </div>}
              </div>
            </div>
            {isAuth && <section ref={desktopActionsRef} tabIndex={-1} className={`${styles.actionSection} ${styles.heroActions}`} aria-label={t("myActions")}>
              <div className={styles.sectionHeading}><p className={styles.eyebrow}>{t("myActions")}</p><h2>{t("myActions")}</h2></div>
              <div className={styles.actionButtons}>
                <button className={`${styles.actionButton} ${movie.myFlags?.watched ? styles.actionButtonActive : ""}`} type="button" disabled={mutationBusy !== null} aria-busy={mutationBusy === "watched"} onClick={() => void toggle("watched", movie.myFlags?.watched ?? false)} aria-pressed={movie.myFlags?.watched ?? false}><i className="fa-solid fa-eye" aria-hidden="true" />{mutationBusy === "watched" ? t("loading") : t("watched")}</button>
                <button className={`${styles.actionButton} ${movie.myFlags?.favorites ? styles.actionButtonActive : ""}`} type="button" disabled={mutationBusy !== null} aria-busy={mutationBusy === "favorite"} onClick={() => void toggle("favorite", movie.myFlags?.favorites ?? false)} aria-pressed={movie.myFlags?.favorites ?? false}><i className="fa-solid fa-heart" aria-hidden="true" />{mutationBusy === "favorite" ? t("loading") : t("favorite")}</button>
                <button className={`${styles.actionButton} ${movie.myFlags?.watchlist ? styles.actionButtonActive : ""}`} type="button" disabled={mutationBusy !== null} aria-busy={mutationBusy === "watchlist"} onClick={() => void toggle("watchlist", movie.myFlags?.watchlist ?? false)} aria-pressed={movie.myFlags?.watchlist ?? false}><i className="fa-solid fa-bookmark" aria-hidden="true" />{mutationBusy === "watchlist" ? t("loading") : t("watchlist")}</button>
              </div>
              <div className={styles.ratingRow}>
                {ratingLoading || !myReviewReady ? <span className={styles.inlineStatus} role="status">{t("loading")}</span> : <span className={styles.ratingLabel}>{t("rate")}</span>}
                {ratingLoadError && <span className={styles.inlineError} role="alert" data-rating-error="true">{t("loadRatingsError")} <RetryButton label={t("retry")} onClick={retryMovieRating} /></span>}
                {myReviewError && <span className={styles.inlineError} role="alert" data-rating-review-error="true">{t("loadMyReviewError")} <RetryButton label={t("retry")} onClick={() => retryMyReview(true)} /></span>}
                <div className={styles.ratingButtons} role="group" aria-label={t("myRating")} data-movie-rating-focus="true" tabIndex={-1}>
                  {[1, 2, 3, 4, 5].map(value => <button className={rating === value ? styles.ratingActive : ""} key={value} type="button" disabled={mutationBusy !== null || ratingLoading || !myReviewReady || myReviewError} onClick={() => void saveRating(value)} aria-label={`${t("rateAs")} ${value}`} aria-pressed={rating === value}>★</button>)}
                </div>
                {rating > 0 && canDeleteRating && <button className={styles.textButton} type="button" disabled={mutationBusy !== null || ratingLoading} onClick={() => void deleteRating()}>{mutationBusy === "delete-rating" ? t("deleting") : t("deleteRating")}</button>}
              </div>
              <button className={styles.heroActionListToggle} type="button" aria-expanded={desktopListPickerOpen} aria-controls="desktop-movie-list-picker" disabled={mutationBusy === "list"} onClick={() => setDesktopListPickerOpen(value => !value)}>{t(desktopListPickerOpen ? "cancel" : "addToLists")}</button>
              <div id="desktop-movie-list-picker" className={styles.listPicker} hidden={!desktopListPickerOpen} data-movie-list-focus="true" tabIndex={-1} aria-label={t("addToList")}>
                {listsLoading && <><p className="srOnly" role="status">{t("loading")}</p><div className={styles.skeletonControl} aria-hidden="true" /></>}
                {listsLoadError && <RetryNotice className={styles.alert} message={t("loadListsError")} retryLabel={t("retry")} onRetry={retryMovieLists} />}
                {!listsLoading && !listsLoadError && lists.length === 0 && <p className={styles.empty}>{t("noLists")}</p>}
                {!listsLoading && !listsLoadError && lists.length > 0 && <>
                  <label htmlFor="movie-list">{t("addToList")}</label>
                  <select id="movie-list" value={selectedList} disabled={mutationBusy !== null} onChange={event => changeSelectedList(event.target.value)}><option value="">{t("chooseList")}</option>{lists.map(list => <option key={list.id} value={list.id}>{editorialText(list.name, t("lists"))}</option>)}</select>
                  <button className={styles.primaryButton} type="button" disabled={!selectedList} aria-disabled={mutationBusy !== null} aria-busy={mutationBusy === "list"} onClick={() => void addToList()}>{mutationBusy === "list" ? t("saving") : t("add")}</button>
                </>}
                {listFeedback === "added" && <p className={`${styles.status} ${styles.listFeedback}`} role="status">{t("filmAdded")}</p>}
                {listFeedback === "failed" && <p className={`${styles.alert} ${styles.listFeedback}`} role="alert">{t("addFilmError")}</p>}
              </div>
              <button ref={openReviewButtonRef} className={styles.heroActionReview} type="button" onClick={focusReview}>{t("review")}</button>
            </section>}
          </div>
        </section>
        <section className={`${styles.mobileDetailSection} ${styles.mobileRatingSummary}`} aria-labelledby="mobile-rating-title">
          <div className={styles.mobileSectionHeading}><h2 id="mobile-rating-title">{t("ratings")} &amp; {t("reviews")}</h2></div>
          <div className={styles.ratingSummaryRow}>
            <strong className={styles.movieRating}>{movie.rating != null ? <><img src="/images/movie-star.png" width={18} height={18} alt="" aria-hidden="true" />{movie.rating}</> : "—"}</strong>
            {movie.externalRatings.map(item => <span className={styles.externalRatingPill} key={item.source}><strong>{item.source}</strong> {formatExternalRating(item.source, item.rating)}</span>)}
            {imdbRatingsLink}
          </div>
        </section>
        <section className={styles.mobileDetailSection} aria-labelledby="mobile-crew-title">
          <div className={styles.mobileSectionHeading}><h2 id="mobile-crew-title">{t("castAndCrew")}</h2></div>
          {mobileCrew.length > 0 ? <div className={styles.crewRail} onFocus={revealFocusedRailCard}>
            {mobileCrew.map(item => <Link className={styles.crewCard} tabIndex={0} key={item.id} {...creditLink(item.type, item.personId)}>
              <span className={styles.crewAvatar} aria-hidden="true"><ResilientImage src={item.photoUrl} alt="" fallback={<span>{item.name.slice(0, 1).toUpperCase()}</span>} /></span>
              <strong>{item.name}</strong>
              <small>{item.role}</small>
            </Link>)}
          </div> : <p className={styles.empty}>{t("movieCrewUnavailable")}</p>}
        </section>
        {isAuth && <MovieActionSheet
          key={`${user?.id}:${movie.id}`}
          open={mobileActionOpen}
          movie={movie}
          rating={rating}
          ratingLoading={ratingLoading || !myReviewReady}
          ratingLoadError={ratingLoadError}
          mutationBusy={mutationBusy}
          error={error}
          message={message}
          lists={lists}
          listsLoading={listsLoading}
          listsLoadError={listsLoadError}
          selectedList={selectedList}
          listFeedback={listFeedback}
          onToggle={(kind, enabled) => void toggle(kind, enabled)}
          onSaveRating={value => void saveRating(value)}
          onRetryRating={retryMovieRating}
          onRetryReview={myReviewError ? () => retryMyReview(true) : undefined}
          onDeleteRating={canDeleteRating ? () => void deleteRating() : undefined}
          onSelectedListChange={changeSelectedList}
          onAddToList={() => void addToList()}
          onRetryLists={retryMovieLists}
          onReview={focusReview}
          onShare={() => void shareMovie()}
          onWatchedDateSaved={() => { setError(""); setMessage(t("watchedDateSaved")); void loadMovie(); }}
          onClose={closeMobileActions}
        />}
        <section ref={reviewsSectionRef} className={`${styles.section} ${styles.reviewsSection}`} data-reviews-expanded={showAllReviews} data-empty-reviews={!isAuth && !reviewsLoading && !reviewsLoadError && otherReviews.length === 0 ? "true" : undefined} aria-labelledby="reviews-title" aria-busy={reviewsLoading || (isAuth && !myReviewReady)} tabIndex={-1}>
          <div className={`${styles.sectionHeading}${signInInReviewHeading ? ` ${styles.reviewHeadingWithSignIn}` : ""}`}>
            <div><p className={styles.eyebrow}>{t("reviews")}</p><h2 id="reviews-title" tabIndex={-1}><span className={styles.desktopReviewTitle}>{t("reviews")}</span><span className={styles.mobileReviewTitle}>{t("recentReviews")}</span></h2></div>
            {signInInReviewHeading && reviewSignInLink}
          </div>
          {reviewDeletionResult?.deleted && <p className={styles.status} role="status">{t("reviewDeleted")}</p>}
          {reviewsLoading && <><p className="srOnly" role="status">{t("loading")}</p>{[0, 1].map(item => <div className={`${styles.review} ${styles.skeletonReview}`} aria-hidden="true" key={item}><div className={styles.skeletonLine} /><div className={styles.skeletonLine} /><div className={styles.skeletonLine} /></div>)}</>}
          {reviewsLoadError && <RetryNotice className={styles.alert} message={t("loadReviewsError")} retryLabel={t("retry")} onRetry={retryMovieReviews} />}
          {isAuth && myReview && <article className={`${styles.review} ${styles.myReview}`}>
            <h3 ref={myReviewHeadingRef} tabIndex={-1}>{t("yourReview")} · {myReview.rating ?? "—"}/5</h3>
            {myReview.publicationPending && <p role="status">{t("publicationPendingStatus")}</p>}
            {!editingReview && <><p><Link to={reviewLink(myReview.id)} state={reviewLinkState}>{myReview.content}</Link></p>
              <div className={styles.reviewActions}><button ref={editReviewButtonRef} type="button" disabled={mutationBusy !== null} onClick={() => {
                setReviewText(myReview.content);
                setReviewRating(myReview.rating ?? rating);
                setReviewReplyPreference(myReview.replyPreference ?? null);
                setEditingReview(true);
                focusReview();
              }}>{t("editReview")}</button>
                <button
                  type="button"
                  disabled={mutationBusy !== null && mutationBusy !== "delete-review"}
                  aria-disabled={mutationBusy === "delete-review" || undefined}
                  aria-describedby={reviewDeletionResult?.deleted === false ? "review-delete-error" : undefined}
                  onClick={event => {
                    if (user?.id == null || mutationBusy !== null) return;
                    setPendingReviewDeletion({ reviewId: myReview.id, movieId, actorId: user.id, trigger: event.currentTarget });
                  }}
                >{t(mutationBusy === "delete-review" ? "deleting" : "deleteReview")}</button></div>
              {reviewDeletionResult?.deleted === false && <p id="review-delete-error" className={styles.inlineError} role="alert">{t("deleteReviewError")}</p>}
              <ReviewLikeButton reviewId={myReview.id} />
              <Comments reviewId={myReview.id} />
            </>}
          </article>}
          {!reviewsLoading && !reviewsLoadError && otherReviews.length === 0 && !myReview && <p className={styles.empty}>{t("noReviews")}</p>}
          {!reviewsLoading && otherReviews.slice(0, 2).map(renderReviewCard)}
          {!reviewsLoading && (otherReviews.length > 2 || reviewsTotalPages > 1) && <>
            <button className={styles.allReviewsButton} type="button" aria-expanded={showAllReviews} aria-controls="additional-movie-reviews" onClick={() => changeReviewPage(reviewsPage, !showAllReviews, true)}>{t(showAllReviews ? "showFewerReviews" : "allReviews")}<span aria-hidden="true">{showAllReviews ? "‹" : "›"}</span></button>
            <div id="additional-movie-reviews" className={styles.additionalReviews}>{otherReviews.slice(2).map(renderReviewCard)}</div>
          </>}
          <Pagination className={styles.pagination} page={reviewsPage} totalPages={reviewsTotalPages} label={t("reviewsPagination")} busy={reviewsLoading} onPageChange={page => changeReviewPage(page, false)} />
          {isAuth && !myReviewReady && <p className={styles.loading} role="status">{t("loading")}</p>}
          {isAuth && myReviewError && <RetryNotice className={styles.alert} message={t("loadMyReviewError")} retryLabel={t("retry")} onRetry={() => retryMyReview(false)} />}
          {isAuth && myReviewReady && !myReviewError && (!myReview || editingReview) && (reviewComposerOpen || editingReview) && <form className={styles.reviewForm} onSubmit={createReview}>
            <label htmlFor="review-content">{t("yourReview")}</label>
            {!editingReview && contentUsage && <p className={styles.reviewQuota} role="status">{quotaText(t("monthlyReviewsUsage"), { used: contentUsage.reviewsUsed, limit: contentUsage.monthlyReviewLimit, remaining: contentUsage.reviewsRemaining })}</p>}
            <textarea id="review-content" required maxLength={5000} disabled={mutationBusy !== null} value={reviewText} onChange={event => setReviewText(event.target.value)} />
            {usesHostedSupabaseAuth && <ReplyPreferenceField
              key={`${user?.id}-${movieId}-${lang}`}
              className={styles.reviewReplyPreference}
              value={reviewReplyPreference}
              disabled={mutationBusy !== null}
              onChange={setReviewReplyPreference}
              onReset={() => setReviewReplyPreference(null)}
              hint={t("reviewRepliesHint")}
            />}
            <label htmlFor="review-rating">{t("myRating")}</label>
            <select id="review-rating" required disabled={mutationBusy !== null} value={chosenReviewRating || ""} onChange={event => setReviewRating(Number(event.target.value))}>
              <option value="" disabled>{t("reviewChooseRating")}</option>
              {[1, 2, 3, 4, 5].map(value => <option key={value} value={value}>{value}/5</option>)}
            </select>
            {reviewError && <p id="review-submit-error" className={styles.inlineError} role="alert">{reviewError}</p>}
            <div className={styles.reviewFormActions}>
              <button
                className={styles.primaryButton}
                type="submit"
                disabled={(mutationBusy !== null && !reviewSaving) || !reviewText.trim() || !chosenReviewRating}
                aria-disabled={reviewSaving || undefined}
                aria-busy={reviewSaving}
                aria-describedby={reviewError ? "review-submit-error" : undefined}
              >{t(reviewSaving ? "saving" : editingReview ? "saveReview" : "publishReview")}</button>
              <button type="button" disabled={mutationBusy !== null} onClick={cancelReview}>{t("cancel")}</button></div>
          </form>}
          {reviewSignInLink && !signInInReviewHeading && <p className={styles.signIn}>{reviewSignInLink}</p>}
        </section>
        <section className={`${styles.section} ${styles.similarSection}`} aria-labelledby="similar-title">
          <div className={styles.sectionHeading}><p className={styles.eyebrow}>{t("similarFilms")}</p><h2 id="similar-title" tabIndex={-1}>{t("similarFilms")}</h2></div>
          {movie.similarMovies.length === 0 ? <div>
            <p className={styles.empty}>{t("noSimilarFilms")}</p>
            <Link className={styles.similarDiscoveryLink} to={{
              pathname: path("/films"),
              search: discoveryGenreId ? `?tmdbGenreId=${discoveryGenreId}` : "",
              hash: "#tmdb-discovery-panel",
            }}>{t("tmdbDiscoverOpen")}</Link>
          </div> : <div className={styles.similarGrid} onFocus={revealFocusedRailCard}>{movie.similarMovies.map(item => {
            const similarTitle = editorialText(item.title, t("untitledFilm"));
            const anchor = `film-similar-${item.id}`;
            return <Link className={styles.similarCard} tabIndex={0} key={item.id} id={anchor} onClick={rememberResult({ anchor })}
              to={path(`/films/${item.id}`)} state={similarFilmLinkState} aria-label={similarTitle}>
              <span className={styles.similarPoster}><ResilientImage src={item.photoUrl} alt="" fallback={<span className={styles.similarFallback} aria-hidden="true">{similarTitle.slice(0, 1)}</span>} /></span>
              <span className={styles.similarTitle}>{similarTitle}</span>
              <span className={styles.similarMeta}>{formatMovieYear(item.releaseDate, t("unknownYear"))}{item.rating !== null ? ` · ★ ${item.rating}` : ""}</span>
            </Link>;
          })}</div>}
        </section>
        <section className={`${styles.section} ${styles.storylineSection}`} aria-labelledby="storyline-title">
          <div className={styles.sectionHeading}><h2 id="storyline-title">{t("storyline")}</h2></div>
          <div className={styles.storylineCard}>
            <div className={styles.storylineTitleRow}>
              <h3>{movieTitle}</h3>
              {isDune && <h4 className={styles.storylineDesktopCategory}>{t("overview")}</h4>}
              {storylineGenre && <h4 className={styles.storylineMobileCategory}>{localizeGenreName(storylineGenre, lang)}</h4>}
            </div>
            <p className={movie.shortPlot ? undefined : styles.empty}>{movie.shortPlot || t("movieStorylineUnavailable")}</p>
          </div>
        </section>
      </>}
      <ConfirmDialog open={activeReviewDeletion !== null} title={t("deleteReview")} description={t("deleteReviewConfirm")} cancelLabel={t("cancel")} confirmLabel={t("deleteReview")} trigger={activeReviewDeletion?.trigger ?? null} onCancel={() => setPendingReviewDeletion(null)} onConfirm={() => {
        setPendingReviewDeletion(null);
        if (activeReviewDeletion) void deleteReview(activeReviewDeletion);
      }} />
    </div>
  </main>;
}
