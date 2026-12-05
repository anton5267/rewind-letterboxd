import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { getPublicListFeed, type FeaturedListCategory, type PublicList } from "../api/lists.api";
import { getPopularTags, type PopularTag } from "../api/tags.api";
import ListPosterStack from "../components/ListPosterStack";
import ResilientImage from "../components/ResilientImage";
import TmdbFeaturedFallback from "../components/TmdbFeaturedFallback";
import Pagination from "../components/Pagination";
import RetryNotice from "../components/RetryNotice";
import { editorialText, formatCompactCount, formatMovieCount, useLocale } from "../i18n";
import { readFilmResultOrigin, useFilmResultReturn } from "../hooks/useFilmResultReturn";
import { getLastPageIndex, isPageOutOfRange } from "../utils/pagination";
import { toTagSlug } from "../utils/tagSlug";
import { getUserInitial, getUserName } from "../utils/userIdentity";
import styles from "./PublicLists.module.css";

type Feed = "recent" | "popular" | "recently-liked" | "team" | "featured";
type LandingFeed = "featured" | "popular" | "recentlyLiked" | "crew";
type PopularPageItem = number | "ellipsis";
const featuredCategoryGroups: { value: FeaturedListCategory; labelKey: "featuredCategoryRewindCommunity" | "featuredCategoryOtherTopFilmLists" | "featuredCategoryFilmmakerRecommendations" }[] = [
  { value: "REWIND_COMMUNITY", labelKey: "featuredCategoryRewindCommunity" },
  { value: "OTHER_TOP_FILM_LISTS", labelKey: "featuredCategoryOtherTopFilmLists" },
  { value: "FILMMAKER_RECOMMENDATIONS", labelKey: "featuredCategoryFilmmakerRecommendations" },
];

function getPopularPageItems(currentPage: number, totalPages: number): PopularPageItem[] {
  const pageIndices = [...new Set([0, 1, 2, currentPage - 1, currentPage, currentPage + 1, totalPages - 1])]
    .filter(index => index >= 0 && index < totalPages)
    .sort((a, b) => a - b);
  return pageIndices.flatMap((index, position) => {
    const previous = pageIndices[position - 1];
    return previous != null && index - previous > 1 ? ["ellipsis" as const, index] : [index];
  });
}

const landingFeedRequests: { key: LandingFeed; feed: Feed }[] = [
  { key: "featured", feed: "featured" },
  { key: "popular", feed: "popular" },
  { key: "recentlyLiked", feed: "recently-liked" },
  { key: "crew", feed: "team" },
];
const PUBLIC_LISTS_REQUEST_TIMEOUT_MS = 8_000;
const MAX_LIST_PAGE_NUMBER = 2_147_483_648; // The API accepts a zero-based 32-bit page index.

const createLandingLists = (): Record<LandingFeed, PublicList[]> => ({
  featured: [],
  popular: [],
  recentlyLiked: [],
  crew: [],
});

const createLandingErrors = (): Record<LandingFeed, boolean> => ({
  featured: false,
  popular: false,
  recentlyLiked: false,
  crew: false,
});

const createLandingLoading = (value = false): Record<LandingFeed, boolean> => ({
  featured: value,
  popular: value,
  recentlyLiked: value,
  crew: value,
});

const createLandingRequestIds = (): Record<LandingFeed, number> => ({
  featured: 0,
  popular: 0,
  recentlyLiked: 0,
  crew: 0,
});

export default function PublicLists() {
  const { path, t, lang } = useLocale();
  const location = useLocation();
  const globalSearch = typeof location.state?.globalSearch === "string" ? new URLSearchParams(location.state.globalSearch).toString() : "";
  const tagOrigin = readFilmResultOrigin(location.state?.globalSearchTagOrigin ?? location.state?.filmResultOrigin);
  const globalSearchTagOrigin = globalSearch && tagOrigin?.anchor.startsWith("global-search-tag-") ? tagOrigin : undefined;
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const rawTag = searchParams.get("tag") ?? "";
  const tag = rawTag ? toTagSlug(rawTag) : "";
  const filterLabel = rawTag.trim() || tag;
  const feedParam = searchParams.get("feed");
  const normalizeTaggedFeed = Boolean(tag && feedParam && feedParam !== "recent");
  const feed: Feed = !tag && (feedParam === "popular" || feedParam === "recently-liked" || feedParam === "team" || feedParam === "featured") ? feedParam : "recent";
  const isLanding = !feedParam && !tag;
  const isTagged = Boolean(tag);
  const isFeedView = !isLanding && !isTagged;
  const isCompactFeed = feed === "popular" || feed === "recently-liked";
  const [mobileViewport, setMobileViewport] = useState(() => window.matchMedia("(max-width: 767px)").matches);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => setMobileViewport(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const pageSize = isTagged ? (mobileViewport ? 3 : 4) : feed === "popular" ? 4 : 12;
  const [lists, setLists] = useState<PublicList[]>([]);
  const [tags, setTags] = useState<PopularTag[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [tagsLoading, setTagsLoading] = useState(true);
  const [tagsError, setTagsError] = useState(false);
  const [tagsAttempt, setTagsAttempt] = useState(0);
  const requestedPage = Number(searchParams.get("page"));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 && requestedPage <= MAX_LIST_PAGE_NUMBER
    ? requestedPage - 1
    : 0;
  const discoveryReturn = {
    publicListsSearch: location.search,
    publicListsHash: location.hash,
    publicListsSearchOrigin: globalSearch,
    publicListsSearchTagOrigin: globalSearchTagOrigin,
  };
  const goToPage = useCallback((nextPage: number, replace = false) => {
    if (nextPage === page) return;
    const next = new URLSearchParams(searchParams);
    if (nextPage === 0) next.delete("page");
    else next.set("page", String(nextPage + 1));
    navigate({ search: next.toString(), hash: location.hash }, { replace, state: location.state });
  }, [page, searchParams, navigate, location.hash, location.state]);
  const [totalPages, setTotalPages] = useState(0);
  const [loadedFeedRequestKey, setLoadedFeedRequestKey] = useState<string | null>(null);
  const currentFeedRequestKey = JSON.stringify([feed, tag, page, pageSize, lang, location.key]);
  const renderedFeaturedGroups = featuredCategoryGroups
    .map(group => ({ ...group, lists: lists.filter(list => list.featuredCategory === group.value) }))
    .filter(group => loading || error || group.lists.length > 0);
  const showTmdbFeaturedFallback = !loading && !error && loadedFeedRequestKey === currentFeedRequestKey && lists.length === 0;
  const [landingLists, setLandingLists] = useState<Record<LandingFeed, PublicList[]>>(createLandingLists);
  const [landingErrors, setLandingErrors] = useState<Record<LandingFeed, boolean>>(createLandingErrors);
  const [landingLoading, setLandingLoading] = useState<Record<LandingFeed, boolean>>(() => createLandingLoading(isLanding));
  const anyLandingLoading = Object.values(landingLoading).some(Boolean);
  const { resultLink } = useFilmResultReturn(
    isLanding ? !anyLandingLoading : !loading && !error && loadedFeedRequestKey === currentFeedRequestKey,
    "public-list-card-",
  );
  const landingActive = useRef(false);
  const landingRequestIds = useRef<Record<LandingFeed, number>>(createLandingRequestIds());
  const featuredResultsRef = useRef<HTMLDivElement>(null);
  const retryFocus = useRef<{ origin: Element | null; target: string; key: LandingFeed | "tags" | "feed"; route: string } | null>(null);

  const rememberRetryFocus = (target: string, key: LandingFeed | "tags" | "feed") => {
    retryFocus.current = { origin: document.activeElement, target, key, route: location.pathname + location.search };
  };

  useEffect(() => {
    const pending = retryFocus.current;
    if (!pending) return;
    const busy = pending.key === "tags" ? tagsLoading : pending.key === "feed" ? loading : landingLoading[pending.key];
    if (busy) return;
    const frame = window.requestAnimationFrame(() => {
      if (retryFocus.current !== pending) return;
      retryFocus.current = null;
      if (pending.route !== location.pathname + location.search) return;
      if (document.activeElement === document.body || document.activeElement === pending.origin) {
        const failed = pending.key === "tags" ? tagsError : pending.key === "feed" ? error : landingErrors[pending.key];
        const target = document.getElementById(pending.target)
          ?? (pending.key === "feed" ? featuredResultsRef.current?.querySelector("h2") : null);
        if (failed) target?.closest("section")?.querySelector<HTMLButtonElement>("[data-retry-button]")?.focus();
        else if (target?.isConnected) target.focus();
        else document.getElementById("public-lists-title")?.focus();
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [loading, error, tagsLoading, tagsError, landingLoading, landingErrors, location.pathname, location.search]);

  useEffect(() => {
    if (!normalizeTaggedFeed) return;
    const normalized = new URLSearchParams(searchParams);
    normalized.set("feed", "recent");
    navigate({ search: `?${normalized.toString()}`, hash: location.hash }, { replace: true, state: location.state });
  }, [normalizeTaggedFeed, searchParams, navigate, location.hash, location.state]);

  const loadLandingFeed = useCallback((key: LandingFeed) => {
    const request = landingFeedRequests.find(item => item.key === key);
    if (!request) return;

    const requestId = landingRequestIds.current[key] + 1;
    landingRequestIds.current[key] = requestId;
    setLandingLoading(value => ({ ...value, [key]: true }));
    setLandingErrors(value => ({ ...value, [key]: false }));

    getPublicListFeed(request.feed, 0, undefined, 6, { timeout: PUBLIC_LISTS_REQUEST_TIMEOUT_MS })
      .then(({ data }) => {
        if (!landingActive.current || landingRequestIds.current[key] !== requestId) return;
        setLandingLists(value => ({ ...value, [key]: data.content }));
      })
      .catch(() => {
        if (!landingActive.current || landingRequestIds.current[key] !== requestId) return;
        setLandingErrors(value => ({ ...value, [key]: true }));
      })
      .finally(() => {
        if (!landingActive.current || landingRequestIds.current[key] !== requestId) return;
        setLandingLoading(value => ({ ...value, [key]: false }));
      });
  }, []);

  const loadInitialLandingFeeds = useCallback(() => {
    const requestIds = Object.fromEntries(landingFeedRequests.map(({ key }) => {
      const requestId = landingRequestIds.current[key] + 1;
      landingRequestIds.current[key] = requestId;
      return [key, requestId];
    })) as Record<LandingFeed, number>;
    const results = landingFeedRequests.map(async ({ key, feed }) => {
      try {
        const { data } = await getPublicListFeed(feed, 0, undefined, 6, { timeout: PUBLIC_LISTS_REQUEST_TIMEOUT_MS });
        const result = { lists: data.content, error: false };
        if (landingActive.current && landingRequestIds.current[key] === requestIds[key]) {
          setLandingLists(value => ({ ...value, [key]: result.lists }));
          setLandingErrors(value => ({ ...value, [key]: false }));
          if (result.lists.length > 0) setLandingLoading(value => ({ ...value, [key]: false }));
        }
        return [key, result] as const;
      } catch {
        const result = { lists: [] as PublicList[], error: true };
        if (landingActive.current && landingRequestIds.current[key] === requestIds[key]) {
          setLandingErrors(value => ({ ...value, [key]: true }));
          setLandingLoading(value => ({ ...value, [key]: false }));
        }
        return [key, result] as const;
      }
    });

    void Promise.all(results).then(settled => {
      if (!landingActive.current) return;
      const currentResults = settled.filter(([key]) => landingRequestIds.current[key] === requestIds[key]);
      if (currentResults.length === 0) return;
      setLandingLists(value => ({ ...value, ...Object.fromEntries(currentResults.map(([key, result]) => [key, result.lists])) }));
      setLandingErrors(value => ({ ...value, ...Object.fromEntries(currentResults.map(([key, result]) => [key, result.error])) }));
      setLandingLoading(value => ({ ...value, ...Object.fromEntries(currentResults.map(([key]) => [key, false])) }));
    });
  }, []);

  useEffect(() => {
    if (isLanding) {
      setLoading(false);
      setError(false);
      setLists([]);
      setTotalPages(0);
      setLoadedFeedRequestKey(null);
      return;
    }
    if (normalizeTaggedFeed) return;
    let current = true;
    setLoading(true);
    setError(false);
    setLists([]);
    setTotalPages(0);
    setLoadedFeedRequestKey(null);
    getPublicListFeed(feed, page, tag, pageSize, { timeout: PUBLIC_LISTS_REQUEST_TIMEOUT_MS })
      .then(({ data }) => {
        if (!current) return;
        if (isPageOutOfRange(page, data.totalPages)) {
          goToPage(getLastPageIndex(data.totalPages), true);
          return;
        }
        setLists(data.content);
        setTotalPages(data.totalPages);
        setLoadedFeedRequestKey(currentFeedRequestKey);
      })
      .catch(() => {
        if (!current) return;
        setError(true);
        setTotalPages(0);
      })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [isLanding, normalizeTaggedFeed, tag, feed, lang, page, pageSize, attempt, currentFeedRequestKey, goToPage]);

  useEffect(() => {
    if (!isLanding) {
      landingActive.current = false;
      setLandingLoading(createLandingLoading());
      return;
    }

    landingActive.current = true;
    setLandingLists(createLandingLists());
    setLandingErrors(createLandingErrors());
    setLandingLoading(createLandingLoading(true));
    void loadInitialLandingFeeds();
    return () => { landingActive.current = false; };
  }, [isLanding, lang, loadInitialLandingFeeds]);

  useEffect(() => {
    let current = true;
    setTagsLoading(true);
    setTagsError(false);
    setTags([]);
    getPopularTags(30, { timeout: PUBLIC_LISTS_REQUEST_TIMEOUT_MS })
      .then(({ data }) => { if (current) setTags(data); })
      .catch(() => { if (current) setTagsError(true); })
      .finally(() => { if (current) setTagsLoading(false); });
    return () => { current = false; };
  }, [lang, tagsAttempt]);

  const feedLinks: { value: Feed; label: string }[] = [
    { value: "recent", label: t("listFeedRecent") },
    { value: "popular", label: t("listFeedPopular") },
    { value: "recently-liked", label: t("listFeedRecentlyLiked") },
    { value: "featured", label: t("featuredLists") },
    { value: "team", label: t("listFeedTeam") },
  ];

  const landingSections: { key: LandingFeed; feed: Feed; label: string }[] = [
    { key: "featured", feed: "featured", label: t("featuredLists") },
    { key: "popular", feed: "popular", label: t("popularThisWeek") },
    { key: "recentlyLiked", feed: "recently-liked", label: t("listFeedRecentlyLiked") },
    { key: "crew", feed: "team", label: t("listFeedTeamSection") },
  ];

  const feedHeroTitle = feed === "featured"
    ? t("featuredListsHeroTitle")
    : feed === "team"
      ? t("listFeedTeamSection")
    : feed === "popular"
      ? t("popularListsTitle")
      : feed === "recently-liked"
        ? t("recentlyLikedListsTitle")
        : t("recentListsTitle");
  const feedHeroIntro = feed === "featured"
    ? t("featuredListsHeroIntro")
    : feed === "team"
      ? t("crewListsIntro")
    : feed === "popular"
      ? t("popularListsIntro")
      : feed === "recently-liked"
        ? t("recentlyLikedListsIntro")
        : t("recentListsIntro");
  const feedSectionHeading = feed === "featured"
    ? t("featuredLists")
    : feed === "team"
      ? t("listFeedTeamSection")
    : feed === "popular"
      ? t("popularListsTitle")
      : feed === "recently-liked"
        ? t("recentlyLikedListsTitle")
        : t("recentListsTitle");

  const renderListCard = (list: PublicList, variant: "feed" | "rail" | "liked" | "tagged", cardFeed = feed) => {
    const listName = editorialText(list.name, t("lists"));
    const listPath = path(`/lists/public/${list.id}`);
    const posterAnchor = `public-list-card-${cardFeed}-poster-${list.id}`;
    const titleAnchor = `public-list-card-${cardFeed}-title-${list.id}`;
    const compact = variant === "feed" && isCompactFeed;
    const featured = variant === "feed" && feed === "featured";
    const tagged = variant === "tagged";
    const landing = variant === "rail" || variant === "liked";
    const popularFeedCard = variant === "feed" && feed === "popular";
    const cardClass = `${tagged ? styles.taggedCard : landing ? `${styles.card} ${styles.railCard}${variant === "liked" ? ` ${styles.likedCard}` : ""}` : compact ? `${styles.featuredCard}${popularFeedCard ? ` ${styles.popularFeedCard}` : ""}` : `${styles.card}${popularFeedCard ? ` ${styles.popularFeedCard}` : ""}`} rewindMotionSurface`;
    const posterClass = tagged ? styles.taggedPosterLink : landing ? `${styles.posterLink} ${styles.railPosterLink}` : compact ? styles.featuredPosterLink : styles.posterLink;
    return <article className={cardClass} key={list.id}>
      <Link id={posterAnchor} className={posterClass} to={listPath} {...resultLink({ anchor: posterAnchor }, discoveryReturn)} aria-label={listName}>
        <ListPosterStack movies={list.previewMovies ?? []} label={listName} fallbackTitle={t("untitledFilm")} size={compact ? "featured" : "compact"} layout={landing || compact || tagged || featured ? "catalog" : "fan"} />
      </Link>
      <div className={styles.cardBody}>
        <h2><Link id={titleAnchor} to={listPath} {...resultLink({ anchor: titleAnchor }, discoveryReturn)}>{listName}</Link>{tagged && list.itemCount != null && <span className={styles.taggedCount}>{formatMovieCount(list.itemCount, lang)}</span>}{popularFeedCard && list.itemCount != null && <span className={styles.feedCount}>{formatMovieCount(list.itemCount, lang)}</span>}{variant === "liked" && list.itemCount != null && <span className={styles.landingCount}>{formatMovieCount(list.itemCount, lang)}</span>}</h2>
        {feed === "featured" && <p className={styles.featuredCreator}>
          <span className={styles.featuredAvatar} aria-hidden="true">
            <ResilientImage src={list.ownerAvatarUrl} alt="" fallback={<span>{getUserInitial({ username: list.ownerUsername })}</span>} />
          </span>
          <span>{t("createdBy")} <Link to={path(`/users/${list.ownerId}`)}>{getUserName({ username: list.ownerUsername }, t("someone"))}</Link></span>
        </p>}
        {list.description && <p className={styles.description}>{list.description}</p>}
        {list.tags.length > 0 && <div className={styles.cardTags}>{list.tags.slice(0, 3).map(name => <Link key={name} to={path(`/lists/discover?feed=recent&tag=${encodeURIComponent(toTagSlug(name))}`)}>#{name}</Link>)}</div>}
        {popularFeedCard ? <p className={`${styles.meta} ${styles.popularMeta}`}>
          <Link to={path(`/users/${list.ownerId}`)}>{getUserName({ username: list.ownerUsername }, t("someone"))}</Link>
          {list.itemCount != null && <span>{formatMovieCount(list.itemCount, lang)}</span>}
          {list.likeCount != null && <span className={styles.popularLikes}><i className="fa-solid fa-heart" aria-hidden="true" />{formatCompactCount(list.likeCount, lang)}<span className={styles.visuallyHidden}> {t("likes")}</span></span>}
        </p> : tagged ? <p className={`${styles.meta} ${styles.taggedMeta}`}><Link to={path(`/users/${list.ownerId}`)}>{getUserName({ username: list.ownerUsername }, t("someone"))}</Link><span>{list.itemCount != null && formatMovieCount(list.itemCount, lang)}{list.likeCount != null && <> · ♡ {list.likeCount}</>}</span></p> : <p className={styles.meta}><span className={landing ? styles.catalogMetric : undefined}>{list.itemCount != null && <>{formatMovieCount(list.itemCount, lang)} · </>}</span>{t("byUser")} <Link to={path(`/users/${list.ownerId}`)}>{landing && <span className={styles.catalogAvatar} aria-hidden="true">{getUserInitial({ username: list.ownerUsername })}</span>}{getUserName({ username: list.ownerUsername }, t("someone"))}</Link><span className={landing ? styles.catalogMetric : undefined}>{list.likeCount != null && <> · {list.likeCount} {t("likes").toLocaleLowerCase(lang)}</>}</span></p>}
      </div>
    </article>;
  };

  const tagsSection = (tagsLoading ? !isLanding : tagsError || tags.length > 0) ? <section className={styles.tagsSection} aria-labelledby="popular-tags-heading" aria-busy={tagsLoading}>
    <div className={styles.sectionHeading}>
      <h2 id="popular-tags-heading" tabIndex={-1}>{t("popularTags")}</h2>
      <Link to={path("/lists/discover?feed=recent")}>{t("viewAll")}</Link>
    </div>
    {tagsLoading && <p className={styles.muted} role="status">{t("loading")}</p>}
    {tagsError && <RetryNotice className={styles.alert} message={t("loadTagsError")} retryLabel={t("retry")} onRetry={() => {
      rememberRetryFocus("popular-tags-heading", "tags");
      setTagsAttempt(value => value + 1);
    }} />}
    {!tagsLoading && !tagsError && tags.length === 0 && <p className={styles.muted}>{t("noTags")}</p>}
    {!tagsLoading && !tagsError && tags.length > 0 && <div className={styles.tagRail}>
      {tags.map(item => <Link className={tag === item.slug ? styles.selectedTag : undefined} aria-current={tag === item.slug ? "page" : undefined} key={item.id} to={path(`/lists/discover?feed=recent&tag=${encodeURIComponent(item.slug)}`)}>#{item.name}</Link>)}
    </div>}
  </section> : null;

  const anyLandingContent = landingSections.some(section => landingLists[section.key].length > 0);
  const anyLandingError = Object.values(landingErrors).some(Boolean);
  const showLandingEmpty = !anyLandingLoading && !anyLandingContent && !anyLandingError;

  return <main className={`${styles.page} ${isLanding ? styles.landingPage : ""} ${isTagged ? styles.taggedPage : ""} ${isFeedView ? styles.feedPage : ""} ${feed === "popular" ? styles.popularFeed : ""} ${feed === "featured" ? styles.featuredFeed : ""} ${feed === "team" || feed === "featured" ? styles.teamFeed : ""}`} aria-labelledby={isTagged ? "lists-grid-heading" : "public-lists-title"} aria-busy={loading || tagsLoading || anyLandingLoading}>
    <div className={styles.shell}>
      <section className={`${styles.hero} ${isLanding ? styles.landingHero : ""} ${isTagged ? styles.taggedHero : ""} ${isFeedView ? styles.feedHero : ""}`}>
        {isTagged ? <>
          <h1 id="public-lists-title" className={styles.visuallyHidden}>{t("discoverLists")}</h1>
          <div className={`${styles.taggedToolbar} ${globalSearch ? styles.taggedSearchReturn : ""}`}>
            <Link className={styles.taggedBack} to={globalSearch ? { pathname: path("/search"), search: globalSearch } : path("/lists/discover")} state={globalSearchTagOrigin ? { restoreFilmResult: globalSearchTagOrigin } : undefined} aria-label={t(globalSearch ? "search" : "discoverLists")}><img src="/images/help-icon-back.png" width={25} height={25} alt="" aria-hidden="true" /></Link>
            <Link className={styles.taggedSearch} to={path("/search")} aria-label={t("globalSearch")}><span>{t("globalSearchPlaceholder")}</span><span aria-hidden="true">⌕</span></Link>
            <Link className={styles.taggedFilter} to={path("/lists/discover?feed=recent")} aria-label={t("clearFilter")}><i className="fa-solid fa-xmark" aria-hidden="true" /></Link>
          </div>
        </> : isFeedView ? <>
          <div className={styles.feedToolbar}>
            <Link className={styles.feedBack} to={path("/lists/discover")} aria-label={t("discoverLists")}><img src="/images/help-icon-back.png" width={25} height={25} alt="" aria-hidden="true" /></Link>
            <span className={styles.feedToolbarTitle}>{feedHeroTitle}</span>
            <Link className={styles.feedFilter} to={path("/lists/discover?feed=recent")} aria-label={t("listFeedRecent")}><i className="fa-solid fa-clock-rotate-left" aria-hidden="true" /></Link>
          </div>
          <div className={styles.feedHeroCopy}>
            {feed !== "featured" && <p className={styles.eyebrow}>{t("collectionsEyebrow")}</p>}
            <h1 id="public-lists-title">{feed === "featured" ? <>{feedHeroTitle}<span> {feedHeroIntro}</span></> : feedHeroTitle}</h1>
            {feed !== "featured" && <p>{feedHeroIntro}</p>}
          </div>
        </> : <>
          <p className={styles.eyebrow}>{t("collectionsEyebrow")}</p>
          <h1 id="public-lists-title" tabIndex={-1}>{t("discoverLists")}</h1>
          <p className={styles.landingIntro}>{t("listsLandingIntro")}</p>
          <div className={styles.heroActions}>
            <Link className={styles.heroAction} to={path("/lists")}>{t("startOwnLists")}</Link>
            <Link className={styles.heroSecondaryAction} to={path("/films")}>{t("films")}</Link>
          </div>
        </>}
      </section>

      {!isLanding && <nav className={styles.feedNav} aria-label={t("listFeeds")}>
        {feedLinks.map(item => <Link
          key={item.value}
          className={feed === item.value ? styles.activeFeed : undefined}
          aria-current={feed === item.value ? "page" : undefined}
          to={path(`/lists/discover?feed=${item.value}`)}
        >{item.label}</Link>)}
      </nav>}

      {!isLanding && !isTagged && !isFeedView && tagsSection}

      {isLanding ? <section className={styles.landingSections} aria-label={t("listFeeds")}>
        {landingSections.map(section => {
          const sectionLoading = landingLoading[section.key];
          const sectionLists = landingLists[section.key];
          if (!sectionLoading && !landingErrors[section.key] && sectionLists.length === 0) return null;
          return (
            <section className={`${styles.landingSection}${section.key === "recentlyLiked" ? ` ${styles.likedLandingSection}` : ""}`} key={section.key} aria-labelledby={`landing-${section.key}-heading`} aria-busy={sectionLoading}>
              <div className={styles.sectionHeading}>
                <h2 id={`landing-${section.key}-heading`} tabIndex={-1}>{section.label}</h2>
                <Link to={path(`/lists/discover?feed=${section.feed}`)}>{t("viewAll")}</Link>
              </div>
              {sectionLoading && <div className={styles.landingRail} aria-label={t("loading")} role="status">
                {Array.from({ length: 2 }, (_, index) => <div className={`${styles.skeleton} ${styles.railSkeleton}`} key={index} />)}
              </div>}
              {landingErrors[section.key] && <RetryNotice className={styles.alert} message={t("loadPublicListError")} retryLabel={t("retry")} disabled={sectionLoading} onRetry={() => {
                rememberRetryFocus(`landing-${section.key}-heading`, section.key);
                loadLandingFeed(section.key);
              }} />}
              {!sectionLoading && !landingErrors[section.key] && sectionLists.length > 0 && <div className={styles.landingRail}>
                {sectionLists.map(list => renderListCard(list, section.key === "recentlyLiked" ? "liked" : "rail", section.feed))}
              </div>}
            </section>
          );
        })}
        {showLandingEmpty && <div className={styles.landingEmpty}><p>{t("noPublicLists")}</p></div>}
      </section> : <>
        {feed === "featured" ? <div ref={featuredResultsRef} className={styles.featuredCategorySections} aria-busy={loading}>
          {showTmdbFeaturedFallback && <TmdbFeaturedFallback discoveryReturn={discoveryReturn} />}
          {renderedFeaturedGroups.map((group, index) => {
            return <section className={styles.featuredCategorySection} key={group.value} aria-labelledby={`featured-${group.value}-heading`}>
              <div className={styles.sectionHeading}><h2 id={`featured-${group.value}-heading`} tabIndex={-1}>{t(group.labelKey)}</h2></div>
              {index === 0 && loading && <div className={styles.grid} aria-label={t("loading")} role="status">{Array.from({ length: 3 }, (_, card) => <div className={styles.skeleton} key={card} />)}</div>}
              {index === 0 && error && <RetryNotice className={styles.alert} message={t("loadPublicListError")} retryLabel={t("retry")} busy={loading} onRetry={() => {
                rememberRetryFocus(`featured-${group.value}-heading`, "feed");
                setAttempt(value => value + 1);
              }} />}
              {!loading && !error && <div className={styles.grid}>{group.lists.map(list => renderListCard(list, "feed"))}</div>}
            </section>;
          })}
        </div> : <section aria-labelledby="lists-grid-heading" aria-busy={loading}>
          <div className={styles.sectionHeading}>
            <h2 id="lists-grid-heading" tabIndex={-1}>{isTagged ? <>{t("listsTaggedHeading")} <span className={styles.taggedHeadingTag}>{filterLabel}</span></> : feedSectionHeading}</h2>
            {feed === "popular" && <details className={styles.popularSort}>
              <summary className={styles.popularSortLabel}><span>{t("sortByPopularity")}</span><span aria-hidden="true">⌄</span></summary>
              <div className={styles.popularSortMenu}>
                <Link to={path("/lists/discover?feed=recent")}>{t("recentListsTitle")}</Link>
                <Link to={path("/lists/discover?feed=popular")} aria-current="page">{t("popularListsTitle")}</Link>
                <Link to={path("/lists/discover?feed=recently-liked")}>{t("recentlyLikedListsTitle")}</Link>
              </div>
            </details>}
          </div>

          {loading && <div className={isTagged ? styles.taggedGrid : isCompactFeed ? styles.featuredGrid : styles.grid} aria-label={t("loading")} role="status">
            {Array.from({ length: pageSize }, (_, index) => <div className={`${styles.skeleton} ${isCompactFeed ? styles.featuredSkeleton : ""}`} key={index} />)}
          </div>}
          {error && <RetryNotice className={styles.alert} message={t("loadPublicListError")} retryLabel={t("retry")} busy={loading} onRetry={() => {
            rememberRetryFocus("lists-grid-heading", "feed");
            setAttempt(value => value + 1);
          }} />}
          {!loading && !error && lists.length === 0 && <div className={styles.empty}>
            <p>{isTagged ? t("noTaggedLists") : t("noPublicLists")}</p>
            {isTagged && <Link className={`${styles.heroSecondaryAction} ${styles.taggedEmptyClear}`} to={path("/lists/discover?feed=recent")}>{t("clearFilter")}</Link>}
          </div>}
          {!loading && !error && lists.length > 0 && <div className={isTagged ? styles.taggedGrid : isCompactFeed ? styles.featuredGrid : styles.grid}>
            {lists.map(list => renderListCard(list, isTagged ? "tagged" : "feed"))}
          </div>}
        </section>}

        {feed === "popular" && totalPages > 1 ? <nav className={`${styles.pagination} ${styles.popularPagination}`} aria-label={t("publicListsPagination")} aria-busy={loading}>
          <button className={styles.popularPageStep} type="button" disabled={loading || page === 0} onClick={() => goToPage(page - 1)}><span aria-hidden="true">‹</span>{t("previous")}</button>
          {getPopularPageItems(page, totalPages).map((item, index) => item === "ellipsis"
            ? <span className={styles.popularPageNumber} key={`ellipsis-${index}`} aria-hidden="true">…</span>
            : <button className={styles.popularPageNumber} key={item} type="button" aria-label={`${t("page")} ${item + 1}`} aria-current={item === page ? "page" : undefined} disabled={loading} onClick={() => goToPage(item)}>{item + 1}</button>)}
          <button className={styles.popularPageStep} type="button" disabled={loading || page + 1 >= totalPages} onClick={() => goToPage(page + 1)}>{t("next")}<span aria-hidden="true">›</span></button>
          <span className={styles.visuallyHidden} role="status">{t("page")} {page + 1} {t("of")} {totalPages}</span>
        </nav> : <Pagination className={styles.pagination} page={page} totalPages={totalPages} label={t("publicListsPagination")} busy={loading} onPageChange={goToPage} />}
        {isFeedView && feed !== "featured" && tagsSection}
      </>}

      {isLanding && tagsSection}
    </div>
  </main>;
}
