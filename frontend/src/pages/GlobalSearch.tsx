import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { searchGlobal, type GlobalSearchResponse } from "../api/search.api";
import { setMovieFlag } from "../api/movies.api";
import ResilientImage from "../components/ResilientImage";
import RetryNotice from "../components/RetryNotice";
import { editorialText, formatMovieCount, formatMovieYear, formatReviewDate, localizeJournalCategory, useLocale } from "../i18n";
import { useRovingTabs } from "../hooks/useRovingTabs";
import { useFilmResultReturn } from "../hooks/useFilmResultReturn";
import { getUserHandle, getUserInitial, getUserName } from "../utils/userIdentity";
import { useSiteConfig } from "../context/SiteConfigContext";
import { useAuth } from "../context/AuthContext";
import styles from "./GlobalSearch.module.css";

type SearchTab = "all" | "films" | "users" | "lists" | "tags" | "people" | "reviews" | "journal";
type WatchlistAction = "pending" | "added" | "failed";
const searchTabs = ["all", "films", "users", "lists", "tags", "people", "reviews", "journal"] as const satisfies readonly SearchTab[];
const tmdbFallbackAnchor = "global-search-tmdb-fallback";

const searchShortcuts = [
  { href: "/films", label: "films" },
  { href: "/lists/discover?feed=featured", label: "featuredLists" },
  { href: "/films?sort=rating_desc", label: "popularFilms" },
  { href: "/lists/discover", label: "searchLists" },
  { href: "/community", label: "searchMembers" },
  { href: "/community/reviewers", label: "searchReviewers" },
] as const;

function Poster({ src, alt, fallback }: { src: string | null; alt: string; fallback: string }) {
  return <ResilientImage className={styles.poster} src={src} alt={alt} fallback={<span className={styles.posterFallback} aria-hidden="true"><span>{fallback}</span></span>} />;
}

export default function GlobalSearch() {
  const { lang, path, t } = useLocale();
  const { config, loaded: siteConfigLoaded } = useSiteConfig();
  const { isAuth, ready: authReady, user } = useAuth();
  const watchlistActor = isAuth ? user?.id ?? null : null;
  const journalEnabled = !siteConfigLoaded || config?.journalEnabled !== false;
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchReturn = { globalSearch: searchParams.toString() };
  const reviewReturn = new URLSearchParams(searchParams);
  reviewReturn.set("from", "search");
  const query = searchParams.get("q")?.trim() ?? "";
  const rawTab = searchParams.get("tab");
  const tab: SearchTab = rawTab === "films" || rawTab === "users" || rawTab === "lists" || rawTab === "tags"
    || rawTab === "people" || rawTab === "reviews" || (rawTab === "journal" && journalEnabled) ? rawTab : "all";
  const visibleSearchTabs: SearchTab[] = journalEnabled ? [...searchTabs] : searchTabs.filter(item => item !== "journal");
  const [input, setInput] = useState(query);
  const [results, setResults] = useState<GlobalSearchResponse | null>(null);
  const [resultsRequestKey, setResultsRequestKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(query));
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [watchlistActions, setWatchlistActions] = useState<Map<number, WatchlistAction>>(() => new Map());
  const watchlistScope = useRef(0);
  const [compactPhone, setCompactPhone] = useState(() => typeof window !== "undefined"
    && typeof window.matchMedia === "function"
    && window.matchMedia("(max-width: 767px)").matches);
  const [expandedQuery, setExpandedQuery] = useState<string | null>(null);
  const [expansionFocusPending, setExpansionFocusPending] = useState(false);
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const [activeCategoryIndex, setActiveCategoryIndex] = useState(0);
  const [focusedTab, setFocusedTab] = useState<SearchTab | null>(null);
  const categoryPickerRef = useRef<HTMLDivElement>(null);
  const categoryTriggerRef = useRef<HTMLButtonElement>(null);
  const categoryMenuOriginRef = useRef<HTMLElement | null>(null);
  const categoryOptionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const resultsPanelRef = useRef<HTMLDivElement>(null);
  const retryFocus = useRef<{ query: string; lang: string; origin: Element | null } | null>(null);
  const retrying = loading && retryFocus.current?.query === query && retryFocus.current.lang === lang;
  const searchRequestKey = JSON.stringify([query, lang, retry]);
  const { result: returnedFilm, resultLink, rememberResult } = useFilmResultReturn(!query || (!loading && !error && resultsRequestKey === searchRequestKey));
  const expandedResults = expandedQuery === query || returnedFilm?.expanded === true;

  useLayoutEffect(() => {
    setWatchlistActions(current => current.size ? new Map() : current);
    return () => { watchlistScope.current += 1; };
  }, [watchlistActor]);

  const addToWatchlist = async (movieId: number) => {
    if (!authReady) return;
    if (!isAuth) {
      navigate(path("/login"), { state: { returnTo: `${location.pathname}${location.search}${location.hash}` } });
      return;
    }
    const action = watchlistActions.get(movieId);
    if (action === "pending" || action === "added") return;
    const scope = watchlistScope.current;
    const updateAction = (next: WatchlistAction) => {
      if (scope === watchlistScope.current) setWatchlistActions(current => new Map(current).set(movieId, next));
    };
    updateAction("pending");
    try {
      await setMovieFlag(movieId, "watchlist");
      updateAction("added");
    } catch {
      updateAction("failed");
    }
  };

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => setCompactPhone(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    setInput(query);
    if (!query) {
      setResults(null);
      setResultsRequestKey(null);
      setLoading(false);
      setError(false);
      return;
    }
    let active = true;
    setResultsRequestKey(null);
    setLoading(true);
    setError(false);
    searchGlobal(query, lang, 6).then(({ data }) => {
      if (active) {
        setResults(data);
        setResultsRequestKey(searchRequestKey);
      }
    }).catch(() => {
      if (active) {
        setResults(null);
        setError(true);
      }
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [query, lang, retry, searchRequestKey]);

  useEffect(() => {
    if (loading || !expansionFocusPending) return;
    if (error) {
      setExpansionFocusPending(false);
      resultsPanelRef.current?.focus({ preventScroll: false });
      return;
    }
    if (!results || !expandedResults) return;
    setExpansionFocusPending(false);
    const firstExpandedSection = resultsPanelRef.current?.querySelector<HTMLElement>("#users, #people, #tags, #lists, #journal");
    (firstExpandedSection ?? resultsPanelRef.current)?.focus({ preventScroll: false });
  }, [loading, results, error, expandedResults, expansionFocusPending]);

  useEffect(() => {
    const pending = retryFocus.current;
    if (loading || !pending) return;
    const frame = window.requestAnimationFrame(() => {
      if (retryFocus.current !== pending) return;
      retryFocus.current = null;
      if (pending.query !== query || pending.lang !== lang) return;
      if (document.activeElement === document.body || document.activeElement === pending.origin) {
        if (error) {
          resultsPanelRef.current?.querySelector<HTMLElement>("[data-retry-button]")?.focus();
        } else {
          resultsPanelRef.current?.focus();
        }
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [loading, results, error, query, lang]);

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setExpandedQuery(null);
    const next = new URLSearchParams();
    if (input.trim()) next.set("q", input.trim());
    setSearchParams(next);
  };

  const resultAvailability: Record<Exclude<SearchTab, "all">, boolean> = {
    films: Boolean(results?.films.content.length),
    users: Boolean(results?.users.content.length),
    lists: Boolean(results?.lists.content.length),
    tags: Boolean(results?.tags.length),
    people: Boolean(results?.people.length),
    reviews: Boolean(results?.reviews.content.length),
    journal: journalEnabled && Boolean(results?.journal.content.length),
  };
  const hasResults = results && (results.films.content.length > 0 || results.users.content.length > 0
    || results.lists.content.length > 0 || results.tags.length > 0 || results.people.length > 0
    || results.reviews.content.length > 0 || (journalEnabled && results.journal.content.length > 0));
  const hasVisibleResults = tab === "all" ? Boolean(hasResults) : resultAvailability[tab];
  const shouldFallbackToTmdb = resultsRequestKey === searchRequestKey && !loading && !error && results !== null
    && Array.from(query).length >= 2 && tab === "films" && results.films.totalElements === 0;

  useEffect(() => {
    if (!shouldFallbackToTmdb) return;
    const current = new URLSearchParams(window.location.search);
    if (current.get("q")?.trim() !== query || current.get("tab") !== "films") return;
    navigate(path(`/films?q=${encodeURIComponent(query)}`), { replace: true });
  }, [navigate, path, query, shouldFallbackToTmdb]);

  const selectTab = (nextTab: SearchTab) => {
    // BrowserRouter commits the submitted URL before React renders the next query.
    const next = new URLSearchParams(window.location.search);
    if (nextTab === "all") next.delete("tab");
    else next.set("tab", nextTab);
    setSearchParams(next);
  };

  const selectCategory = (value: string) => {
    setCategoryMenuOpen(false);
    (categoryMenuOriginRef.current ?? categoryTriggerRef.current)?.focus({ preventScroll: true });
    if (value === "tmdb") {
      navigate(path(`/films?q=${encodeURIComponent(query)}`));
      return;
    }
    selectTab(value as SearchTab);
  };

  const { setTabRef, handleKeyDown } = useRovingTabs(visibleSearchTabs);
  const tabStop = focusedTab && visibleSearchTabs.includes(focusedTab) ? focusedTab : tab;

  const tabLabel = (item: SearchTab) => item === "all" ? t("allSearchResults") : item === "films" ? t("films") : item === "users" ? t("users") : item === "lists" ? t("searchLists") : item === "tags" ? t("searchTags") : item === "people" ? t("searchPeople") : item === "reviews" ? t("searchReviews") : t("journal");
  const categoryOptions = ["tmdb", ...visibleSearchTabs];
  const categoryOptionLabel = (value: string) => value === "tmdb" ? t("tmdbSearchTitle") : `${tabLabel(value as SearchTab)}${value !== "all" && resultCounts ? ` (${resultCounts[value as Exclude<SearchTab, "all">]})` : ""}`;
  const resultCounts: Record<Exclude<SearchTab, "all">, number> | null = !loading && !error && results ? {
    films: results.films.totalElements,
    users: results.users.totalElements,
    lists: results.lists.totalElements,
    tags: results.tags.length,
    people: results.people.length,
    reviews: results.reviews.totalElements,
    journal: results.journal.totalElements,
  } : null;
  const openCategoryPicker = (origin: HTMLElement = categoryTriggerRef.current!) => {
    const selectedIndex = categoryOptions.indexOf(tab);
    categoryMenuOriginRef.current = origin;
    setActiveCategoryIndex(selectedIndex < 0 ? 0 : selectedIndex);
    setCategoryMenuOpen(true);
  };
  const closeCategoryPicker = (restoreFocus = false) => {
    setCategoryMenuOpen(false);
    if (restoreFocus) (categoryMenuOriginRef.current ?? categoryTriggerRef.current)?.focus({ preventScroll: true });
  };
  const moveActiveCategory = (nextIndex: number) => {
    const index = Math.max(0, Math.min(categoryOptions.length - 1, nextIndex));
    setActiveCategoryIndex(index);
    window.requestAnimationFrame(() => categoryOptionRefs.current[index]?.focus({ preventScroll: true }));
  };
  useEffect(() => {
    if (!categoryMenuOpen) return;
    const frame = window.requestAnimationFrame(() => categoryOptionRefs.current[activeCategoryIndex]?.focus({ preventScroll: true }));
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (event.target instanceof Node && !categoryPickerRef.current?.contains(event.target)
        && !document.querySelector("[data-global-search-mobile-filter]")?.contains(event.target)) closeCategoryPicker();
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
    };
  }, [categoryMenuOpen, activeCategoryIndex]);
  useLayoutEffect(() => { setCategoryMenuOpen(false); }, [location.key, query]);
  const isEmptyState = !loading && !shouldFallbackToTmdb && !error && Boolean(query) && !hasVisibleResults;
  const hasMoreAllResults = Boolean(results && (
    results.films.totalElements > 6
    || results.reviews.totalElements > (compactPhone ? 2 : 3)
    || results.users.totalElements > 0
    || results.lists.totalElements > 0
    || results.tags.length > 0
    || results.people.length > 0
    || (journalEnabled && results.journal.totalElements > 0)
  ));
  const hasVisibleAllPreview = Boolean(results && (results.films.content.length > 0 || results.reviews.content.length > 0));
  const collapsedAllPreview = tab === "all" && !expandedResults && hasVisibleAllPreview;
  const categoryPicker = <div ref={categoryPickerRef} className={`${styles.categoryPicker} ${categoryMenuOpen ? styles.categoryPickerOpen : ""}`}>
    <button ref={categoryTriggerRef} className={styles.categoryTrigger} type="button" aria-label={t("showSearchResultsFor")} aria-haspopup="listbox" aria-expanded={categoryMenuOpen} aria-controls={categoryMenuOpen ? "global-search-category-options" : undefined} onClick={event => categoryMenuOpen ? closeCategoryPicker() : openCategoryPicker(event.currentTarget)} onKeyDown={event => {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); openCategoryPicker(event.currentTarget); }
    }}>
      <span>{t("showSearchResultsFor")}</span><span className={styles.categoryChevron} aria-hidden="true">⌄</span>
    </button>
    {categoryMenuOpen && <div id="global-search-category-options" className={styles.categoryMenu} role="listbox" aria-label={t("showSearchResultsFor")}>
      {categoryOptions.map((value, index) => <button
        key={value}
        ref={element => { categoryOptionRefs.current[index] = element; }}
        className={`${styles.categoryOption} ${value === "tmdb" ? styles.categoryOptionTmdb : ""}`}
        type="button"
        role="option"
        id={`global-search-category-${value}`}
        aria-selected={value === tab}
        tabIndex={activeCategoryIndex === index ? 0 : -1}
        onFocus={() => setActiveCategoryIndex(index)}
        onClick={() => selectCategory(value)}
        onKeyDown={event => {
          if (event.key === "ArrowDown") { event.preventDefault(); moveActiveCategory(index + 1); }
          else if (event.key === "ArrowUp") { event.preventDefault(); moveActiveCategory(index - 1); }
          else if (event.key === "Home") { event.preventDefault(); moveActiveCategory(0); }
          else if (event.key === "End") { event.preventDefault(); moveActiveCategory(categoryOptions.length - 1); }
          else if (event.key === "Escape") { event.preventDefault(); closeCategoryPicker(true); }
        }}
      >{categoryOptionLabel(value)}</button>)}
    </div>}
  </div>;

  return <main className={`${styles.page} ${tab === "films" ? styles.filmsOnly : ""} ${tab === "reviews" ? styles.reviewsOnly : ""} ${tab === "lists" ? styles.listsOnly : ""}`} data-global-search-empty={isEmptyState ? "true" : undefined} aria-labelledby="global-search-title" aria-busy={loading || shouldFallbackToTmdb}>
    <div className={styles.shell}>
      <section className={styles.hero}>
        <div className={styles.heroHeading}>
          <Link className={styles.mobileBack} to={path("/home")} aria-label={t("home")}><img src="/images/help-icon-back.png" width={25} height={25} alt="" aria-hidden="true" /></Link>
          <div>
            <p className={styles.eyebrow}>{t("discoverEyebrow")}</p>
            <h1 id="global-search-title">{t("globalSearch")}</h1>
          </div>
          {query && <button data-global-search-mobile-filter className={styles.mobileFilter} type="button" aria-label={t("showSearchResultsFor")} aria-haspopup="listbox" aria-expanded={categoryMenuOpen} aria-controls={categoryMenuOpen ? "global-search-category-options" : undefined} onClick={event => categoryMenuOpen ? closeCategoryPicker() : openCategoryPicker(event.currentTarget)} onKeyDown={event => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") { event.preventDefault(); openCategoryPicker(event.currentTarget); }
          }}>
            <img src="/images/search-filter.png" width={25} height={25} alt="" aria-hidden="true" />
          </button>}
        </div>
        <p className={styles.heroIntro}>{t("globalSearchIntro")}</p>
        <form className={styles.searchForm} onSubmit={submit} aria-busy={loading}>
          <label htmlFor="global-search-query"><span className={styles.searchLabel}>{t("globalSearchPlaceholder")}</span>
            <input id="global-search-query" value={input} onChange={event => setInput(event.target.value)} placeholder={t("globalSearchPlaceholder")} />
          </label>
          <button type="submit" aria-label={t("search")} aria-busy={loading}><span className={styles.submitLabel}>{t("search")}</span><i className={`${styles.submitIcon} fa-solid fa-magnifying-glass`} aria-hidden="true" /></button>
        </form>
      </section>

      {query && <div className={styles.matchesHeading}>
        <h2>{t("showingSearchMatches")} “{query}”</h2>
        <div className={styles.categoryPicker}>
          {categoryPicker}
        </div>
      </div>}

      {query && <nav className={styles.resultNav} role="tablist" aria-orientation="horizontal" aria-label={t("globalSearchResults")} onBlur={event => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setFocusedTab(null);
      }}>
        {visibleSearchTabs.map(item => <button
          className={tab === item ? styles.activeTab : ""}
          type="button"
          role="tab"
          id={`global-search-tab-${item}`}
          ref={setTabRef(item)}
          tabIndex={tabStop === item ? 0 : -1}
          aria-selected={tab === item}
          aria-label={tabLabel(item)}
          aria-describedby={item !== "all" && resultCounts ? `global-search-count-${item}` : undefined}
          aria-controls="global-search-results"
          onClick={() => selectTab(item)}
          onFocus={() => setFocusedTab(item)}
          onKeyDown={event => handleKeyDown(event, item)}
          key={item}
        >{tabLabel(item)}{item !== "all" && resultCounts && <span id={`global-search-count-${item}`} className={styles.tabCount}> ({resultCounts[item]})</span>}</button>)}
      </nav>}

      {!query && <>
        <p className={styles.emptyIntro}>{t("globalSearchIntro")}</p>
        <nav className={styles.shortcuts} aria-label={t("searchShortcuts")}>
          {searchShortcuts.map(shortcut => <Link key={shortcut.href} to={path(shortcut.href)}
            id={`global-search-shortcut-${shortcut.label}`}
            onClick={rememberResult({ anchor: `global-search-shortcut-${shortcut.label}` })}>
            <span>{t(shortcut.label)}</span><span aria-hidden="true">→</span>
          </Link>)}
        </nav>
      </>}
      {query && <div ref={resultsPanelRef} id="global-search-results" className={`${styles.results} ${collapsedAllPreview ? styles.allPreview : ""} ${tab === "all" && expandedResults ? styles.allExpanded : ""}`} role="tabpanel" tabIndex={0} aria-busy={loading || shouldFallbackToTmdb} aria-labelledby={`global-search-tab-${tab}`}>
      {loading && <>
        <p className="srOnly" role="status">{t("loadingSearch")}</p>
        <div className={`${styles.loadingResults} ${tab === "all" ? styles.allPreview : ""}`} aria-hidden="true">
          {(tab === "all" || tab === "films") && <div className={`${styles.filmGrid} ${tab === "all" ? styles.filmRail : ""}`}>
            {[0, 1, 2, 3, 4, 5].map(item => <div className={styles.filmCard} key={item}><div className={`${styles.posterLink} ${styles.skeleton}`} /></div>)}
          </div>}
          {(tab === "all" || tab === "reviews") && <div className={styles.reviewGrid}>{[0, 1].map(item => <div className={`${styles.reviewCard} ${styles.skeleton}`} key={item} />)}</div>}
          {tab !== "all" && tab !== "films" && tab !== "reviews" && <div className={tab === "journal" ? styles.articleGrid : styles.userGrid}>
            {[0, 1, 2, 3, 4, 5].map(item => <div className={`${tab === "lists" || tab === "journal" ? styles.skeletonPanel : styles.skeletonRow} ${styles.skeleton}`} key={item} />)}
          </div>}
        </div>
      </>}
      {(error || retrying) && <RetryNotice className={styles.alert} message={t("searchError")} retryLabel={t("retry")} role={retrying ? null : "alert"} busy={loading} keepFocusWhileBusy onRetry={() => {
        retryFocus.current = { query, lang, origin: document.activeElement };
        setLoading(true);
        setError(false);
        setRetry(value => value + 1);
      }} />}
      {!loading && !shouldFallbackToTmdb && !error && query && !hasVisibleResults && <section className={styles.noMatches}>
        <p className={styles.sectionKicker}>{t("emptyEyebrow")}</p>
        <h2>{t("noGlobalResults")}</h2>
        <p>{t("noGlobalResultsHint")}</p>
        <div className={styles.noMatchesActions}>
          {tab === "all" && Array.from(query).length >= 2 && <Link id={tmdbFallbackAnchor} className={styles.noMatchesTmdbAction} to={path(`/films?q=${encodeURIComponent(query)}`)} onClick={rememberResult({ anchor: tmdbFallbackAnchor })}>{t("searchTmdbFromGlobalEmpty")}</Link>}
          <Link className={styles.noMatchesAction} to={path("/home")}>{t("backToHome")}</Link>
        </div>
      </section>}

      {!loading && !error && results && <>
        {(tab === "all" || tab === "films") && results.films.content.length > 0 && <section id="films" className={styles.section} aria-labelledby="global-search-films-heading">
          <div className={styles.sectionHeading}><div><p className={styles.sectionKicker}>01 / {t("films")}</p><h2 id="global-search-films-heading">{t("searchFilms")}</h2></div><span>{results.films.totalElements}</span></div>
          <div className={`${styles.filmGrid} ${tab === "all" ? styles.filmRail : ""}`} onFocusCapture={event => {
            if (event.target instanceof HTMLElement) event.target.scrollIntoView({ block: "nearest", inline: "nearest" });
          }}>{results.films.content.map(movie => {
            const movieTitle = editorialText(movie.title, t("untitledFilm"));
            const anchor = `film-result-film-${movie.id}`;
            const returnLink = resultLink({ anchor, expanded: expandedResults }, searchReturn);
            const watchlistAction = watchlistActions.get(movie.id);
            const watchlistAdded = watchlistAction === "added";
            const watchlistBusy = watchlistAction === "pending";
            return <article className={`${styles.filmCard} rewindMotionSurface`} key={movie.id}>
              <div className={styles.posterFrame}>
                <Link id={anchor} to={path(`/films/${movie.id}`)} {...returnLink} className={styles.posterLink} aria-label={`${movieTitle} ${t("poster")}`} aria-describedby={`global-search-film-meta-${movie.id}`} title={movieTitle}>
                  <Poster src={movie.photoUrl} alt={movieTitle} fallback={movieTitle} />
                </Link>
                <button className={`${styles.quickWatchlist} ${watchlistAdded ? styles.quickWatchlistAdded : ""}`} type="button"
                  aria-label={t(watchlistAdded ? "filmAddedToWatchlist" : "addFilmToWatchlist").replace("{title}", movieTitle)}
                  aria-busy={watchlistBusy} disabled={!authReady || watchlistBusy || watchlistAdded}
                  onClick={() => void addToWatchlist(movie.id)}>
                  <i className={`fa-solid ${watchlistAdded ? "fa-check" : "fa-plus"}`} aria-hidden="true" />
                </button>
                {watchlistAction === "failed" && <span className={styles.quickWatchlistStatus} role="alert">{t("watchlistQuickAddError")}</span>}
                {watchlistAdded && <span className={styles.visuallyHidden} role="status">{t("filmAddedToWatchlist").replace("{title}", movieTitle)}</span>}
              </div>
              <h3><Link to={path(`/films/${movie.id}`)} {...returnLink}>{movieTitle}</Link></h3>
              <p id={`global-search-film-meta-${movie.id}`}>{formatMovieYear(movie.releaseDate, t("unknownYear"))}{movie.rating != null ? ` · ★ ${movie.rating}` : ""}</p>
            </article>;
          })}</div>
        </section>}

        {(tab === "all" || tab === "reviews") && results.reviews.content.length > 0 && <section id="reviews" className={styles.section} aria-labelledby="global-search-reviews-heading">
          <div className={styles.sectionHeading}><div><p className={styles.sectionKicker}>06 / {t("searchReviews")}</p><h2 id="global-search-reviews-heading">{t("searchReviews")}</h2></div><span>{results.reviews.totalElements}</span></div>
          <div className={styles.reviewGrid}>{results.reviews.content.map(review => {
            const movieTitle = editorialText(review.movieTitle, t("untitledFilm"));
            const anchor = `film-result-review-${review.id}`;
            const returnLink = resultLink({ anchor, expanded: expandedResults }, searchReturn);
            const reviewAnchor = `global-search-review-${review.id}`;
            return <article className={styles.reviewCard} key={review.id}>
              <Link id={anchor} className={styles.reviewPoster} to={path(`/films/${review.movieId}`)} {...returnLink} aria-label={`${t("poster")} ${movieTitle}`}>
                <ResilientImage src={review.moviePhotoUrl} alt="" fallback={<span aria-hidden="true">{movieTitle.slice(0, 1)}</span>} />
              </Link>
              <div className={styles.reviewBody}>
                <div className={styles.reviewMeta}>
                  <div className={styles.reviewTitleRow}>
                    <Link className={styles.reviewMovie} to={path(`/films/${review.movieId}`)} {...returnLink}>{movieTitle}</Link>
                    {review.rating != null && <span className={styles.reviewRating}>· ★ {review.rating}</span>}
                  </div>
                  <div className={styles.reviewAuthorRow}>
                    <Link to={path(`/users/${review.userId}`)} state={searchReturn}>{getUserName({ username: review.username }, t("someone"))}</Link>
                    <time className={styles.reviewDate} dateTime={review.createdAt}>{formatReviewDate(review.createdAt, lang)}</time>
                    <ResilientImage className={styles.reviewAvatar} src={review.userAvatarUrl} alt="" fallback={<span className={styles.reviewAvatarFallback} aria-hidden="true">{getUserInitial({ username: review.username })}</span>} />
                  </div>
                </div>
                <p><Link id={reviewAnchor} to={{ pathname: path(`/reviews/${review.id}`), search: reviewReturn.toString() }} {...resultLink({ anchor: reviewAnchor, expanded: expandedResults })}>{review.content}</Link></p>
              </div>
            </article>;
          })}</div>
        </section>}

        {collapsedAllPreview && hasMoreAllResults && <button className={styles.showMoreResults} type="button" aria-controls="global-search-results" aria-expanded={false} disabled={loading} onClick={() => {
          setExpansionFocusPending(true);
          setExpandedQuery(query);
        }}>{loading ? t("loadingSearch") : t("showMoreResults")}</button>}

        {(tab === "all" || tab === "users") && results.users.content.length > 0 && <section id="users" className={`${styles.section} ${tab === "all" ? styles.expandedOnly : ""}`} aria-labelledby="global-search-users-heading" tabIndex={-1}>
          <div className={styles.sectionHeading}><div><p className={styles.sectionKicker}>02 / {t("users")}</p><h2 id="global-search-users-heading" tabIndex={-1}>{t("searchUsers")}</h2></div><span>{results.users.totalElements}</span></div>
          <div className={styles.userGrid}>{results.users.content.map(user => {
            const anchor = `global-search-profile-${user.id}`;
            return <Link id={anchor} className={styles.userCard} to={path(`/users/${user.id}`)} {...resultLink({ anchor, expanded: expandedResults }, searchReturn)} key={user.id}>
              <ResilientImage src={user.avatarUrl} alt="" fallback={<span className={styles.avatarFallback}>{getUserInitial(user)}</span>} />
              <span><strong>{getUserName(user, t("someone"))}</strong><small>{user.followerCount != null && user.followingCount != null
                ? t(user.followerCount === 1 ? "networkStatsOne" : "networkStats").replace("{followers}", String(user.followerCount)).replace("{following}", String(user.followingCount))
                : getUserHandle(user, t("someone"))}</small></span>
            </Link>;
          })}</div>
        </section>}

        {(tab === "all" || tab === "people") && results.people.length > 0 && <section id="people" className={`${styles.section} ${tab === "all" ? styles.expandedOnly : ""}`} aria-labelledby="global-search-people-heading" tabIndex={-1}>
          <div className={styles.sectionHeading}><div><p className={styles.sectionKicker}>05 / {t("searchPeople")}</p><h2 id="global-search-people-heading" tabIndex={-1}>{t("searchPeople")}</h2></div><span>{results.people.length}</span></div>
          <div className={styles.peopleGrid}>{results.people.map(person => {
            const personName = editorialText(person.name, t("unknownPerson"));
            const personType = person.type.toLowerCase();
            const anchor = `global-search-person-${personType}-${person.id}`;
            return <Link id={anchor} className={styles.personCard} to={path(`/people/${personType}/${person.id}`)} {...resultLink({ anchor, expanded: expandedResults }, searchReturn)} key={anchor}>
              <ResilientImage src={person.photoUrl} alt="" fallback={<span className={styles.personFallback}>{personName.slice(0, 1).toUpperCase()}</span>} />
              <span><strong>{personName}</strong><small>{t(({ ACTOR: "actors", DIRECTOR: "directors", PRODUCER: "producers", WRITER: "writers" } as const)[person.type])}</small></span>
            </Link>;
          })}</div>
        </section>}

        {(tab === "all" || tab === "tags") && results.tags.length > 0 && <section id="tags" className={`${styles.section} ${tab === "all" ? styles.expandedOnly : ""}`} aria-labelledby="global-search-tags-heading" tabIndex={-1}>
          <div className={styles.sectionHeading}><div><p className={styles.sectionKicker}>04 / {t("tags")}</p><h2 id="global-search-tags-heading" tabIndex={-1}>{t("searchTags")}</h2></div><span>{results.tags.length}</span></div>
          <div className={styles.tagGrid} onFocusCapture={event => {
            if (event.target instanceof HTMLElement) event.target.scrollIntoView({ block: "nearest", inline: "nearest" });
          }}>{results.tags.map(tag => {
            const anchor = `global-search-tag-${tag.id}`;
            return <Link id={anchor} className={styles.tag} to={path(`/lists/discover?tag=${encodeURIComponent(tag.slug)}`)} {...resultLink({ anchor, expanded: expandedResults }, searchReturn)} key={tag.id}>{tag.name}</Link>;
          })}</div>
        </section>}

        {(tab === "all" || tab === "lists") && results.lists.content.length > 0 && <section id="lists" className={`${styles.section} ${tab === "all" ? styles.expandedOnly : ""}`} aria-labelledby="global-search-lists-heading" tabIndex={-1}>
          <div className={styles.sectionHeading}><div><p className={styles.sectionKicker}>03 / {t("lists")}</p><h2 id="global-search-lists-heading" tabIndex={-1}>{t("searchLists")}</h2></div><span>{results.lists.totalElements}</span></div>
          <div className={styles.listGrid}>{results.lists.content.map(list => {
            const listName = editorialText(list.name, t("lists"));
            const anchor = `global-search-list-${list.id}`;
            return <Link id={anchor} className={`${styles.listCard} rewindMotionSurface`} to={path(`/lists/public/${list.id}`)} {...resultLink({ anchor, expanded: expandedResults }, searchReturn)} title={listName} key={list.id}>
              <div className={styles.listSummary}><h3>{listName}</h3><p><span className={styles.listOwner}>{getUserName({ username: list.ownerUsername }, t("someone"))}</span><span className={styles.listSeparator}> · </span><span className={styles.listCount}>{formatMovieCount(list.itemCount ?? 0, lang)}</span></p>{list.description && <small className={styles.listDescription}>{list.description}</small>}</div>
              <div className={styles.listPreview} aria-hidden="true">{list.previewMovies.slice(0, 5).map(movie => {
                const movieTitle = editorialText(movie.title, t("untitledFilm"));
                return <Poster key={movie.id} src={movie.photoUrl} alt="" fallback={movieTitle} />;
              })}</div>
            </Link>;
          })}</div>
        </section>}

        {journalEnabled && (tab === "all" || tab === "journal") && results.journal.content.length > 0 && <section id="journal" className={`${styles.section} ${tab === "all" ? styles.expandedOnly : ""}`} aria-labelledby="global-search-journal-heading" tabIndex={-1}>
          <div className={styles.sectionHeading}><div><p className={styles.sectionKicker}>07 / {t("journal")}</p><h2 id="global-search-journal-heading" tabIndex={-1}>{t("searchJournal")}</h2></div><span>{results.journal.totalElements}</span></div>
          <div className={styles.articleGrid}>{results.journal.content.map(article => {
            const articleTitle = editorialText(article.title, t("untitledArticle"));
            const anchor = `global-search-journal-${article.id}`;
            return <Link id={anchor} className={`${styles.articleCard} rewindMotionSurface`} to={path(`/journal/${article.slug}`)} {...resultLink({ anchor, expanded: expandedResults }, searchReturn)} key={article.id}>
              <ResilientImage src={article.coverUrl} alt="" fallback={<span className={styles.articleCoverFallback} aria-hidden="true">REWIND</span>} />
              <div><p>{localizeJournalCategory(article.category, t)}</p><h3>{articleTitle}</h3>{article.excerpt && <small>{article.excerpt}</small>}</div>
            </Link>;
          })}</div>
        </section>}

      </>}
      </div>}
    </div>
  </main>;
}
