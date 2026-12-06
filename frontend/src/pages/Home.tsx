import { useCallback, useEffect, useRef, useState, type FocusEvent as ReactFocusEvent } from "react";
import { Link, useLocation } from "react-router-dom";
import ResilientImage from "../components/ResilientImage";
import ListPosterStack from "../components/ListPosterStack";
import { getPublicListFeed, type PublicList } from "../api/lists.api";
import { getPopularReviews, getRecentReviews, type RecentReview } from "../api/reviews.api";
import { searchMovies, type MovieCard } from "../api/search.api";
import { getFollowingActivity, getPopularReviewers, getRecentWatched, type Activity, type PopularReviewer, type RecentWatchedActivity } from "../api/social.api";
import { getPopularTags, type PopularTag } from "../api/tags.api";
import { getJournal, type JournalArticle } from "../api/journal.api";
import { getPublicWatchedFilmCount } from "../api/stats.api";
import RetryButton from "../components/RetryButton";
import RetryNotice from "../components/RetryNotice";
import { useAuth } from "../context/AuthContext";
import { useSiteConfig } from "../context/SiteConfigContext";
import { editorialText, formatCompactCount, formatDateTime, formatMovieCount, formatMovieYear, formatReviewCount, formatReviewDate, formatWatchedFilmCount, localizeActivityType, localizeJournalCategory, useLocale } from "../i18n";
import { getUserInitial, getUserName } from "../utils/userIdentity";
import styles from "./Home.module.css";

type HomeSection = "popular" | "newest" | "reviews" | "recentReviews" | "lists" | "reviewers" | "tags" | "recentWatched" | "followingActivity" | "journal";
type HomeSectionErrors = Partial<Record<HomeSection, true>>;
const HOME_GUEST_FEATURES = [
  ["homeGuestFeatureTrack", "/images/home-feature-eye.png"],
  ["homeGuestFeatureLike", "/images/home-feature-favorite.png"],
  ["homeGuestFeatureShare", "/images/home-feature-review.png"],
  ["homeGuestFeatureRate", "/images/home-feature-star.png"],
  ["homeGuestFeatureDiary", "/images/home-feature-diary.png"],
  ["homeGuestFeatureLists", "/images/home-feature-list.png"],
] as const;
const HOME_SECTIONS: readonly HomeSection[] = ["popular", "newest", "reviews", "recentReviews", "lists", "reviewers", "tags", "recentWatched", "followingActivity", "journal"];
const VIEWPORT_HOME_SECTIONS: readonly HomeSection[] = ["popular", "recentWatched"];
// Match the guest layouts in Home.module.css.
const guestFeedMediaQuery = "(767px < width < 1100px)";
const HOME_SECTION_LOADING: Record<HomeSection, boolean> = {
  popular: true,
  newest: true,
  reviews: true,
  recentReviews: true,
  lists: true,
  reviewers: true,
  tags: true,
  recentWatched: true,
  followingActivity: true,
  journal: true,
};

function hasPendingSectionLoads(loading: Record<HomeSection, boolean>, isAuth: boolean) {
  return HOME_SECTIONS.some(section => loading[section]
    && (section !== "recentReviews" || !isAuth)
    && (section !== "followingActivity" || isAuth));
}

function MovieRow({ movies }: { movies: MovieCard[] }) {
  const { path, t } = useLocale();
  return <div className={styles.movieRow}>
    {movies.map(movie => {
      const movieTitle = editorialText(movie.title, t("untitledFilm"));
      return <article className={`${styles.movieCard} rewindMotionSurface`} key={movie.id}>
        <Link to={path(`/films/${movie.id}`)} aria-label={movieTitle} title={movieTitle}>
          <ResilientImage src={movie.photoUrl} alt="" responsiveTmdbPoster sizes="(min-width: 1400px) 174px, (min-width: 768px) 21vw, 79px" fallback={<div className={styles.posterFallback} aria-hidden="true"><span>{movieTitle}</span></div>} />
          <h3>{movieTitle}</h3>
        </Link>
        <p>{formatMovieYear(movie.releaseDate, t("unknownYear"))}{movie.rating !== null && <> · ★ {movie.rating}{movie.ratingSource && ` ${movie.ratingSource}`}</>}</p>
      </article>;
    })}
  </div>;
}

function HomeLoading({ kind }: { kind: HomeSection | "recentNews" }) {
  const { t } = useLocale();
  const line = <span className={`${styles.skeletonLine} ${styles.skeleton}`} />;
  let content;
  if (kind === "popular" || kind === "newest") content = <div className={styles.movieRow}>{Array.from({ length: 6 }, (_, index) => <div className={styles.movieCard} key={index}><span className={`${styles.posterFallback} ${styles.skeleton}`} /></div>)}</div>;
  else if (kind === "recentReviews") content = <div className={styles.guestReviewPosters}>{Array.from({ length: 10 }, (_, index) => <span className={`${styles.skeletonRecentPoster} ${styles.skeleton}`} key={index} />)}</div>;
  else if (kind === "followingActivity") content = <div className={styles.followingActivity}>{Array.from({ length: 3 }, (_, index) => <div className={styles.followingActivityItem} key={index}><span className={`${styles.skeletonLine} ${styles.skeleton}`} /><span className={`${styles.skeletonLine} ${styles.skeleton}`} /></div>)}</div>;
  else if (kind === "reviews") content = <div className={styles.stack}>{Array.from({ length: 4 }, (_, index) => <div className={styles.reviewCard} key={index}><span className={`${styles.reviewPoster} ${styles.skeleton}`} /><div className={styles.reviewBody}>{line}{line}{line}{line}</div></div>)}</div>;
  else if (kind === "lists") content = <div className={styles.listCards}>{Array.from({ length: 3 }, (_, index) => <div className={styles.listCard} key={index}><span className={`${styles.skeletonListPoster} ${styles.skeleton}`} />{line}{line}</div>)}</div>;
  else if (kind === "reviewers") content = <div className={styles.stack}>{Array.from({ length: 3 }, (_, index) => <div className={styles.list} key={index}><span className={`${styles.homeReviewerAvatar} ${styles.skeleton}`} /><div className={styles.skeletonReviewerCopy}>{line}{line}</div></div>)}</div>;
  else if (kind === "journal" || kind === "recentNews") content = <div className={kind === "journal" ? styles.stack : styles.memberRecentNewsGrid}>{Array.from({ length: 3 }, (_, index) => <div className={kind === "journal" ? styles.journalCard : styles.memberRecentNewsCard} key={index}><span className={`${kind === "journal" ? styles.journalCoverLink : styles.memberRecentNewsCover} ${styles.skeleton}`} /><div className={styles.journalCopy}>{line}{line}{line}</div></div>)}</div>;
  else content = <div>{line}{line}</div>;
  return <div className={styles.loadingShape} role="status" aria-label={t("loadingHome")}><span className="srOnly">{t("loadingHome")}</span><div aria-hidden="true">{content}</div></div>;
}

export default function Home() {
  const { user } = useAuth();
  return <HomeContent key={user?.id ?? "guest"} />;
}

function HomeContent() {
  const { path, t, lang } = useLocale();
  const { isAuth, ready, user } = useAuth();
  const { config, loaded: siteConfigLoaded } = useSiteConfig();
  const journalEnabled = !siteConfigLoaded || config?.journalEnabled !== false;
  const location = useLocation();
  const [guestFeedsVisible, setGuestFeedsVisible] = useState(() => window.matchMedia(guestFeedMediaQuery).matches);
  const showViewportFeeds = isAuth || guestFeedsVisible;
  const accountDeleted = ready && !isAuth && location.state?.accountDeleted === true;
  const deletionNotice = useRef<HTMLParagraphElement>(null);
  const guestTitle = t("homeTitle");
  const guestTitleSentences = guestTitle.match(/[^.!?]+[.!?]+/g) ?? [guestTitle];
  const [popular, setPopular] = useState<MovieCard[]>([]);
  const [newest, setNewest] = useState<MovieCard[]>([]);
  const [reviews, setReviews] = useState<RecentReview[]>([]);
  const [recentReviews, setRecentReviews] = useState<RecentReview[]>([]);
  const [lists, setLists] = useState<PublicList[]>([]);
  const [reviewers, setReviewers] = useState<PopularReviewer[]>([]);
  const [tags, setTags] = useState<PopularTag[]>([]);
  const [recentWatched, setRecentWatched] = useState<RecentWatchedActivity[]>([]);
  const [followingActivity, setFollowingActivity] = useState<Activity[]>([]);
  const [journal, setJournal] = useState<JournalArticle[]>([]);
  const [publicWatchedFilmCount, setPublicWatchedFilmCount] = useState<number | null>(null);
  const [sectionLoading, setSectionLoading] = useState<Record<HomeSection, boolean>>(HOME_SECTION_LOADING);
  const [sectionErrors, setSectionErrors] = useState<HomeSectionErrors>({});
  const sectionAttempts = useRef<Record<HomeSection, number>>({ popular: 0, newest: 0, reviews: 0, recentReviews: 0, lists: 0, reviewers: 0, tags: 0, recentWatched: 0, followingActivity: 0, journal: 0 });
  const retryFocus = useRef<{ origin: HTMLElement; section: HomeSection | null; targetId: string; scope: string } | null>(null);
  const focusScope = `${location.key}:${lang}:${ready}:${isAuth ? user?.id : "guest"}`;
  const currentFocusScope = useRef(focusScope);
  currentFocusScope.current = focusScope;

  useEffect(() => {
    const media = window.matchMedia(guestFeedMediaQuery);
    const update = () => setGuestFeedsVisible(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!accountDeleted) return;
    const frame = window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: "instant" });
      deletionNotice.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [accountDeleted, location.key]);

  useEffect(() => {
    if (isAuth) {
      setPublicWatchedFilmCount(null);
      return;
    }
    let current = true;
    getPublicWatchedFilmCount().then(({ data }) => {
      if (current && Number.isSafeInteger(data.count) && data.count >= 0) setPublicWatchedFilmCount(data.count);
    }).catch(() => {
      if (current) setPublicWatchedFilmCount(null);
    });
    return () => { current = false; };
  }, [isAuth]);

  useEffect(() => {
    retryFocus.current = null;
    const clearMovedFocus = (event: FocusEvent) => {
      const pending = retryFocus.current;
      if (pending && event.target instanceof HTMLElement && event.target !== pending.origin && event.target !== document.body) {
        retryFocus.current = null;
      }
    };
    document.addEventListener("focusin", clearMovedFocus);
    return () => {
      retryFocus.current = null;
      document.removeEventListener("focusin", clearMovedFocus);
    };
  }, [focusScope]);

  const loadSection = useCallback((section: HomeSection) => {
    const attempt = ++sectionAttempts.current[section];
    const isCurrent = () => sectionAttempts.current[section] === attempt;
    setSectionLoading(value => ({ ...value, [section]: true }));
    setSectionErrors(value => { const next = { ...value }; delete next[section]; return next; });
    const run = <T,>(request: Promise<{ data: T }>, onSuccess: (data: T) => void) => {
      request.then(({ data }) => { if (isCurrent()) onSuccess(data); })
        .catch(() => { if (isCurrent()) setSectionErrors(value => ({ ...value, [section]: true })); })
        .finally(() => { if (isCurrent()) setSectionLoading(value => ({ ...value, [section]: false })); });
    };

    switch (section) {
      // Keep unrated catalogue films out of a community-popularity rail.
      case "popular": setPopular([]); run(searchMovies({ minRating: "1", sort: "rating_desc", page: 0, size: 6 }), data => setPopular(data.content)); break;
      case "newest": setNewest([]); run(searchMovies({ sort: "newest", page: 0, size: 6 }), data => setNewest(data.content)); break;
      case "reviews": setReviews([]); run(getPopularReviews(0, 4), data => setReviews(data.content)); break;
      case "recentReviews": setRecentReviews([]); run(getRecentReviews(0, 10), data => setRecentReviews(data.content)); break;
      case "lists": setLists([]); run(getPublicListFeed("popular", 0, undefined, 3), data => setLists(data.content)); break;
      case "reviewers": setReviewers([]); run(getPopularReviewers(), data => setReviewers(data)); break;
      case "tags": setTags([]); run(getPopularTags(12), data => setTags(data)); break;
      case "recentWatched": setRecentWatched([]); run(getRecentWatched(), data => setRecentWatched(data.content)); break;
      case "followingActivity": setFollowingActivity([]); run(getFollowingActivity(), data => setFollowingActivity(data.content)); break;
      case "journal": setJournal([]); run(getJournal(lang), data => setJournal(data.content.slice(0, 3))); break;
    }
  }, [lang]);

  const retrySection = (section: HomeSection | null, targetId = "home-title") => {
    const origin = document.activeElement;
    retryFocus.current = origin instanceof HTMLElement ? { origin, section, targetId, scope: focusScope } : null;
    (section ? [section] : HOME_SECTIONS.filter(item => (item !== "recentReviews" || !isAuth) && (item !== "followingActivity" || isAuth) && (item !== "journal" || journalEnabled) && (showViewportFeeds || !VIEWPORT_HOME_SECTIONS.includes(item)))).forEach(loadSection);
  };

  // Keep a section visible while it loads or when retry is available. Once an
  // empty feed loads successfully, omit it so Home contains only useful content.
  const showHomeSection = (section: HomeSection, itemCount: number) =>
    sectionLoading[section] || Boolean(sectionErrors[section]) || itemCount > 0;

  const keepGuestHeroVisibleOnFocus = (event: ReactFocusEvent<HTMLAnchorElement>) => {
    const action = event.currentTarget;
    if (!action.matches(":focus-visible")) return;
    requestAnimationFrame(() => {
      const heading = document.getElementById("home-title");
      if (!heading || document.activeElement !== action) return;
      const headerBottom = document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
      const bottomPadding = Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom) || 0;
      const headingOffset = heading.getBoundingClientRect().top - headerBottom - 12;
      const actionOffset = action.getBoundingClientRect().bottom - (window.innerHeight - bottomPadding);
      // Reveal the heading only as far as the focused link can stay above the dock.
      const scrollOffset = Math.max(actionOffset, Math.min(0, headingOffset));
      if (scrollOffset !== 0) window.scrollBy({ top: scrollOffset, behavior: "instant" });
    });
  };

  useEffect(() => {
    const pending = retryFocus.current;
    if (!pending || (pending.section ? sectionLoading[pending.section] : hasPendingSectionLoads(sectionLoading, isAuth))) return;
    const frame = requestAnimationFrame(() => {
      if (retryFocus.current !== pending || currentFocusScope.current !== pending.scope) return;
      retryFocus.current = null;
      if (pending.origin.isConnected || (document.activeElement !== document.body && document.activeElement !== null)) return;
      const sectionContainer = document.getElementById(pending.section ? pending.targetId : Object.keys(sectionErrors).length ? "home-retry-summary" : "home-title");
      const failed = pending.section ? Boolean(sectionErrors[pending.section]) : Object.keys(sectionErrors).length > 0;
      const container = sectionContainer ?? document.getElementById(failed && sectionErrors.newest ? "home-newest" : "home-title");
      if (failed) {
        container?.querySelector<HTMLButtonElement>("[data-retry-button]")?.focus();
        return;
      }
      const heading = pending.section ? container?.querySelector<HTMLElement>("h2") : null;
      const target = heading?.getClientRects().length ? heading : container;
      if (target?.getClientRects().length) target.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [sectionLoading, sectionErrors, focusScope, isAuth]);

  useEffect(() => {
    if (!journalEnabled) setSectionLoading(current => ({ ...current, journal: false }));
    const sections = HOME_SECTIONS.filter(section => !VIEWPORT_HOME_SECTIONS.includes(section)
      && (section !== "recentReviews" || !isAuth) && (section !== "followingActivity" || isAuth) && (section !== "journal" || journalEnabled));
    sections.forEach(loadSection);
    return () => { sections.forEach(section => { sectionAttempts.current[section] += 1; }); };
  }, [isAuth, journalEnabled, loadSection]);

  useEffect(() => {
    if (!showViewportFeeds) {
      setSectionLoading(current => ({ ...current, popular: false, recentWatched: false }));
      setSectionErrors(({ popular: _popular, recentWatched: _recentWatched, ...errors }) => errors);
      return;
    }
    VIEWPORT_HOME_SECTIONS.forEach(loadSection);
    return () => { VIEWPORT_HOME_SECTIONS.forEach(section => { sectionAttempts.current[section] += 1; }); };
  }, [showViewportFeeds, loadSection]);

  const journalSection = journalEnabled && showHomeSection("journal", journal.length) && <section id="home-journal" tabIndex={-1} className={`${styles.section} ${styles.journalSection}`} aria-busy={sectionLoading.journal}>
    <div className={`${styles.sectionHeading} ${!isAuth ? styles.guestNewsHeading : ""}`}><h2 tabIndex={-1}>{t(isAuth ? "homeLatestNews" : "homeRecentNews")}</h2><Link to={path("/journal")}>{t(isAuth ? "viewAll" : "homeMore")}</Link></div>
    {sectionLoading.journal ? <HomeLoading kind="journal" /> : sectionErrors.journal ? <RetryNotice className={styles.sectionStatus} message={t("loadHomeError")} retryLabel={t("retry")} role={null} onRetry={() => retrySection("journal", "home-journal")} /> : journal.length === 0 ? <p className={styles.journalEmptyStatus}>{t("noLatestJournal")}</p> : <div className={styles.stack}>{journal.map(article => {
      const title = editorialText(article.title, t("untitledArticle"));
      return <article className={styles.journalCard} key={article.id}>
        <Link className={styles.journalCoverLink} to={path(`/journal/${article.slug}`)} aria-label={title}>
          <ResilientImage className={styles.journalCover} src={article.coverUrl} alt="" loading="lazy" fallback={<span className={styles.journalCoverFallback} aria-hidden="true">{title.slice(0, 1).toUpperCase()}</span>} />
        </Link>
        <div className={styles.journalCopy}>
          <small>{localizeJournalCategory(article.category, t)}</small>
          <h3><Link to={path(`/journal/${article.slug}`)}>{title}</Link></h3>
          {article.excerpt && <p className={styles.preview}>{article.excerpt}</p>}
          <Link className={styles.journalReadMore} to={path(`/journal/${article.slug}`)} aria-label={`${t("readMore")}: ${title}`}>{t("readMore")}</Link>
        </div>
      </article>;
    })}</div>}
  </section>;

  const allSectionsLoading = hasPendingSectionLoads(sectionLoading, isAuth);
  const newestVisible = showHomeSection("newest", newest.length);
  const errorCount = Object.keys(sectionErrors).length;
  const newestOnlyGuestError = !isAuth && sectionErrors.newest && errorCount === 1;
  const retrySummary = errorCount > 0 && !newestOnlyGuestError
    ? <p id="home-retry-summary" className={styles.status} role="alert" tabIndex={-1}>{t("loadHomeError")} <RetryButton label={t("retry")} onClick={() => retrySection(null)} /></p>
    : null;

  return <main className={styles.page} aria-labelledby="home-title" data-document-title={t("homePageTitle")} data-member-home={isAuth ? "true" : undefined} aria-busy={allSectionsLoading}>
    {accountDeleted && <p ref={deletionNotice} className={styles.accountDeletionNotice} role="status" tabIndex={-1}>{t("accountDeletionComplete")}</p>}
    <section className={`${styles.hero} ${isAuth ? styles.memberHero : ""}`}>
      {!isAuth && <p className={styles.eyebrow}>{t("homeEyebrow")}</p>}
      <h1 id="home-title" tabIndex={-1} aria-label={isAuth ? t("homeWelcomeTitle") : guestTitle}>{isAuth ? t("homeWelcomeTitle") : guestTitleSentences.map(sentence => <span className={styles.heroTitleSentence} key={sentence}>{sentence}</span>)}</h1>
      <p>{t(isAuth ? "homeWelcomeSubtitle" : "homeSubtitle")}</p>
      {!isAuth && <div className={styles.actions} aria-hidden={!ready}>
        <Link className={styles.primary} to={path("/register")} tabIndex={ready ? 0 : -1} onFocus={keepGuestHeroVisibleOnFocus}>{t("getStarted")}</Link>
        <Link className={styles.secondary} to={path("/register")} tabIndex={ready ? 0 : -1}>{t("joinRewind")}</Link>
      </div>}
    </section>

    {allSectionsLoading && <p className="srOnly" role="status">{t("loadingHome")}</p>}
    {isAuth && retrySummary}
    <>
      {(newestVisible || !isAuth) && <section id="home-newest" tabIndex={-1} aria-labelledby="home-newest-heading" className={`${styles.section} ${styles.leadingSection} ${newestVisible ? "" : styles.guestNewestEmpty}`} aria-busy={sectionLoading.newest}>
        <div className={`${styles.sectionHeading} ${!isAuth ? styles.guestLeadingSectionHeading : ""}`}><h2 id="home-newest-heading" className={!isAuth ? "srOnly" : undefined} tabIndex={-1}>{t("homeNewOnRewind")}</h2><Link to={path("/films")}>{t(isAuth ? "homeYourActivity" : "viewAll")}</Link></div>
        {sectionLoading.newest ? <HomeLoading kind="newest" /> : sectionErrors.newest ? <RetryNotice className={styles.sectionStatus} message={t("loadHomeError")} retryLabel={t("retry")} role={newestOnlyGuestError ? "alert" : null} onRetry={() => retrySection("newest", "home-newest")} /> : newest.length === 0 ? <p>{t("noFilms")}</p> : <MovieRow movies={newest} />}
      </section>}
      {isAuth && showHomeSection("followingActivity", followingActivity.length) && <section id="home-following-activity" tabIndex={-1} className={styles.section} aria-labelledby="home-following-activity-heading" aria-busy={sectionLoading.followingActivity}>
        <div className={styles.sectionHeading}><h2 id="home-following-activity-heading" tabIndex={-1}>{t("homeFollowingActivity")}</h2><Link to={path("/community")}>{t("community")}</Link></div>
        {sectionLoading.followingActivity ? <HomeLoading kind="followingActivity" /> : sectionErrors.followingActivity ? <RetryNotice className={styles.sectionStatus} message={t("loadHomeError")} retryLabel={t("retry")} role={null} onRetry={() => retrySection("followingActivity", "home-following-activity")} /> : followingActivity.length === 0 ? <p className={styles.followingActivityEmpty}>{t("noFollowingActivity")} <Link to={path("/community")}>{t("community")}</Link></p> : <ul className={styles.followingActivity}>
          {followingActivity.map(item => {
            const target = item.movie
              ? { href: path(`/films/${item.movie.id}`), label: editorialText(item.movie.title, t("untitledFilm")) }
              : item.relatedUser
                ? { href: path(`/users/${item.relatedUser.id}`), label: getUserName(item.relatedUser, t("someone")) }
                : item.list
                  ? { href: path(`/lists/public/${item.list.id}`), label: editorialText(item.list.name, t("lists")) }
                  : null;
            return <li className={styles.followingActivityItem} key={item.id}>
              <p>{item.actor && <><Link to={path(`/users/${item.actor.id}`)}>{getUserName(item.actor, t("someone"))}</Link>{" "}</>}<span>{localizeActivityType(item.type, t)}</span>{target && <>{" "}<Link to={target.href}>{target.label}</Link></>}</p>
              <time dateTime={item.createdAt}>{formatDateTime(item.createdAt, lang)}</time>
            </li>;
          })}
        </ul>}
      </section>}
      {!isAuth && <section className={styles.guestExplainer} aria-label={t("homeGuestExplainerTitle")}>
        <h2>{t("homeGuestExplainerHeading")}</h2>
        <div className={styles.guestExplainerCard}>
          <img src="/images/home-feature-eye.png" alt="" aria-hidden="true" />
          <p>{t("homeGuestFeatureTrack")}</p>
        </div>
        <ul className={styles.guestFeatureGrid}>
          {HOME_GUEST_FEATURES.map(([key, icon]) => <li key={key}><img src={icon} alt="" aria-hidden="true" /><span>{t(key)}</span></li>)}
        </ul>
      </section>}
      {!isAuth && retrySummary}
      {!isAuth && (showHomeSection("recentReviews", recentReviews.length) || !sectionLoading.recentReviews) && <section id="home-guest-reviews" tabIndex={-1} className={styles.guestRecentReviews} aria-busy={sectionLoading.recentReviews}>
        <div className={`${styles.sectionHeading} ${styles.guestRecentHeading}`}>
          <h2 tabIndex={-1}>{t("homeJustReviewed")}</h2>
          {publicWatchedFilmCount !== null && <span className={styles.guestRecentCount}>{formatWatchedFilmCount(publicWatchedFilmCount, lang)}</span>}
        </div>
        {sectionLoading.recentReviews ? <HomeLoading kind="recentReviews" /> : sectionErrors.recentReviews ? <RetryNotice className={styles.sectionStatus} message={t("loadHomeError")} retryLabel={t("retry")} role={null} onRetry={() => retrySection("recentReviews", "home-guest-reviews")} /> : recentReviews.length === 0 ? <div className={styles.guestReviewPosters}><p className={styles.guestReviewEmpty}>{t("noRecentReviews")}</p></div> : <div className={styles.guestReviewPosters} role="group" aria-label={t("homeJustReviewed")}>{recentReviews.map(review => {
          const movieTitle = editorialText(review.movieTitle, t("untitledFilm"));
          return <Link key={review.id} to={path(`/reviews/${review.id}`)} aria-label={`${movieTitle} — ${t("homeJustReviewed")}`}>
            <ResilientImage src={review.moviePhotoUrl} alt="" loading="lazy" fallback={<span aria-hidden="true">{movieTitle.slice(0, 1)}</span>} />
          </Link>;
        })}</div>}
      </section>}
      {!isAuth && <div className={styles.guestPitch}>
        <div className={styles.guestPitchMobile}>
          <p>{t("homeGuestPitchLead")}</p>
          <p className={styles.guestPitchPrompt}>{t("homeGuestPitchPrompt")} <Link to={path("/register")}>{t("homeGuestPitchSignup")}</Link> {t("homeGuestPitchSuffix")}</p>
        </div>
        <div className={styles.guestPitchDesktop}>
          <p>{t("homeGuestPitchLead")}</p>
          <p>{t("homeGuestPitchPrompt")} <Link to={path("/register")}>{t("homeGuestPitchSignup")}</Link> {t("homeGuestPitchSuffix")}</p>
        </div>
      </div>}
      {showViewportFeeds && showHomeSection("popular", popular.length) && <section id="home-popular" tabIndex={-1} className={`${styles.section} ${styles.popularSection}`} aria-busy={sectionLoading.popular}>
        <div className={styles.sectionHeading}><h2 tabIndex={-1}>{t(isAuth ? "homePopularOnRewind" : "popularThisWeek")}</h2><Link to={path("/films?sort=rating_desc")}>{t("viewAll")}</Link></div>
        {sectionLoading.popular ? <HomeLoading kind="popular" /> : sectionErrors.popular ? <RetryNotice className={styles.sectionStatus} message={t("loadHomeError")} retryLabel={t("retry")} role={null} onRetry={() => retrySection("popular", "home-popular")} /> : popular.length === 0 ? <p>{t("noFilms")}</p> : <MovieRow movies={popular} />}
      </section>}
      {isAuth && journalSection}
      <section className={styles.grid}>
        {showHomeSection("reviews", reviews.length) && <div id="home-reviews" tabIndex={-1} className={`${styles.panel} ${styles.reviewsPanel} ${!isAuth ? styles.guestReviewPanel : ""}`} aria-busy={sectionLoading.reviews}>
          <div className={`${styles.sectionHeading} ${!isAuth ? styles.guestPopularReviewsHeading : ""}`}><h2 tabIndex={-1}>{t("homePopularReviewsThisWeek")}</h2><Link to={path("/reviews")}>{t(isAuth ? "viewAll" : "homeMore")}</Link></div>
          {sectionLoading.reviews ? <HomeLoading kind="reviews" /> : sectionErrors.reviews ? <RetryNotice className={styles.sectionStatus} message={t("loadHomeError")} retryLabel={t("retry")} role={null} onRetry={() => retrySection("reviews", "home-reviews")} /> : reviews.length === 0 ? <p>{t("noRecentReviews")}</p> : <div className={styles.stack}>{reviews.map(review => {
            const movieTitle = editorialText(review.movieTitle, t("untitledFilm"));
            return <article className={styles.reviewCard} key={review.id}>
                <Link className={styles.reviewPoster} to={path(`/films/${review.movieId}`)} aria-label={`${t("poster")} ${movieTitle}`}>
                  <ResilientImage src={review.moviePhotoUrl} alt="" fallback={<span aria-hidden="true">{movieTitle.slice(0, 1)}</span>} />
                </Link>
              <div className={styles.reviewBody}>
                <div className={styles.reviewHeading}>
                  <h3><Link to={path(`/films/${review.movieId}`)}>{movieTitle}</Link></h3>
                  {review.rating !== null && <span className={styles.reviewRating} aria-label={`${t("rating")}: ${review.rating}/5`}><span aria-hidden="true">★ </span>{review.rating.toFixed(1)}</span>}
                </div>
                <div className={styles.reviewIdentity}>
                  <Link to={path(`/users/${review.userId}`)}>
                    <ResilientImage className={styles.reviewAvatar} src={review.userAvatarUrl} alt="" fallback={<span className={styles.reviewAvatarFallback} aria-hidden="true">{getUserInitial({ username: review.username })}</span>} />
                    <span>{getUserName({ username: review.username }, t("someone"))}</span>
                  </Link>
                  <time dateTime={review.createdAt}>{formatReviewDate(review.createdAt, lang)}</time>
                </div>
                <p className={styles.reviewText}><Link to={path(`/reviews/${review.id}`)}>{review.content}</Link></p>
              </div>
            </article>;
          })}</div>}
        </div>}
        {showHomeSection("lists", lists.length) && <section id="home-lists" tabIndex={-1} className={`${styles.panel} ${styles.listsPanel}`} aria-labelledby="home-public-lists-heading" aria-busy={sectionLoading.lists}>
          <div className={`${styles.sectionHeading} ${!isAuth ? styles.guestPopularListsHeading : ""}`}><h2 id="home-public-lists-heading" tabIndex={-1}>{t("homePopularLists")}</h2><Link to={path("/lists/discover?feed=popular")}>{t(isAuth ? "viewAll" : "homeMore")}</Link></div>
          {sectionLoading.lists ? <HomeLoading kind="lists" /> : sectionErrors.lists ? <RetryNotice className={styles.sectionStatus} message={t("loadHomeError")} retryLabel={t("retry")} role={null} onRetry={() => retrySection("lists", "home-lists")} /> : lists.length === 0 ? <p>{t("noPublicLists")}</p> : <div className={styles.listCards} role="group" aria-label={t("popularLists")} tabIndex={0}>{lists.map(list => {
            const listName = editorialText(list.name, t("lists"));
            const ownerLink = <Link to={path(`/users/${list.ownerId}`)}>
              <ResilientImage className={styles.reviewAvatar} src={list.ownerAvatarUrl} alt="" fallback={<span className={styles.reviewAvatarFallback} aria-hidden="true">{getUserInitial({ username: list.ownerUsername })}</span>} />
              <span>{getUserName({ username: list.ownerUsername }, t("someone"))}</span>
            </Link>;
            return <article className={styles.listCard} key={list.id}>
              <Link className={styles.listPosterLink} to={path(`/lists/public/${list.id}`)} aria-label={listName}>
                <ListPosterStack movies={list.previewMovies ?? []} label={listName} fallbackTitle={t("untitledFilm")} layout="strip" />
              </Link>
              <h3><Link to={path(`/lists/public/${list.id}`)}>{listName}</Link></h3>
              {list.description && <p className={styles.preview}>{list.description}</p>}
              <small className={styles.listAuthor}>
                {isAuth ? <>{t("createdBy")} {ownerLink}</> : <>
                  <span className={styles.guestListAuthorPrefix}>{t("createdBy")}</span>{" "}{ownerLink}
                  {list.itemCount != null && <span className={styles.guestListMetric}>{formatMovieCount(list.itemCount, lang)}</span>}
                  {list.likeCount != null && <span className={`${styles.guestListMetric} ${styles.guestListLikeMetric}`} aria-label={`${formatCompactCount(list.likeCount, lang)} ${t("likes")}`}><i className="fa-regular fa-heart" aria-hidden="true" />{formatCompactCount(list.likeCount, lang)}</span>}
                </>}
              </small>
            </article>;
          })}</div>}
        </section>}
        {showHomeSection("reviewers", reviewers.length) && <div id="home-reviewers" tabIndex={-1} className={styles.panel} aria-busy={sectionLoading.reviewers}>
          <div className={`${styles.sectionHeading} ${!isAuth ? styles.guestReviewersHeading : ""}`}><h2 tabIndex={-1}>{t("popularReviewers")}</h2>{!isAuth && <Link to={path("/community/reviewers")}>{t("homeMore")}</Link>}</div>
          {sectionLoading.reviewers ? <HomeLoading kind="reviewers" /> : sectionErrors.reviewers ? <RetryNotice className={styles.sectionStatus} message={t("loadHomeError")} retryLabel={t("retry")} role={null} onRetry={() => retrySection("reviewers", "home-reviewers")} /> : reviewers.length === 0 ? <p>{t("noPopularReviewers")}</p> : <div className={styles.stack}>{reviewers.slice(0, isAuth ? reviewers.length : 3).map(reviewer => <article className={styles.list} key={reviewer.id}>
            <Link className={styles.homeReviewer} to={path(`/users/${reviewer.id}`)}>
              <ResilientImage className={styles.homeReviewerAvatar} src={reviewer.avatarUrl} alt="" fallback={<span className={styles.homeReviewerFallback} aria-hidden="true">{getUserInitial(reviewer)}</span>} />
              <span className={styles.homeReviewerCopy}><strong>{getUserName(reviewer, t("someone"))}</strong><small>{reviewer.watchedCount !== undefined && formatMovieCount(reviewer.watchedCount, lang)}{reviewer.reviewCount !== undefined && `, ${formatReviewCount(reviewer.reviewCount, lang)}`}</small></span>
            </Link>
            <small className={styles.homeReviewerLikes}>{t("likes")}: {reviewer.likes}</small>
          </article>)}</div>}
        </div>}
        {showHomeSection("tags", tags.length) && <div id="home-tags" tabIndex={-1} className={styles.panel} aria-busy={sectionLoading.tags}>
          <div className={styles.sectionHeading}><h2 tabIndex={-1}>{t("popularTags")}</h2><Link to={path("/lists/discover")}>{t("viewAll")}</Link></div>
          {sectionLoading.tags ? <HomeLoading kind="tags" /> : sectionErrors.tags ? <RetryNotice className={styles.sectionStatus} message={t("loadHomeError")} retryLabel={t("retry")} role={null} onRetry={() => retrySection("tags", "home-tags")} /> : tags.length === 0 ? <p>{t("noTags")}</p> : <p className={styles.tagCloud}>{tags.map(tag => <Link key={tag.id} to={path(`/lists/discover?tag=${encodeURIComponent(tag.slug)}`)}>#{tag.name}</Link>)}</p>}
        </div>}
      </section>
      {!isAuth && journalSection}
      {journalEnabled && isAuth && showHomeSection("journal", journal.length) && <section id="home-recent-news" tabIndex={-1} className={`${styles.section} ${styles.memberRecentNewsSection}`} aria-busy={sectionLoading.journal}>
        <div className={styles.sectionHeading}><h2 tabIndex={-1}>{t("homeRecentNews")}</h2><Link to={path("/journal")}>{t("homeMore")}</Link></div>
        {sectionLoading.journal ? <HomeLoading kind="recentNews" /> : sectionErrors.journal ? <RetryNotice className={styles.sectionStatus} message={t("loadHomeError")} retryLabel={t("retry")} role={null} onRetry={() => retrySection("journal", "home-recent-news")} /> : journal.length === 0 ? <p className={styles.memberRecentNewsEmpty}>{t("noLatestJournal")}</p> : <div className={styles.memberRecentNewsGrid}>
          {journal.slice(0, 3).map(article => {
            const title = editorialText(article.title, t("untitledArticle"));
            return <article className={styles.memberRecentNewsCard} key={article.id}>
              <Link className={styles.memberRecentNewsCover} to={path(`/journal/${article.slug}`)} aria-label={title}>
                <ResilientImage src={article.coverUrl} alt="" loading="lazy" fallback={<span aria-hidden="true">{title.slice(0, 1).toUpperCase()}</span>} />
              </Link>
              <div className={styles.memberRecentNewsCopy}>
                <h3><Link to={path(`/journal/${article.slug}`)}>{title}</Link></h3>
                {article.excerpt && <p>{article.excerpt}</p>}
              </div>
            </article>;
          })}
        </div>}
      </section>}
      {showViewportFeeds && showHomeSection("recentWatched", recentWatched.length) && <section id="home-recent-watched" tabIndex={-1} className={`${styles.section} ${styles.recentWatchedSection}`} aria-busy={sectionLoading.recentWatched}>
        <div className={styles.sectionHeading}><h2 tabIndex={-1}>{t("recentWatched")}</h2></div>
        {sectionLoading.recentWatched ? <HomeLoading kind="recentWatched" /> : sectionErrors.recentWatched ? <RetryNotice className={styles.sectionStatus} message={t("loadHomeError")} retryLabel={t("retry")} role={null} onRetry={() => retrySection("recentWatched", "home-recent-watched")} /> : recentWatched.length === 0 ? <p>{t("noRecentWatched")}</p> : <div className={styles.stack}>{recentWatched.map(item => {
          if (!item.movie) return null;
          const movieTitle = editorialText(item.movie.title, t("untitledFilm"));
          return <article className={styles.review} key={item.id}>
            <p><Link to={path(`/films/${item.movie.id}`)}>{movieTitle}</Link></p>
            {item.actor && <small><Link to={path(`/users/${item.actor.id}`)}>{getUserName(item.actor, t("someone"))}</Link> {t("activityWatched")}</small>}
          </article>;
        })}</div>}
      </section>}
    </>
  </main>;
}
