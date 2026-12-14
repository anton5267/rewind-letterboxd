import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useFilmResultReturn } from "../hooks/useFilmResultReturn";
import { getGenres, searchMovies, type Genre, type MoviePage, type MovieSearchParams } from "../api/search.api";
import { discoverTmdbMovies, searchTmdbMovies, type TmdbMovieCandidate } from "../api/movies.api";
import { useAuth } from "../context/AuthContext";
import { useTmdbWatchlistImport } from "../hooks/useTmdbWatchlistImport";
import CatalogRatingOptions from "../components/CatalogRatingOptions";
import ResilientImage from "../components/ResilientImage";
import RetryNotice from "../components/RetryNotice";
import { editorialText, formatMovieCount, formatMovieYear, localizeGenreName, useLocale } from "../i18n";
import { getLastPageIndex, isPageOutOfRange } from "../utils/pagination";
import styles from "./Search.module.css";

const PAGE_ROWS = 6;
const getPageSize = () => window.matchMedia("(max-width: 820px)").matches
  ? 4 * PAGE_ROWS
  : window.matchMedia("(max-width: 1100px)").matches
    ? 5 * PAGE_ROWS
    : 6 * PAGE_ROWS;
const MAX_PAGE = 2_147_483_647; // The API binds page to a Java int.
const MAX_TMDB_PAGE = 1250;
const catalogFilterKeys = ["q", "genreId", "year", "minRating", "sort"] as const;
const tmdbDiscoveryKeys = ["tmdbPage", "tmdbGenreId", "tmdbYear", "tmdbMinRating"] as const;

function selectSearchParams(params: URLSearchParams, keys: readonly string[]) {
  const selected = new URLSearchParams();
  for (const key of keys) {
    const value = params.get(key);
    if (value !== null) selected.set(key, value);
  }
  return selected.toString();
}

function getVisiblePages(page: number, totalPages: number) {
  const pages = [...new Set([0, 1, 2, page - 1, page, page + 1, totalPages - 1])]
    .filter(value => value >= 0 && value < totalPages)
    .sort((left, right) => left - right);

  return pages.flatMap((value, index) => [
    ...(index > 0 && value - pages[index - 1] > 1 ? [{ type: "ellipsis" as const }] : []),
    { type: "page" as const, value },
  ]);
}

export default function Search() {
  const { lang, path, t } = useLocale();
  const { isAuth, ready } = useAuth();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const searchKey = searchParams.toString();
  const catalogReturn = { catalogSearch: searchKey };
  const catalogFilterKey = selectSearchParams(searchParams, catalogFilterKeys);
  const catalogPage = searchParams.get("page");
  const showResultRatings = searchParams.has("minRating") || /^rating_(asc|desc)$/.test(searchParams.get("sort") ?? "");
  const tmdbDiscoveryKey = selectSearchParams(searchParams, tmdbDiscoveryKeys);
  const tmdbDiscoveryPage = Number(searchParams.get("tmdbPage")) || 1;
  const tmdbQuery = searchParams.get("q")?.trim() ?? "";
  const hasTitleQuery = tmdbQuery.length >= 2;
  const tmdbSearchYear = searchParams.get("year") || undefined;
  const appliedTmdbYear = searchParams.get("tmdbYear") ?? "";
  const requestedTmdbPage = Number(searchParams.get("tmdbSearchPage") ?? 1);
  const tmdbPage = Number.isSafeInteger(requestedTmdbPage) && requestedTmdbPage >= 1 && requestedTmdbPage <= MAX_TMDB_PAGE ? requestedTmdbPage : 1;
  const [query, setQuery] = useState(searchParams.get("q") ?? "");
  const [genreId, setGenreId] = useState(searchParams.get("genreId") ?? "");
  const [year, setYear] = useState(searchParams.get("year") ?? "");
  const [minRating, setMinRating] = useState(searchParams.get("minRating") ?? "");
  const [sort, setSort] = useState(searchParams.get("sort") ?? "newest");
  const [genres, setGenres] = useState<Genre[]>([]);
  const [genresLoading, setGenresLoading] = useState(true);
  const [genreError, setGenreError] = useState(false);
  const [genreRetry, setGenreRetry] = useState(0);
  const [results, setResults] = useState<MoviePage | null>(null);
  const [pageSize, setPageSize] = useState(getPageSize);
  const pageSizeRef = useRef(pageSize);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const { resultLink } = useFilmResultReturn(!loading && !error && results !== null, "film-result-film-");
  const [retry, setRetry] = useState(0);
  const [tmdbResults, setTmdbResults] = useState<TmdbMovieCandidate[]>([]);
  const [tmdbLoading, setTmdbLoading] = useState(hasTitleQuery);
  const [tmdbError, setTmdbError] = useState(false);
  const { importingId: tmdbImportId, failedId, addToWatchlist } = useTmdbWatchlistImport();
  const [tmdbSearchRetry, setTmdbSearchRetry] = useState(0);
  const [tmdbTotalPages, setTmdbTotalPages] = useState(0);
  const [tmdbDiscoverResults, setTmdbDiscoverResults] = useState<TmdbMovieCandidate[]>([]);
  const [tmdbDiscoverTotalPages, setTmdbDiscoverTotalPages] = useState(0);
  const [tmdbDiscoverLoading, setTmdbDiscoverLoading] = useState(false);
  const [tmdbDiscoverError, setTmdbDiscoverError] = useState(false);
  const [tmdbDiscoverRetry, setTmdbDiscoverRetry] = useState(0);
  const [tmdbDiscoveryOpen, setTmdbDiscoveryOpen] = useState(true);
  const tmdbResultsReady = hasTitleQuery
    ? !loading && !tmdbLoading && !tmdbError && tmdbResults.length > 0
    : tmdbDiscoveryOpen && !tmdbDiscoverLoading && !tmdbDiscoverError && tmdbDiscoverResults.length > 0;
  const { result: tmdbReturn, resultLink: tmdbResultLink } = useFilmResultReturn(tmdbResultsReady, "tmdb-catalog-");
  const tmdbDiscoveryToggleRef = useRef<HTMLButtonElement>(null);
  const tmdbDiscoveryHeadingRef = useRef<HTMLHeadingElement>(null);
  const tmdbSearchHeadingRef = useRef<HTMLHeadingElement>(null);
  const tmdbRetryButtonRef = useRef<HTMLButtonElement>(null);
  const pendingTmdbRetryFocus = useRef<{ key: string; origin: HTMLButtonElement } | null>(null);
  const tmdbDiscoveryDismissedRef = useRef(false);
  const focusDiscoveryOnOpenRef = useRef(location.hash === "#tmdb-discovery-panel");
  const tmdbParamSignatureRef = useRef(tmdbDiscoveryKey);
  const titleQueryActiveRef = useRef(hasTitleQuery);
  const [tmdbYearFilter, setTmdbYearFilter] = useState(appliedTmdbYear);
  const [filtersExpanded, setFiltersExpanded] = useState(false);
  const filtersFormRef = useRef<HTMLFormElement>(null);
  const filterToggleRef = useRef<HTMLButtonElement>(null);
  const queryInputRef = useRef<HTMLInputElement>(null);
  const filterWasOpen = useRef(false);
  const searchRetryScope = JSON.stringify([lang, catalogFilterKey, catalogPage, pageSize]);
  const pendingSearchRetryFocus = useRef<{ target: "genres" | "results"; scope: string; origin: HTMLElement | null } | null>(null);

  useEffect(() => {
    if (pendingSearchRetryFocus.current?.scope !== searchRetryScope) pendingSearchRetryFocus.current = null;
  }, [searchRetryScope]);

  useEffect(() => {
    const pending = pendingSearchRetryFocus.current;
    if (!pending) return;
    const isLoading = pending.target === "genres" ? genresLoading : loading;
    if (isLoading) return;
    const frame = window.requestAnimationFrame(() => {
      if (pendingSearchRetryFocus.current !== pending) return;
      pendingSearchRetryFocus.current = null;
      if (pending.scope !== searchRetryScope) return;
      const active = document.activeElement;
      if (active !== document.body && active !== pending.origin) return;
      const failed = pending.target === "genres" ? genreError : Boolean(error);
      if (failed) {
        document.querySelector<HTMLButtonElement>(`[data-search-retry="${pending.target}"] [data-retry-button]`)?.focus();
      } else if (pending.target === "genres") {
        const genre = document.getElementById("film-search-genre");
        if (genre?.getClientRects().length) genre.focus();
        else filterToggleRef.current?.focus();
      } else {
        document.querySelector<HTMLElement>("[data-search-results-focus]")?.focus();
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [error, genreError, genres, genresLoading, loading, results, searchRetryScope]);

  const retrySearchRequest = (target: "genres" | "results") => {
    pendingSearchRetryFocus.current = { target, scope: searchRetryScope, origin: document.activeElement instanceof HTMLElement ? document.activeElement : null };
    if (target === "genres") {
      setGenresLoading(true); setGenreError(false); setGenreRetry(value => value + 1);
    } else {
      setLoading(true); setError(""); setRetry(value => value + 1);
    }
  };

  useEffect(() => {
    const updatePageSize = () => {
      const nextPageSize = getPageSize();
      const previousPageSize = pageSizeRef.current;
      if (nextPageSize === previousPageSize) return;

      const params = new URLSearchParams(window.location.search);
      const currentPage = Number(params.get("page") ?? 0);
      const safePage = Number.isSafeInteger(currentPage) && currentPage >= 0 ? currentPage : 0;
      const nextPage = Math.min(MAX_PAGE, Math.floor((safePage * previousPageSize) / nextPageSize));
      if (nextPage > 0) params.set("page", String(nextPage));
      else params.delete("page");

      pageSizeRef.current = nextPageSize;
      setPageSize(nextPageSize);
      setSearchParams(params, { replace: true });
    };
    window.addEventListener("resize", updatePageSize, { passive: true });
    return () => window.removeEventListener("resize", updatePageSize);
  }, [setSearchParams]);

  useEffect(() => {
    setGenreError(false);
    setGenresLoading(true);
    let current = true;
    getGenres().then(({ data }) => { if (current) setGenres(data); })
      .catch(() => { if (current) { setGenres([]); setGenreError(true); } })
      .finally(() => { if (current) setGenresLoading(false); });
    return () => { current = false; };
  }, [lang, genreRetry]);

  useEffect(() => {
    const params = new URLSearchParams(catalogFilterKey);
    setQuery(params.get("q") ?? "");
    setGenreId(params.get("genreId") ?? "");
    setYear(params.get("year") ?? "");
    setMinRating(params.get("minRating") ?? "");
    setSort(params.get("sort") ?? "newest");
  }, [catalogFilterKey]);

  useEffect(() => {
    const params = new URLSearchParams(catalogFilterKey);
    const requestedPage = Number(catalogPage ?? 0);
    const validPage = Number.isSafeInteger(requestedPage) && requestedPage >= 0 && requestedPage <= MAX_PAGE;
    if (catalogPage !== null && !validPage) {
      const next = new URLSearchParams(window.location.search);
      next.set("page", "0");
      setSearchParams(next, { replace: true });
      return;
    }

    const request: MovieSearchParams = {
      q: params.get("q") || undefined,
      genreId: params.get("genreId") || undefined,
      year: params.get("year") || undefined,
      minRating: params.get("minRating") || undefined,
      sort: params.get("sort") || "newest",
      page: requestedPage,
      size: pageSize,
    };
    let current = true;
    setLoading(true);
    setError("");
    searchMovies(request).then(({ data }) => {
      if (!current) return;
      if (isPageOutOfRange(request.page, data.totalPages)) {
        const next = new URLSearchParams(window.location.search);
        next.set("page", String(getLastPageIndex(data.totalPages)));
        setSearchParams(next, { replace: true });
        return;
      }
      setResults(data);
    })
      .catch(() => { if (current) { setResults(null); setError(t("loadFilmsError")); } })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [catalogFilterKey, catalogPage, lang, retry, pageSize]);

  useEffect(() => {
    setTmdbResults([]);
    setTmdbError(false);
    if (tmdbQuery.length < 2) { setTmdbTotalPages(0); setTmdbLoading(false); return; }
    let current = true;
    setTmdbLoading(true);
    const timer = window.setTimeout(() => {
      searchTmdbMovies(tmdbQuery, tmdbSearchYear, tmdbPage, lang)
        .then(({ data }) => { if (current) { setTmdbResults(data.content); setTmdbTotalPages(data.totalPages); } })
        .catch(() => { if (current) setTmdbError(true); })
        .finally(() => { if (current) setTmdbLoading(false); });
    }, 250);
    return () => { current = false; window.clearTimeout(timer); };
  }, [tmdbQuery, tmdbSearchYear, tmdbPage, tmdbSearchRetry, lang]);

  useEffect(() => { setTmdbYearFilter(appliedTmdbYear); }, [appliedTmdbYear]);

  useEffect(() => {
    if (hasTitleQuery || !tmdbDiscoveryOpen) {
      setTmdbDiscoverLoading(false);
      return;
    }
    const params = new URLSearchParams(tmdbDiscoveryKey);
    const parsePositive = (value: string | null, max: number) => {
      if (!value || !/^\d+$/.test(value)) return undefined;
      const parsed = Number(value);
      return Number.isSafeInteger(parsed) && parsed > 0 && parsed <= max ? parsed : undefined;
    };
    const page = parsePositive(params.get("tmdbPage"), MAX_TMDB_PAGE) ?? 1;
    const genreId = parsePositive(params.get("tmdbGenreId"), 2_147_483_647);
    const rawYear = parsePositive(params.get("tmdbYear"), 2100);
    const year = rawYear !== undefined && rawYear >= 1888 ? rawYear : undefined;
    const minRating = params.get("tmdbMinRating");
    const rating = minRating && /^(?:[0-9](?:\.[0-9])?|10(?:\.0)?)$/.test(minRating) ? Number(minRating) : undefined;
    if (rating !== undefined && (rating < 0 || rating > 10)) return;
    let current = true;
    setTmdbDiscoverLoading(true);
    setTmdbDiscoverError(false);
    discoverTmdbMovies({ page, genreId, year, minRating: rating, language: lang })
      .then(({ data }) => { if (current) { setTmdbDiscoverResults(data.content); setTmdbDiscoverTotalPages(data.totalPages); } })
      .catch(() => { if (current) { setTmdbDiscoverResults([]); setTmdbDiscoverError(true); } })
      .finally(() => { if (current) setTmdbDiscoverLoading(false); });
    return () => { current = false; };
  }, [hasTitleQuery, tmdbDiscoveryKey, lang, tmdbDiscoverRetry, tmdbDiscoveryOpen]);

  useEffect(() => {
    const tmdbLocationChanged = tmdbDiscoveryKey !== tmdbParamSignatureRef.current;
    const returnedFromTitleQuery = titleQueryActiveRef.current && !hasTitleQuery;

    if (tmdbLocationChanged) {
      tmdbDiscoveryDismissedRef.current = false;
    }
    if (hasTitleQuery) {
      setTmdbDiscoveryOpen(false);
    } else if (!tmdbDiscoveryDismissedRef.current && (tmdbLocationChanged || returnedFromTitleQuery)) {
      setTmdbDiscoveryOpen(true);
    }

    tmdbParamSignatureRef.current = tmdbDiscoveryKey;
    titleQueryActiveRef.current = hasTitleQuery;
  }, [tmdbDiscoveryKey, hasTitleQuery]);

  useEffect(() => {
    if (!tmdbDiscoveryOpen || !focusDiscoveryOnOpenRef.current) return;
    focusDiscoveryOnOpenRef.current = false;
    if (tmdbReturn?.anchor.startsWith("tmdb-catalog-discovery-")) return;
    const frame = window.requestAnimationFrame(() => {
      const heading = tmdbDiscoveryHeadingRef.current;
      if (!heading) return;
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [tmdbDiscoveryOpen, tmdbReturn?.anchor]);

  useEffect(() => {
    const pending = pendingTmdbRetryFocus.current;
    if (!pending) return;
    if (pending.key !== location.key || (!hasTitleQuery && !tmdbDiscoveryOpen)) {
      pendingTmdbRetryFocus.current = null;
      return;
    }
    if (hasTitleQuery ? tmdbLoading : tmdbDiscoverLoading) return;
    pendingTmdbRetryFocus.current = null;
    const active = document.activeElement;
    if (active !== document.body && active !== pending.origin) return;
    const failed = hasTitleQuery ? tmdbError : tmdbDiscoverError;
    const heading = hasTitleQuery ? tmdbSearchHeadingRef.current : tmdbDiscoveryHeadingRef.current;
    const target = failed ? tmdbRetryButtonRef.current : heading;
    target?.focus();
  }, [hasTitleQuery, location.key, tmdbDiscoverError, tmdbDiscoverLoading, tmdbDiscoveryOpen, tmdbError, tmdbLoading]);

  const retryTmdbRequest = (origin: HTMLButtonElement) => {
    pendingTmdbRetryFocus.current = { key: location.key, origin };
    if (hasTitleQuery) {
      setTmdbLoading(true);
      setTmdbSearchRetry(value => value + 1);
    } else {
      setTmdbDiscoverLoading(true);
      setTmdbDiscoverRetry(value => value + 1);
    }
  };

  const turnTmdbSearchPage = (page: number) => {
    if (tmdbLoading || tmdbError || page < 1 || page > tmdbTotalPages) return;
    const next = new URLSearchParams(searchKey);
    if (page <= 1) next.delete("tmdbSearchPage");
    else next.set("tmdbSearchPage", String(page));
    setSearchParams(next);
  };

  const tmdbPreviewPath = (tmdbId: number) => {
    const params = new URLSearchParams(searchKey);
    params.set("tmdb", String(tmdbId));
    return `${path("/films")}?${params}`;
  };

  const importErrorRef = useRef<HTMLParagraphElement>(null);
  const renderTmdbAction = (id: number, titleAnchor: string, previewPath: string) => {
    if (!isAuth) return <Link className={styles.tmdbAdd} to={path("/login")} aria-describedby={titleAnchor}
      {...tmdbResultLink({ anchor: titleAnchor }, {
        returnTo: previewPath, cancelTo: `${location.pathname}${location.search}${location.hash}`,
      })}>{t("login")}</Link>;
    const pending = tmdbImportId === id;
    const errorId = failedId === id ? `${titleAnchor}-error` : undefined;
    return <div className={styles.importAction}>
      <button className={styles.tmdbAdd} type="button" disabled={!ready || (tmdbImportId !== null && !pending)}
        aria-busy={pending} aria-disabled={pending} aria-describedby={errorId ? `${titleAnchor} ${errorId}` : titleAnchor}
        onClick={event => {
          event.currentTarget.focus({ preventScroll: true });
          void addToWatchlist(id, searchKey, { filmResultOrigin: { anchor: titleAnchor } });
        }}>{pending ? t("loading") : t("tmdbAddToWatchlist")}</button>
      {errorId && <p className={styles.importError} id={errorId} role="alert" ref={importErrorRef}>{t("tmdbImportMovieError")}</p>}
    </div>;
  };

  useEffect(() => {
    const actions = importErrorRef.current?.parentElement;
    if (actions?.contains(document.activeElement)) actions.scrollIntoView({ block: "nearest" });
  }, [failedId]);

  useEffect(() => {
    let focusFrame: number | undefined;
    if (filtersExpanded && !filterWasOpen.current) {
      const activeOnOpen = document.activeElement;
      focusFrame = window.requestAnimationFrame(() => {
        focusFrame = window.requestAnimationFrame(() => {
          if (document.activeElement !== activeOnOpen) return;
          const firstControl = queryInputRef.current ?? filtersFormRef.current?.querySelector<HTMLElement>("select:not(:disabled), input:not(:disabled), button:not(:disabled)");
          firstControl?.focus();
        });
      });
    } else if (!filtersExpanded && filterWasOpen.current) {
      focusFrame = window.requestAnimationFrame(() => filterToggleRef.current?.focus());
    }
    filterWasOpen.current = filtersExpanded;
    return () => {
      if (focusFrame !== undefined) window.cancelAnimationFrame(focusFrame);
    };
  }, [filtersExpanded]);

  useEffect(() => {
    if (!filtersExpanded) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setFiltersExpanded(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [filtersExpanded]);

  const updateCatalogFilters = (filters: Record<(typeof catalogFilterKeys)[number], string>) => {
    const next = new URLSearchParams(searchKey);
    if ((next.get("q")?.trim() ?? "") !== filters.q || (next.get("year") ?? "") !== filters.year) next.delete("tmdbSearchPage");
    next.delete("page");
    for (const key of catalogFilterKeys) {
      const value = filters[key];
      if (value && !(key === "sort" && value === "newest")) next.set(key, value);
      else next.delete(key);
    }
    setSearchParams(next);
  };

  const applyFilters = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const filtersForm = filtersFormRef.current;
    if (filtersForm && event.currentTarget !== filtersForm && !filtersForm.reportValidity()) return;
    updateCatalogFilters({ q: query.trim(), genreId, year, minRating, sort });
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    if (submitter instanceof HTMLElement) {
      window.requestAnimationFrame(() => {
        if (submitter.isConnected && !submitter.matches(":disabled")) submitter.focus({ preventScroll: true });
      });
    }
  };

  const applyDesktopFilterChange = (event: React.ChangeEvent<HTMLFormElement>) => {
    if (!window.matchMedia("(min-width: 1400px)").matches) return;
    const form = event.currentTarget;
    if (!form.checkValidity()) return;
    const value = (id: string) => form.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`)?.value ?? "";
    updateCatalogFilters({
      q: query.trim(),
      genreId: value("film-search-genre"),
      year: value("film-search-year"),
      minRating: value("film-search-rating"),
      sort: value("film-search-sort"),
    });
  };

  const turnPage = (page: number) => {
    const next = new URLSearchParams(searchKey);
    next.set("page", String(page));
    setSearchParams(next);
  };

  const clearFilmQuery = () => {
    setQuery("");
    const next = new URLSearchParams(searchKey);
    next.delete("q");
    next.delete("page");
    next.delete("tmdbSearchPage");
    setSearchParams(next);
  };

  const updateTmdbDiscoveryFilter = (key: string, value: string) => {
    const next = new URLSearchParams(searchKey);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete("tmdbPage");
    setSearchParams(next);
  };

  const turnTmdbDiscoveryPage = (page: number) => {
    if (tmdbDiscoverLoading || tmdbDiscoverError || page < 1 || page > tmdbDiscoverTotalPages) return;
    const next = new URLSearchParams(searchKey);
    if (page <= 1) next.delete("tmdbPage");
    else next.set("tmdbPage", String(page));
    setSearchParams(next);
  };

  return <main className={styles.page} aria-labelledby="films-page-title" aria-busy={loading || genresLoading}>
    <div className={styles.shell}>
      <section className={`${styles.hero} ${filtersExpanded ? styles.heroFiltersOpen : ""}`}>
        <div className={styles.heroBar}>
          <Link className={styles.mobileBack} to={path("/home")} aria-label={t("home")}>←</Link>
          <div className={styles.heroTitle}>
            <p className={styles.eyebrow}>{t("searchEyebrow")}</p>
            <h1 id="films-page-title">{t("films")}</h1>
          </div>
          <button
            ref={filterToggleRef}
            className={styles.filterToggle}
            type="button"
            aria-controls="film-filter-controls"
            aria-expanded={filtersExpanded}
            aria-label={filtersExpanded ? t("close") : t("filters")}
            onClick={() => setFiltersExpanded(open => !open)}
          >
            <span className={styles.filterIcon} aria-hidden="true"><i className="fa-solid fa-sliders" /></span>
            <span className={styles.desktopFilterLabel}>{filtersExpanded ? t("close") : t("filters")}</span>
          </button>
          <div className={styles.filterSummary} aria-hidden="true">
            <span>{t("year")}</span><span className={styles.filterSummaryArrow}>⌄</span>
            <span>{t("rating")}</span><span className={styles.filterSummaryArrow}>⌄</span>
            <span>{t("genre")}</span>
          </div>
        </div>
        <p className={styles.heroIntro}>{t("searchIntro")}</p>
        <form className={styles.searchForm} onSubmit={applyFilters} aria-busy={loading}>
          <label className={styles.queryField} htmlFor="film-search-query">{t("searchFilms")}
            <input ref={queryInputRef} id="film-search-query" aria-label={t("searchFilms")} placeholder={t("searchFilmPlaceholder")} value={query} onChange={event => setQuery(event.target.value)} />
          </label>
          <button className={styles.submit} type="submit" aria-label={t("search")} aria-busy={loading}><i className="fa-solid fa-magnifying-glass" aria-hidden="true" /><span className={styles.submitLabel}>{t("search")}</span></button>
          {results && <p className={styles.catalogCount} role="status">{lang === "uk" ? "У каталозі" : results.totalElements === 1 ? "There is" : "There are"} {formatMovieCount(results.totalElements, lang)}.</p>}
        </form>
        {!hasTitleQuery && <button
          id="tmdb-discovery-toggle"
          ref={tmdbDiscoveryToggleRef}
          className={styles.tmdbDiscoveryToggle}
          type="button"
          aria-expanded={tmdbDiscoveryOpen}
          aria-controls="tmdb-discovery-panel"
          onClick={() => {
            const nextOpen = !tmdbDiscoveryOpen;
            tmdbDiscoveryDismissedRef.current = !nextOpen;
            focusDiscoveryOnOpenRef.current = nextOpen;
            setTmdbDiscoveryOpen(nextOpen);
          }}
        >{tmdbDiscoveryOpen ? t("tmdbDiscoverClose") : t("tmdbDiscoverOpen")}</button>}
      </section>

      <form ref={filtersFormRef} id="film-filter-controls" className={`${styles.filters} ${filtersExpanded ? styles.filtersOpen : ""}`} onSubmit={applyFilters} onChange={applyDesktopFilterChange} aria-label={t("filters")} aria-busy={genresLoading || loading}>
        <label htmlFor="film-search-year">{t("year")}
          <input id="film-search-year" type="number" min="1888" max="2100" placeholder={t("year")} value={year} onChange={event => setYear(event.target.value)} />
        </label>
        <label htmlFor="film-search-rating">{t("minRating")}
          <select id="film-search-rating" value={minRating} onChange={event => setMinRating(event.target.value)}>
          <option value="">{t("rating")}</option>
            <CatalogRatingOptions value={minRating} lang={lang} />
          </select>
        </label>
        <label htmlFor="film-search-genre">{t("genre")}
          <select id="film-search-genre" aria-busy={genresLoading} value={genreId} disabled={genresLoading || genreError} onChange={event => setGenreId(event.target.value)}>
            <option value="">{t("genre")}</option>
            {genres.map(genre => <option key={genre.id} value={genre.id}>{localizeGenreName(genre.name, lang)}</option>)}
          </select>
        </label>
        <label className={styles.sortField} htmlFor="film-search-sort">{t("sortBy")}
          <select id="film-search-sort" value={sort} onChange={event => setSort(event.target.value)}>
            <option value="newest">{t("sortNewest")}</option>
            <option value="oldest">{t("sortOldest")}</option>
            <option value="rating_desc">{t("sortBestRated")}</option>
            <option value="rating_asc">{t("sortLowestRated")}</option>
            <option value="title_asc">{t("sortTitle")}</option>
          </select>
        </label>
        <button className={styles.filterSubmit} type="submit">{t("applyFilters")}</button>
      </form>

      {genreError && <div data-search-retry="genres"><RetryNotice className={styles.alert} message={t("loadGenresError")} retryLabel={t("retry")} busy={genresLoading} onRetry={() => retrySearchRequest("genres")} /></div>}
      {hasTitleQuery && (loading || (!error && results?.content.length === 0)) && <div className={styles.catalogLookup}>
        {loading ? <p role="status">{t("loadingFilms")}</p> : <>
          <p>{t("noRewindMatches")}</p>
          <button className={styles.clearSearch} type="button" onClick={clearFilmQuery}>{t("clearSearch")}</button>
        </>}
      </div>}
      {!hasTitleQuery && (loading || (!error && results?.content.length === 0)) && <div className={`${styles.searchResultState} ${loading ? "" : styles.searchResultStateEmpty}`}>
        {loading && <p className="srOnly" role="status">{t("loadingFilms")}</p>}
        {(loading || (!error && results?.content.length === 0)) && <div className={`${styles.resultsBar} ${styles.skeletonResultsBar}`} aria-hidden="true"><p>{t("resultsCount")}: 0</p><span>1 / 1</span></div>}
        <div className={styles.grid} aria-hidden="true">{Array.from({ length: pageSize }, (_, item) => <div className={styles.card} key={item}>
          <div className={`${styles.posterLink} ${styles.skeleton}`} />
          <div className={`${styles.skeleton} ${styles.skeletonTitle}`} />
          <div className={`${styles.skeleton} ${styles.skeletonMeta}`} />
        </div>)}</div>
        {!loading && !error && results?.content.length === 0 && <div className={styles.emptyState}>
          <p className={styles.empty}>{t("noFilms")}</p>
          {tmdbQuery && <button className={styles.clearSearch} type="button" onClick={clearFilmQuery}>{t("clearSearch")}</button>}
        </div>}
      </div>}
      {error && <div data-search-retry="results"><RetryNotice className={styles.alert} message={error} retryLabel={t("retry")} busy={loading} onRetry={() => retrySearchRequest("results")} /></div>}
      {!loading && !error && results && <>
        <section className={styles.results} aria-label={t("films")} tabIndex={-1} data-search-results-focus="true" data-search-empty={results.content.length === 0 ? "true" : undefined}>
          <div className={styles.resultsBar}><p role="status">{t("resultsCount")}: {results.totalElements}</p>{results.totalPages > 0 && <span>{results.number + 1} / {results.totalPages}</span>}</div>
          <div className={styles.grid}>
          {results.content.map(movie => {
            const movieTitle = editorialText(movie.title, t("untitledFilm"));
            const anchor = `film-result-film-${movie.id}`;
            const returnLink = resultLink({ anchor }, catalogReturn);
            return <article className={styles.card} key={movie.id}>
              <Link id={anchor} className={styles.posterLink} to={path(`/films/${movie.id}`)} {...returnLink} aria-label={`${movieTitle} ${t("poster")}`}>
                <ResilientImage className={styles.poster} src={movie.photoUrl} alt={movieTitle} loading="lazy" decoding="async" responsiveTmdbPoster sizes="(min-width: 1400px) 174px, (min-width: 768px) 21vw, 79px" fallback={<span className={styles.posterFallback}>{movieTitle}</span>} />
                <span className={styles.posterHoverOverlay} data-poster-hover-overlay aria-hidden="true">
                  <span className={styles.posterActionTray} data-poster-action-tray>
                    <i className="fa-regular fa-eye" />
                    <i className="fa-regular fa-heart" />
                    <i className="fa-solid fa-ellipsis" />
                  </span>
                </span>
              </Link>
              <h2><Link to={path(`/films/${movie.id}`)} {...returnLink}>{movieTitle}</Link></h2>
              <p className={showResultRatings ? styles.ratingMeta : undefined}>
                {formatMovieYear(movie.releaseDate, t("unknownYear"))}{movie.rating != null && <> · ★ {movie.rating}{movie.ratingSource && ` ${movie.ratingSource}`}</>}
              </p>
            </article>;
          })}
          </div>
          {results.totalPages > 1 && <nav className={styles.pagination} aria-label={t("pagination")} aria-busy={loading}>
            <button
              className={styles.mobilePageControl}
              type="button"
              disabled={loading || results.number === 0}
              aria-label={t("previous")}
              onClick={() => turnPage(results.number - 1)}
            ><span aria-hidden="true">‹</span>{t("previous")}</button>
            {getVisiblePages(results.number, results.totalPages).map((item, index) => item.type === "ellipsis"
              ? <span key={`ellipsis-${index}`} aria-hidden="true">…</span>
              : <button
                key={item.value}
                className={styles.pageNumber}
                type="button"
                aria-label={`${t("page")} ${item.value + 1}`}
                aria-current={item.value === results.number ? "page" : undefined}
                disabled={loading}
                onClick={() => turnPage(item.value)}
              >{item.value + 1}</button>)}
            <button
              className={styles.mobilePageControl}
              type="button"
              disabled={loading || results.number + 1 >= results.totalPages}
              aria-label={t("next")}
              onClick={() => turnPage(results.number + 1)}
            >{t("next")}<span aria-hidden="true">›</span></button>
            <span className={styles.visuallyHidden} role="status">{t("page")} {results.number + 1} {t("of")} {results.totalPages}</span>
          </nav>}
        </section>
      </>}

      {/* Keep both requests parallel, but don't expose cards until the preceding grid has its height. */}
      {hasTitleQuery && <section className={styles.tmdbSection} aria-labelledby="tmdb-film-results-title" aria-busy={tmdbLoading}
        hidden={loading && (tmdbLoading || tmdbResults.length > 0)}>
        <div className={styles.tmdbHeading}>
          <div className={styles.queryHeading}>
            <h2 id="tmdb-film-results-title" ref={tmdbSearchHeadingRef} tabIndex={-1}>
              {lang === "uk" ? <>Результати TMDB за запитом «<bdi>{tmdbQuery}</bdi>»</> : <>TMDB results for “<bdi>{tmdbQuery}</bdi>”</>}
            </h2>
            <p className={styles.tmdbHint}>{t("tmdbSearchHint")}</p>
          </div>
          <a href="https://www.themoviedb.org" target="_blank" rel="noreferrer" aria-label="TMDB">TMDB</a>
        </div>
        {tmdbLoading && <p role="status" className={styles.tmdbStatus}>{t("loading")}</p>}
        {tmdbError && <div className={styles.alert} role="alert">{t("tmdbSearchError")} <button ref={tmdbRetryButtonRef} type="button" onClick={event => retryTmdbRequest(event.currentTarget)}>{t("retry")}</button></div>}
        {!tmdbLoading && !tmdbError && tmdbResults.length === 0 && <p className={styles.tmdbStatus}>{t("tmdbNoMatches")}</p>}
        {!tmdbLoading && !tmdbError && tmdbResults.length > 0 && <div className={styles.tmdbGrid}>
          {tmdbResults.map(movie => {
            const title = editorialText(movie.title, t("untitledFilm"));
            const previewPath = tmdbPreviewPath(movie.tmdbId);
            const posterAnchor = `tmdb-catalog-search-poster-${movie.tmdbId}`;
            const titleAnchor = `tmdb-catalog-search-title-${movie.tmdbId}`;
            return <article className={styles.tmdbCard} key={movie.tmdbId}>
              <Link id={posterAnchor} className={styles.tmdbPoster} to={previewPath} {...tmdbResultLink({ anchor: posterAnchor })} aria-label={`${title} · TMDB`}>
                <ResilientImage className={styles.poster} src={movie.posterUrl} alt="" loading="lazy" decoding="async" fallback={<span className={styles.posterFallback}>{title}</span>} />
              </Link>
              <h3><Link id={titleAnchor} to={previewPath} {...tmdbResultLink({ anchor: titleAnchor })}>{title}</Link></h3>
              <p>{formatMovieYear(movie.releaseDate, t("unknownYear"))} · TMDB</p>
              {movie.overview?.trim() && <p className={styles.tmdbOverview}>{movie.overview}</p>}
              {renderTmdbAction(movie.tmdbId, titleAnchor, previewPath)}
            </article>;
          })}
        </div>}
        {tmdbTotalPages > 1 && <nav className={styles.tmdbPagination} aria-label={t("tmdbSearchTitle")}>
          <button type="button" aria-disabled={tmdbLoading || tmdbError || tmdbPage <= 1} onClick={() => turnTmdbSearchPage(tmdbPage - 1)}>{t("previous")}</button>
          <span>{tmdbPage} / {tmdbTotalPages}</span>
          <button type="button" aria-disabled={tmdbLoading || tmdbError || tmdbPage >= tmdbTotalPages} onClick={() => turnTmdbSearchPage(tmdbPage + 1)}>{t("next")}</button>
        </nav>}
      </section>}

      {!hasTitleQuery && <section id="tmdb-discovery-panel" className={styles.tmdbSection} hidden={!tmdbDiscoveryOpen} aria-busy={tmdbDiscoverLoading} aria-labelledby="tmdb-discover-title">
        <div className={styles.tmdbHeading}>
          <div><h2 id="tmdb-discover-title" ref={tmdbDiscoveryHeadingRef} tabIndex={-1}>{t("tmdbDiscoverTitle")}</h2><p className={styles.tmdbHint}>{t("tmdbDiscoverHint")}</p></div>
          <div className={styles.tmdbHeadingActions}><a href="https://www.themoviedb.org" target="_blank" rel="noreferrer" aria-label="TMDB">TMDB</a><button type="button" aria-label={t("tmdbDiscoverClose")} onClick={() => {
            tmdbDiscoveryDismissedRef.current = true;
            focusDiscoveryOnOpenRef.current = false;
            setTmdbDiscoveryOpen(false);
            window.requestAnimationFrame(() => tmdbDiscoveryToggleRef.current?.focus());
          }}>×</button></div>
        </div>
        <div>
        <div className={styles.tmdbFilters} aria-label={t("filters")}>
          <label htmlFor="tmdb-discover-genre">{t("genre")}
            <select id="tmdb-discover-genre" value={searchParams.get("tmdbGenreId") ?? ""} disabled={genresLoading || genreError} onChange={event => updateTmdbDiscoveryFilter("tmdbGenreId", event.target.value)}>
              <option value="">{t("allGenres")}</option>
              {genres.filter(genre => Number.isSafeInteger(genre.tmdbId) && Number(genre.tmdbId) > 0).map(genre => <option key={genre.id} value={genre.tmdbId!}>{localizeGenreName(genre.name, lang)}</option>)}
            </select>
          </label>
          <label htmlFor="tmdb-discover-year">{t("year")}
            <input id="tmdb-discover-year" type="number" min="1888" max="2100" value={tmdbYearFilter} onChange={event => {
              const value = event.target.value;
              setTmdbYearFilter(value);
              if (!value || (/^\d{4}$/.test(value) && Number(value) >= 1888 && Number(value) <= 2100)) updateTmdbDiscoveryFilter("tmdbYear", value);
            }} />
          </label>
          <label htmlFor="tmdb-discover-rating">{t("minRating")}
            <select id="tmdb-discover-rating" value={searchParams.get("tmdbMinRating") ?? ""} onChange={event => updateTmdbDiscoveryFilter("tmdbMinRating", event.target.value)}>
              <option value="">{t("anyRating")}</option>
              {[5, 6, 7, 8].map(value => <option key={value} value={value}>{value}+</option>)}
            </select>
          </label>
        </div>
        {genreError && <p className={styles.tmdbStatus}>{t("loadGenresError")}</p>}
        {tmdbDiscoverLoading && <p role="status" className={styles.tmdbStatus}>{t("loading")}</p>}
        {tmdbDiscoverError && <div className={styles.alert} role="alert">{t("tmdbDiscoverError")} <button ref={tmdbRetryButtonRef} type="button" onClick={event => retryTmdbRequest(event.currentTarget)}>{t("retry")}</button></div>}
        {!tmdbDiscoverLoading && !tmdbDiscoverError && tmdbDiscoverResults.length === 0 && <p className={styles.tmdbStatus}>{t("tmdbDiscoverEmpty")}</p>}
        {!tmdbDiscoverLoading && !tmdbDiscoverError && tmdbDiscoverResults.length > 0 && <div className={styles.tmdbGrid}>
          {tmdbDiscoverResults.map(movie => {
            const title = editorialText(movie.title, t("untitledFilm"));
            const previewPath = tmdbPreviewPath(movie.tmdbId);
            const posterAnchor = `tmdb-catalog-discovery-poster-${movie.tmdbId}`;
            const titleAnchor = `tmdb-catalog-discovery-title-${movie.tmdbId}`;
            return <article className={styles.tmdbCard} key={movie.tmdbId}>
              <Link id={posterAnchor} className={styles.tmdbPoster} to={previewPath} {...tmdbResultLink({ anchor: posterAnchor })} aria-label={`${title} · TMDB`}>
                <ResilientImage className={styles.poster} src={movie.posterUrl} alt="" loading="lazy" decoding="async" fallback={<span className={styles.posterFallback}>{title}</span>} />
              </Link>
              <h3><Link id={titleAnchor} to={previewPath} {...tmdbResultLink({ anchor: titleAnchor })}>{title}</Link></h3>
              <p>{formatMovieYear(movie.releaseDate, t("unknownYear"))}{movie.voteAverage != null ? ` · ★ ${movie.voteAverage.toFixed(1)}` : ""} · TMDB</p>
              {movie.overview?.trim() && <p className={styles.tmdbOverview}>{movie.overview}</p>}
              {renderTmdbAction(movie.tmdbId, titleAnchor, previewPath)}
            </article>;
          })}
        </div>}
        {tmdbDiscoverTotalPages > 0 && <nav className={styles.tmdbPagination} aria-label={t("tmdbDiscoverTitle")}>
          <button type="button" aria-disabled={tmdbDiscoverLoading || tmdbDiscoverError || tmdbDiscoveryPage <= 1} onClick={() => turnTmdbDiscoveryPage(tmdbDiscoveryPage - 1)}>{t("previous")}</button>
          <span>{tmdbDiscoveryPage}</span>
          <button type="button" aria-disabled={tmdbDiscoverLoading || tmdbDiscoverError || tmdbDiscoveryPage >= tmdbDiscoverTotalPages} onClick={() => turnTmdbDiscoveryPage(tmdbDiscoveryPage + 1)}>{t("next")}</button>
        </nav>}
        <p className={styles.tmdbAttribution}>{t("tmdbAttribution")}</p>
        </div>
      </section>}
    </div>
  </main>;
}
