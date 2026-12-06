import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getPopularReviews, getRecentReviews, type RecentReview } from "../api/reviews.api";
import { getPopularReviewers, type PopularReviewer } from "../api/social.api";
import Pagination from "../components/Pagination";
import LanguageSwitchLink from "../components/LanguageSwitchLink";
import ResilientImage from "../components/ResilientImage";
import RetryNotice from "../components/RetryNotice";
import { useFilmResultReturn } from "../hooks/useFilmResultReturn";
import { editorialText, formatReviewDate, useLocale } from "../i18n";
import { getLastPageIndex, isPageOutOfRange } from "../utils/pagination";
import { getUserInitial, getUserName } from "../utils/userIdentity";
import styles from "./PopularReviews.module.css";

const PAGE_SIZE = 4;
const SORT_MENU_ID = "popular-reviews-sort-menu";
type SortMode = "popular" | "recent";
type SortPlacement = "toolbar" | "section";

function ReviewerAvatar({ reviewer, label }: { reviewer: PopularReviewer; label: string }) {
  const { path } = useLocale();
  return <Link className={styles.reviewerAvatar} to={path(`/users/${reviewer.id}`)} aria-label={label} title={label}>
    <ResilientImage src={reviewer.avatarUrl} alt="" fallback={<span aria-hidden="true">{getUserInitial(reviewer)}</span>} />
  </Link>;
}

function ReviewPoster({ review, label }: { review: RecentReview; label: string }) {
  const { path, t } = useLocale();
  const movieTitle = editorialText(review.movieTitle, t("untitledFilm"));
  return <Link className={styles.poster} to={path(`/films/${review.movieId}`)} aria-label={label}>
    <ResilientImage src={review.moviePhotoUrl} alt="" fallback={<span aria-hidden="true">{movieTitle.slice(0, 1).toUpperCase()}</span>} />
  </Link>;
}

export default function PopularReviews() {
  const { lang, path, t } = useLocale();
  const [reviewers, setReviewers] = useState<PopularReviewer[]>([]);
  const [reviewersLoading, setReviewersLoading] = useState(true);
  const [reviewersError, setReviewersError] = useState(false);
  const [reviewersRetry, setReviewersRetry] = useState(0);
  const [reviews, setReviews] = useState<RecentReview[]>([]);
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedPage = Number(searchParams.get("page") ?? 1);
  const reviewsPage = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage - 1 : 0;
  const sortMode: SortMode = searchParams.get("sort") === "recent" ? "recent" : "popular";
  const reviewLinkParams = new URLSearchParams({ from: "reviews" });
  if (sortMode === "recent") reviewLinkParams.set("sort", "recent");
  if (reviewsPage > 0) reviewLinkParams.set("page", String(reviewsPage + 1));
  const reviewerParams = new URLSearchParams({ from: "reviews" });
  if (sortMode === "recent") reviewerParams.set("returnSort", "recent");
  if (reviewsPage > 0) reviewerParams.set("returnPage", String(reviewsPage + 1));
  const [sortOpen, setSortOpen] = useState<{ placement: SortPlacement; trigger: HTMLButtonElement } | null>(null);
  const [reviewsTotalPages, setReviewsTotalPages] = useState(0);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [reviewsError, setReviewsError] = useState(false);
  const [reviewsRetry, setReviewsRetry] = useState(0);
  const { rememberResult } = useFilmResultReturn(!reviewsLoading && !reviewsError, "review-feed-result-");
  const reviewersSectionRef = useRef<HTMLElement>(null);
  const reviewsSectionRef = useRef<HTMLElement>(null);
  const sortMenuRef = useRef<HTMLDivElement>(null);
  const retryFocus = useRef<Partial<Record<"reviewers" | "reviews", { origin: HTMLElement; lang: string }>>>({});

  useEffect(() => {
    retryFocus.current = {};
  }, [lang]);

  useEffect(() => {
    const pending = retryFocus.current.reviewers;
    if (!pending || reviewersLoading) return;
    const frame = window.requestAnimationFrame(() => {
      if (retryFocus.current.reviewers !== pending) return;
      delete retryFocus.current.reviewers;
      if (pending.lang !== lang) return;
      const active = document.activeElement;
      if (active !== document.body && active !== pending.origin) return;
      if (reviewersError) reviewersSectionRef.current?.querySelector<HTMLButtonElement>("[data-retry-button]")?.focus();
      else reviewersSectionRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [lang, reviewersLoading, reviewersError, reviewers]);

  useEffect(() => {
    const pending = retryFocus.current.reviews;
    if (!pending || reviewsLoading) return;
    const frame = window.requestAnimationFrame(() => {
      if (retryFocus.current.reviews !== pending) return;
      delete retryFocus.current.reviews;
      if (pending.lang !== lang) return;
      const active = document.activeElement;
      if (active !== document.body && active !== pending.origin) return;
      if (reviewsError) reviewsSectionRef.current?.querySelector<HTMLButtonElement>("[data-retry-button]")?.focus();
      else reviewsSectionRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [lang, reviewsLoading, reviewsError, reviews]);

  const retrySection = (section: "reviewers" | "reviews") => {
    if (document.activeElement instanceof HTMLElement) retryFocus.current[section] = { origin: document.activeElement, lang };
    if (section === "reviewers") {
      setReviewersLoading(true);
      setReviewersError(false);
      setReviewersRetry(value => value + 1);
    } else {
      setReviewsLoading(true);
      setReviewsError(false);
      setReviewsRetry(value => value + 1);
    }
  };

  useEffect(() => {
    let current = true;
    setReviewersLoading(true);
    setReviewersError(false);
    getPopularReviewers(14)
      .then(({ data }) => { if (current) setReviewers(data); })
      .catch(() => {
        if (!current) return;
        setReviewers([]);
        setReviewersError(true);
      })
      .finally(() => { if (current) setReviewersLoading(false); });
    return () => { current = false; };
  }, [lang, reviewersRetry]);

  useEffect(() => {
    let current = true;
    setReviewsLoading(true);
    setReviewsError(false);
    (sortMode === "popular" ? getPopularReviews(reviewsPage, PAGE_SIZE) : getRecentReviews(reviewsPage, PAGE_SIZE))
      .then(({ data }) => {
        if (!current) return;
        if (isPageOutOfRange(reviewsPage, data.totalPages)) {
          setReviewsTotalPages(data.totalPages);
          setSearchParams(params => {
            const lastPage = getLastPageIndex(data.totalPages);
            if (lastPage > 0) params.set("page", String(lastPage + 1));
            else params.delete("page");
            return params;
          }, { replace: true });
          return;
        }
        setReviews(data.content);
        setReviewsTotalPages(data.totalPages);
      })
      .catch(() => {
        if (!current) return;
        setReviews([]);
        setReviewsTotalPages(0);
        setReviewsError(true);
      })
      .finally(() => { if (current) setReviewsLoading(false); });
    return () => { current = false; };
  }, [lang, reviewsPage, reviewsRetry, setSearchParams, sortMode]);

  useEffect(() => {
    if (!sortOpen) return;
    sortMenuRef.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
    const closeOnOutsidePress = (event: PointerEvent) => {
      if (event.target instanceof Node && !sortOpen.trigger.contains(event.target) && !sortMenuRef.current?.contains(event.target)) setSortOpen(null);
    };
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setSortOpen(null);
      sortOpen.trigger.focus();
    };
    document.addEventListener("pointerdown", closeOnOutsidePress);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePress);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [sortOpen]);

  const toggleSort = (placement: SortPlacement, trigger: HTMLButtonElement) => {
    setSortOpen(open => open?.placement === placement ? null : { placement, trigger });
  };

  const changeSort = (mode: SortMode) => {
    sortOpen?.trigger.focus();
    setSortOpen(null);
    if (mode === sortMode && reviewsPage === 0) return;
    setSearchParams(params => {
      if (mode === "recent") params.set("sort", "recent");
      else params.delete("sort");
      params.delete("page");
      return params;
    });
  };

  const changePage = (page: number) => {
    setSearchParams(params => {
      if (page > 0) params.set("page", String(page + 1));
      else params.delete("page");
      return params;
    });
  };

  const handleSortKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Tab") {
      sortOpen?.trigger.focus();
      setSortOpen(null);
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const options = Array.from(event.currentTarget.querySelectorAll("button"));
    const index = options.findIndex(option => option === document.activeElement);
    if (event.key === "Home") options[0]?.focus();
    else if (event.key === "End") options.at(-1)?.focus();
    else options[(index + (event.key === "ArrowDown" ? 1 : options.length - 1)) % options.length]?.focus();
  };

  const sortMenu = sortOpen && <div ref={sortMenuRef} id={SORT_MENU_ID} className={styles.sortMenu} role="menu" aria-label={t("sortBy")} onKeyDown={handleSortKeys}>
    <button type="button" role="menuitemradio" tabIndex={-1} aria-checked={sortMode === "popular"} onClick={() => changeSort("popular")}>{t("sortPopularReviews")}</button>
    <button type="button" role="menuitemradio" tabIndex={-1} aria-checked={sortMode === "recent"} onClick={() => changeSort("recent")}>{t("sortNewest")}</button>
  </div>;

  const pageBusy = reviewersLoading || reviewsLoading;

  return <main className={styles.page} data-popular-reviews aria-labelledby="popular-reviews-title" aria-busy={pageBusy}>
    <section className={styles.hero}>
      <div className={styles.toolbar}>
        <Link className={styles.toolbarButton} to={path("/home")} aria-label={t("home")}><span aria-hidden="true">←</span></Link>
        <h1 id="popular-reviews-title">{t("homePopularReviews")}</h1>
        <div className={styles.toolbarLanguage}><LanguageSwitchLink compact /></div>
        <div className={styles.toolbarSort}>
          <button className={`${styles.toolbarButton} ${styles.toolbarFilter}`} type="button" aria-label={t("sortReviews")} aria-haspopup="menu" aria-expanded={sortOpen?.placement === "toolbar"} aria-controls={sortOpen?.placement === "toolbar" ? SORT_MENU_ID : undefined} onClick={event => toggleSort("toolbar", event.currentTarget)}>
            <span className={styles.filterGlyph} aria-hidden="true"><i /><i /><i /></span>
          </button>
          {sortOpen?.placement === "toolbar" && sortMenu}
        </div>
      </div>
    </section>

    <div className={styles.shell}>
      <section ref={reviewersSectionRef} className={styles.reviewerSection} aria-labelledby="popular-reviewers-title" aria-busy={reviewersLoading} tabIndex={-1}>
        <div className={styles.sectionHeading}>
          <h2 id="popular-reviewers-title">{t("popularReviewers")}</h2>
          <Link className={styles.reviewerMore} to={{ pathname: path("/community/reviewers"), search: reviewerParams.toString() }} aria-label={`${t("homeMore")} ${t("popularReviewers")}`}>{t("homeMore")}</Link>
        </div>
        {reviewersLoading && <><p className="srOnly" role="status">{t("loading")}</p><div className={styles.reviewerRail} aria-hidden="true">{[0, 1, 2, 3, 4, 5, 6, 7].map(item => <div className={`${styles.reviewerAvatar} ${styles.skeleton}`} key={item} />)}</div></>}
        {reviewersError && <RetryNotice className={styles.status} message={t("loadCommunityError")} retryLabel={t("retry")} busy={reviewersLoading} onRetry={() => retrySection("reviewers")} />}
        {!reviewersLoading && !reviewersError && reviewers.length === 0 && <p className={styles.empty}>{t("noPopularReviewers")}</p>}
        {!reviewersLoading && !reviewersError && reviewers.length > 0 && <div className={styles.reviewerRail} role="group" aria-label={t("popularReviewers")}>
          {reviewers.map(reviewer => <ReviewerAvatar key={reviewer.id} reviewer={reviewer} label={getUserName(reviewer, t("someone"))} />)}
        </div>}
      </section>

      <section ref={reviewsSectionRef} className={styles.reviewsSection} aria-labelledby="reviews-title" aria-busy={reviewsLoading} tabIndex={-1}>
        <div className={styles.sectionHeading}>
          <h2 id="reviews-title">{t("homePopularReviews")}</h2>
          <div className={styles.sortControl}>
            <button className={styles.sortLabel} type="button" aria-haspopup="menu" aria-expanded={sortOpen?.placement === "section"} aria-controls={sortOpen?.placement === "section" ? SORT_MENU_ID : undefined} onClick={event => toggleSort("section", event.currentTarget)}>
              {t("sortBy")} {t(sortMode === "popular" ? "sortPopularReviews" : "sortNewest")} <span aria-hidden="true">⌄</span>
            </button>
            {sortOpen?.placement === "section" && sortMenu}
          </div>
        </div>
        {reviewsLoading && <><p className="srOnly" role="status">{t("loading")}</p><div className={styles.reviewList} aria-hidden="true">{[0, 1, 2, 3].map(item => <div className={styles.reviewCard} key={item}><div className={`${styles.poster} ${styles.skeleton}`} /><div className={styles.reviewCopy}><div className={styles.skeletonLine} /><div className={styles.skeletonLine} /><div className={styles.skeletonLine} /></div></div>)}</div></>}
        {reviewsError && <RetryNotice className={styles.status} message={t("loadReviewsError")} retryLabel={t("retry")} busy={reviewsLoading} onRetry={() => retrySection("reviews")} />}
        {!reviewsLoading && !reviewsError && reviews.length === 0 && <p className={styles.empty}>{t("noRecentReviews")}</p>}
        {!reviewsLoading && !reviewsError && reviews.length > 0 && <div className={styles.reviewList}>
          {reviews.map(review => {
            const movieTitle = editorialText(review.movieTitle, t("untitledFilm"));
            const anchor = `review-feed-result-${review.id}`;
            return <article className={styles.reviewCard} key={review.id}>
            <ReviewPoster review={review} label={`${t("poster")} ${movieTitle}`} />
            <div className={styles.reviewCopy}>
              <div className={styles.reviewHeader}>
                <div>
                  <h3><Link to={path(`/films/${review.movieId}`)}>{movieTitle}</Link> <strong role="img" aria-label={review.rating == null ? `${t("rating")}: —` : `${t("rating")}: ${review.rating}/5`}>{review.rating != null ? <><img src="/images/movie-star.png" width={14} height={14} alt="" aria-hidden="true" />{review.rating}</> : "—"}</strong></h3>
                  <p><Link to={path(`/users/${review.userId}`)}>{getUserName({ username: review.username }, t("someone"))}</Link> · <time dateTime={review.createdAt}>{formatReviewDate(review.createdAt, lang)}</time></p>
                </div>
              </div>
              <p className={styles.reviewText}><Link id={anchor} onClick={rememberResult({ anchor })} to={{ pathname: path(`/reviews/${review.id}`), search: reviewLinkParams.toString() }}>{review.content}</Link></p>
            </div>
          </article>;
          })}
        </div>}
        {!reviewsError && <Pagination className={styles.pagination} page={reviewsPage} totalPages={reviewsTotalPages} label={t("reviewsPagination")} busy={reviewsLoading} onPageChange={changePage} />}
      </section>
    </div>
  </main>;
}
