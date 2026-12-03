import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getPopularReviewers, getPopularReviewersPage, type PopularReviewer, type PopularReviewerPage } from "../api/social.api";
import UserFollowRow from "../components/UserFollowRow";
import { FollowActionsProvider } from "../context/FollowActionsContext";
import RetryNotice from "../components/RetryNotice";
import { formatReviewCount, useLocale } from "../i18n";
import { getLastPageIndex, isPageOutOfRange } from "../utils/pagination";
import { getUserIdentity, getUserInitial } from "../utils/userIdentity";
import styles from "./PopularReviewers.module.css";

const PAGE_SIZE = 10;
const API_SIZE = 24;

type PageItem = number | "ellipsis";

function getPageItems(currentPage: number, totalPages: number): PageItem[] {
  const lastPage = totalPages - 1;
  if (totalPages <= 5) return Array.from({ length: totalPages }, (_, index) => index);
  if (currentPage <= 1) return [0, 1, 2, "ellipsis", lastPage];
  if (currentPage >= lastPage - 1) return [0, "ellipsis", lastPage - 2, lastPage - 1, lastPage];

  const items: PageItem[] = [0];
  if (currentPage > 2) items.push("ellipsis");
  items.push(currentPage - 1, currentPage, currentPage + 1);
  if (currentPage < lastPage - 2) items.push("ellipsis");
  items.push(lastPage);
  return items;
}

export default function PopularReviewers() {
  const { lang, path, t } = useLocale();
  const [searchParams, setSearchParams] = useSearchParams();
  const profileSource = { reviewerSearch: searchParams.toString() };
  const query = searchParams.get("q")?.trim().slice(0, 80) ?? "";
  const requestedPage = Number(searchParams.get("page") ?? 1);
  const pageIndex = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage - 1 : 0;
  const fromReviews = searchParams.get("from") === "reviews";
  const returnParams = new URLSearchParams();
  const returnQuery = searchParams.get("returnQuery")?.trim();
  const returnPage = Number(searchParams.get("returnPage") ?? 1);
  if (fromReviews && searchParams.get("returnSort") === "recent") returnParams.set("sort", "recent");
  if (!fromReviews && returnQuery) returnParams.set("q", returnQuery);
  if (Number.isSafeInteger(returnPage) && returnPage > 1) returnParams.set("page", String(returnPage));
  const [reviewers, setReviewers] = useState<PopularReviewer[]>([]);
  const [results, setResults] = useState<{ query: string; page: PopularReviewerPage } | null>(null);
  const reviewersPage = results?.query === query ? results.page : null;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterDraft, setFilterDraft] = useState({ query, value: query });
  const filterValue = filterDraft.query === query ? filterDraft.value : query;
  const debounceQuery = useRef<string | null>(null);
  const loadedMembersLang = useRef<string | null>(null);
  const filterButtonRef = useRef<HTMLButtonElement>(null);
  const desktopFilterRef = useRef<HTMLButtonElement>(null);
  const resultsRef = useRef<HTMLElement>(null);
  const retryFocus = useRef<{ origin: HTMLElement; lang: string } | null>(null);

  useEffect(() => {
    retryFocus.current = null;
  }, [lang]);

  useEffect(() => {
    const pending = retryFocus.current;
    if (!pending || loading) return;
    const frame = window.requestAnimationFrame(() => {
      if (retryFocus.current !== pending) return;
      retryFocus.current = null;
      if (pending.lang !== lang) return;
      const active = document.activeElement;
      if (active !== document.body && active !== pending.origin) return;
      if (error) resultsRef.current?.querySelector<HTMLButtonElement>("[data-retry-button]")?.focus();
      else resultsRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [lang, loading, error, reviewersPage]);

  const retryLoad = () => {
    if (document.activeElement instanceof HTMLElement) retryFocus.current = { origin: document.activeElement, lang };
    setLoading(true);
    setError(false);
    setRetryAttempt(attempt => attempt + 1);
  };

  useEffect(() => {
    let current = true;
    let redirected = false;
    setLoading(true);
    setError(false);
    const fetchDirectory = () => {
      const members = loadedMembersLang.current === lang ? null : getPopularReviewers(API_SIZE);
      Promise.all([members, getPopularReviewersPage(pageIndex, PAGE_SIZE, query)])
        .then(([membersResponse, pageResponse]) => {
          if (!current) return;
          if (membersResponse) {
            setReviewers(membersResponse.data);
            loadedMembersLang.current = lang;
          }
          const data = pageResponse.data;
          if (isPageOutOfRange(pageIndex, data.totalPages)) {
            redirected = true;
            setSearchParams(params => {
              const next = new URLSearchParams(params);
              const last = getLastPageIndex(data.totalPages);
              if (last === 0) next.delete("page");
              else next.set("page", String(last + 1));
              return next;
            }, { replace: true });
            return;
          }
          setResults({ query, page: data });
        })
        .catch(() => { if (current) setError(true); })
        .finally(() => { if (current && !redirected) setLoading(false); });
    };
    const debounce = debounceQuery.current === query;
    debounceQuery.current = null;
    const timer = debounce ? window.setTimeout(fetchDirectory, 250) : undefined;
    if (!debounce) fetchDirectory();
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [lang, pageIndex, query, retryAttempt, setSearchParams]);

  const changeFilter = (value: string) => {
    const nextQuery = value.trim();
    setFilterDraft({ query: nextQuery, value });
    if (nextQuery === query) return;
    retryFocus.current = null;
    setLoading(true);
    debounceQuery.current = nextQuery;
    setSearchParams(params => {
      const next = new URLSearchParams(params);
      if (nextQuery) next.set("q", nextQuery);
      else next.delete("q");
      next.delete("page");
      return next;
    }, { replace: true });
  };

  const page = reviewersPage?.number ?? 0;
  const loadPage = (nextPage: number) => {
    if (nextPage === page || loading) return;
    setLoading(true);
    setSearchParams(params => {
      const next = new URLSearchParams(params);
      if (nextPage === 0) next.delete("page");
      else next.set("page", String(nextPage + 1));
      return next;
    }, { replace: true });
  };
  const showSkeleton = loading && (!reviewersPage || retryFocus.current !== null);
  const visibleReviewers = reviewersPage?.content ?? [];

  const closeFilter = () => {
    setFilterOpen(false);
    changeFilter("");
    window.requestAnimationFrame(() => {
      const button = window.matchMedia("(max-width: 767px)").matches ? filterButtonRef.current : desktopFilterRef.current;
      button?.focus();
    });
  };
  const toggleFilter = () => {
    if (filterOpen) closeFilter();
    else setFilterOpen(true);
  };

  return <FollowActionsProvider><main className={styles.page} aria-labelledby="popular-reviewers-title" aria-busy={loading}>
    <header className={styles.hero}>
      <div className={styles.toolbar}>
        <Link className={styles.toolbarButton} to={{ pathname: path(fromReviews ? "/reviews" : "/community"), search: returnParams.toString() }} aria-label={t(fromReviews ? "backToReviews" : "community")}><img className={styles.toolbarBackIcon} src="/images/popular-reviewers-back.png" alt="" /></Link>
        <span className={styles.toolbarTitle} aria-hidden="true">{t("popularReviewers")}</span>
        <button ref={filterButtonRef} className={styles.toolbarButton} type="button" aria-label={t("filterReviewers")} aria-expanded={filterOpen} aria-controls={filterOpen ? "reviewer-filter-panel" : undefined} onClick={toggleFilter}><img className={styles.toolbarFilterIcon} src="/images/popular-reviewers-filter.png" alt="" /></button>
      </div>
      <div className={styles.heroCopy}>
        <h1 id="popular-reviewers-title">{t("popularReviewers")}</h1>
        <p>{t("popularReviewersIntro")}</p>
      </div>
    </header>

    <section ref={resultsRef} className={styles.shell} aria-labelledby="popular-reviewers-title" aria-busy={loading} tabIndex={-1}>
      <div className={styles.sectionHeading}>
        <h2>{t("popularReviewers")}</h2>
        <div className={styles.desktopControls}>
          <span>{t("sortByPopularity")}</span>
          <button ref={desktopFilterRef} className={styles.desktopFilter} type="button" aria-expanded={filterOpen} aria-controls={filterOpen ? "reviewer-filter-panel" : undefined} onClick={toggleFilter}>{t("filterReviewers")}</button>
        </div>
      </div>
      {filterOpen && <div id="reviewer-filter-panel" className={styles.filterPanel} role="search">
        <label className="srOnly" htmlFor="popular-reviewers-filter">{t("searchReviewersOnPage")}</label>
        <input id="popular-reviewers-filter" type="search" maxLength={80} autoFocus value={filterValue} placeholder={t("searchReviewersOnPage")} onChange={event => changeFilter(event.target.value)} onKeyDown={event => {
          if (event.key === "Escape") { event.preventDefault(); closeFilter(); }
        }} />
        <p>{t("searchReviewersCurrentPage")}</p>
      </div>}
      {showSkeleton && <><p className="srOnly" role="status">{t("loading")}</p><div className={styles.table} aria-hidden="true">{Array.from({ length: PAGE_SIZE }, (_, item) => <div className={styles.skeletonRow} key={item}><div className={styles.skeletonAvatar} /><div className={styles.skeletonLine} /></div>)}</div></>}
      {!loading && error && <RetryNotice className={styles.status} message={t("loadCommunityError")} retryLabel={t("retry")} onRetry={retryLoad} />}
      {!loading && !error && reviewersPage?.totalElements === 0 && <p className={styles.empty}>{query ? t("noReviewerMatches") : t("noPopularReviewers")}</p>}
      {!showSkeleton && !error && visibleReviewers.length > 0 && <div className={styles.table}>
        <div className={styles.columnHeadings} aria-hidden="true"><span>{t("name")}</span><span>{t("watched")}</span><span>{t("searchLists")}</span><span>{t("likes")}</span><span /></div>
        <ul id="reviewer-list" className={styles.list}>
          {visibleReviewers.map(reviewer => {
            const reviewCount = reviewer.reviewCount;
            const hasMetrics = reviewCount != null && reviewer.watchedCount != null && reviewer.listCount != null;
            return <UserFollowRow key={reviewer.id} user={reviewer} href={path(`/users/${reviewer.id}`)} linkState={profileSource}
              subtitle={hasMetrics ? formatReviewCount(reviewCount, lang) : `${reviewer.likes} ${t("likes")}`}
              reviewerMetrics={hasMetrics ? { watched: reviewer.watchedCount!, lists: reviewer.listCount!, likes: reviewer.likes } : undefined}
              showMobileMoreAction
              avatarFallback="silhouette"
              figmaReviewerActions
              label={getUserIdentity(reviewer, t("someone"))} />;
          })}
        </ul>
      </div>}
      {!showSkeleton && !error && reviewersPage && reviewersPage.totalPages > 1 && <nav className={styles.pagination} aria-label={t("communityUsersPagination")} aria-busy={loading}>
        {getPageItems(page, reviewersPage.totalPages).map((item, index) => item === "ellipsis"
          ? <span aria-hidden="true" key={`ellipsis-${index}`}>…</span>
          : <button key={item} type="button" aria-current={page === item ? "page" : undefined} aria-disabled={loading || undefined} onClick={() => loadPage(item)}>{item + 1}</button>)}
      </nav>}
      {!showSkeleton && !error && !query && reviewers.length > PAGE_SIZE && <section className={styles.popularMembers} aria-labelledby="popular-members-title">
        <div className={styles.popularMembersHeading}><h2 id="popular-members-title">{t("popularMembers")}</h2><Link to={path("/community")}>{t("homeMore")}</Link></div>
        <div className={styles.popularMembersRail}>
          {reviewers.slice(PAGE_SIZE, API_SIZE).map(member => <Link key={member.id} to={path(`/users/${member.id}`)} state={profileSource} aria-label={getUserIdentity(member, t("someone"))}>
            {member.avatarUrl ? <img src={member.avatarUrl} alt="" loading="lazy" /> : <span aria-hidden="true">{getUserInitial(member)}</span>}
          </Link>)}
        </div>
      </section>}
    </section>
  </main></FollowActionsProvider>;
}
