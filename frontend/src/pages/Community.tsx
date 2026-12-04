import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import CommunityMemberCard from "../components/community/CommunityMemberCard";
import RetryButton from "../components/RetryButton";
import RetryNotice from "../components/RetryNotice";
import { getDirectoryUsers, getHqUsers, getPopularReviewers, type CommunityUserPage, type PopularReviewer } from "../api/social.api";
import { useLocale } from "../i18n";
import { getLastPageIndex, isPageOutOfRange } from "../utils/pagination";
import { FollowActionsProvider } from "../context/FollowActionsContext";
import { useFilmResultReturn } from "../hooks/useFilmResultReturn";
import styles from "./Community.module.css";

type CommunitySection = "reviewers" | "hq" | "directory";
type CommunitySectionErrors = Partial<Record<CommunitySection, true>>;
type PendingResultsFocus = { section: CommunitySection | null; origin: HTMLElement; firstNewMember?: number };
type DirectoryResults = { key: string; pages: CommunityUserPage[] };

export default function Community() {
  const { path, t, lang } = useLocale();
  const [searchParams, setSearchParams] = useSearchParams();
  const directorySearch = searchParams.get("q")?.trim() ?? "";
  const requestedPage = Number(searchParams.get("page") ?? 1);
  const directoryPage = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage - 1 : 0;
  const reviewerParams = new URLSearchParams();
  if (directorySearch) reviewerParams.set("returnQuery", directorySearch);
  if (directoryPage > 0) reviewerParams.set("returnPage", String(directoryPage + 1));
  const [directoryPageSize, setDirectoryPageSize] = useState(() => window.matchMedia("(max-width: 767px)").matches ? 14 : 16);
  const directoryKey = JSON.stringify([lang, directorySearch, directoryPageSize]);
  const [reviewers, setReviewers] = useState<PopularReviewer[]>([]);
  const [hqUsers, setHqUsers] = useState<CommunityUserPage | null>(null);
  const directoryCache = useRef<DirectoryResults | null>(null);
  const [directoryResults, setDirectoryResults] = useState<DirectoryResults | null>(null);
  const directoryPages = directoryResults?.key === directoryKey ? directoryResults.pages.slice(0, directoryPage + 1) : [];
  const directory = directoryPages.at(-1) ?? null;
  const directoryMembers = [...new Map(directoryPages.flatMap(page => page.content.map(member => [member.id, member] as const))).values()];
  const [showDirectorySearch, setShowDirectorySearch] = useState(false);
  const [directoryQuery, setDirectoryQuery] = useState(directorySearch);
  const [sectionLoading, setSectionLoading] = useState<Record<CommunitySection, boolean>>({ reviewers: true, hq: true, directory: true });
  const [sectionErrors, setSectionErrors] = useState<CommunitySectionErrors>({});
  const { rememberResult } = useFilmResultReturn(!sectionLoading.directory && directory !== null, "community-directory-member-");
  const [attempt, setAttempt] = useState(0);
  const [sectionAttempts, setSectionAttempts] = useState<Record<CommunitySection, number>>({ reviewers: 0, hq: 0, directory: 0 });
  const searchToggleRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const resultsFocus = useRef<PendingResultsFocus | null>(null);
  const globalErrorRef = useRef<HTMLParagraphElement>(null);
  const clearResultsFocus = useCallback(() => {
    resultsFocus.current = null;
  }, []);

  useEffect(() => {
    clearResultsFocus();
    setDirectoryQuery(directorySearch);
  }, [lang, directorySearch, clearResultsFocus]);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const updateDirectoryPageSize = () => {
      const nextSize = media.matches ? 14 : 16;
      if (directoryPageSize === nextSize) return;
      clearResultsFocus();
      setDirectoryPageSize(nextSize);
    };
    media.addEventListener("change", updateDirectoryPageSize);
    return () => media.removeEventListener("change", updateDirectoryPageSize);
  }, [directoryPageSize, clearResultsFocus]);

  useEffect(() => {
    const pending = resultsFocus.current;
    if (!pending) return;
    if (pending.section ? sectionLoading[pending.section] : Object.values(sectionLoading).some(Boolean)) return;
    if ((pending.section === null || pending.section === "hq") && !sectionErrors.hq && hqUsers === null) return;
    if ((pending.section === null || pending.section === "directory") && !sectionErrors.directory && directory === null) return;
    const frame = window.requestAnimationFrame(() => {
      if (resultsFocus.current !== pending) return;
      resultsFocus.current = null;
      const active = document.activeElement;
      if (active && active !== document.body && active !== pending.origin) return;
      if (pending.section) {
        const section = document.querySelector<HTMLElement>(`[data-community-section="${pending.section}"]`);
        if (sectionErrors[pending.section]) {
          section?.querySelector<HTMLButtonElement>("[data-retry-button]")?.focus();
        } else {
          const member = pending.firstNewMember === undefined ? undefined
            : section?.querySelectorAll<HTMLAnchorElement>("[data-network-member-id] > a:first-child")[pending.firstNewMember];
          if (member) {
            member.scrollIntoView({ block: "nearest", behavior: "instant" });
            member.focus({ preventScroll: true });
          } else if (!pending.origin.isConnected) {
            document.getElementById(`community-${pending.section}`)?.focus();
          }
        }
      } else if (Object.keys(sectionErrors).length > 0) {
        globalErrorRef.current?.querySelector<HTMLButtonElement>("[data-retry-button]")?.focus();
      } else {
        document.getElementById("community-hq")?.focus();
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [sectionLoading, sectionErrors, hqUsers, directory, lang]);

  useEffect(() => {
    let current = true;
    setSectionLoading(value => ({ ...value, reviewers: true }));
    setSectionErrors(value => { const next = { ...value }; delete next.reviewers; return next; });
    setReviewers([]);
    getPopularReviewers()
      .then(({ data }) => { if (current) setReviewers(data); })
      .catch(() => { if (current) setSectionErrors(value => ({ ...value, reviewers: true })); })
      .finally(() => { if (current) setSectionLoading(value => ({ ...value, reviewers: false })); });
    return () => { current = false; };
  }, [lang, attempt, sectionAttempts.reviewers]);

  useEffect(() => {
    let current = true;
    setSectionLoading(value => ({ ...value, hq: true }));
    setSectionErrors(value => { const next = { ...value }; delete next.hq; return next; });
    setHqUsers(null);
    getHqUsers()
      .then(({ data }) => { if (current) setHqUsers(data); })
      .catch(() => { if (current) setSectionErrors(value => ({ ...value, hq: true })); })
      .finally(() => { if (current) setSectionLoading(value => ({ ...value, hq: false })); });
    return () => { current = false; };
  }, [lang, attempt, sectionAttempts.hq]);

  useEffect(() => {
    let current = true;
    setSectionLoading(value => ({ ...value, directory: true }));
    setSectionErrors(value => { const next = { ...value }; delete next.directory; return next; });

    const fetchDirectory = async () => {
      const cached = directoryCache.current;
      let pages = cached?.key === directoryKey ? cached.pages.slice(0, directoryPage) : [];
      let nextPage = pages.length;
      try {
        while (current) {
          const { data } = await getDirectoryUsers(directorySearch, nextPage, directoryPageSize);
          if (!current) return;
          if (isPageOutOfRange(nextPage, data.totalPages)) {
            nextPage = getLastPageIndex(data.totalPages);
            pages = pages.slice(0, nextPage);
            continue;
          }
          pages = [...pages, data];
          const results = { key: directoryKey, pages };
          directoryCache.current = results;
          setDirectoryResults(results);
          const lastPage = getLastPageIndex(data.totalPages);
          if (nextPage >= lastPage && directoryPage > lastPage) {
            setSearchParams(params => {
              const next = new URLSearchParams(params);
              if (lastPage === 0) next.delete("page");
              else next.set("page", String(lastPage + 1));
              return next;
            }, { replace: true });
          }
          if (nextPage >= directoryPage || nextPage >= lastPage) break;
          nextPage += 1;
        }
      } catch {
        if (current) setSectionErrors(value => ({ ...value, directory: true }));
      } finally {
        if (current) setSectionLoading(value => ({ ...value, directory: false }));
      }
    };

    void fetchDirectory();
    return () => { current = false; };
  }, [attempt, directoryKey, directoryPage, directoryPageSize, directorySearch, sectionAttempts.directory, setSearchParams]);

  const changeDirectorySearch = (query: string) => {
    if (query === directorySearch) return;
    clearResultsFocus();
    setSearchParams(params => {
      if (query) params.set("q", query);
      else params.delete("q");
      params.delete("page");
      return params;
    });
  };

  const submitDirectorySearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    changeDirectorySearch(directoryQuery.trim());
  };

  const retrySection = (section: CommunitySection) => {
    const origin = document.activeElement;
    const firstNewMember = section === "directory" && directoryPage > 0 ? directoryMembers.length : undefined;
    resultsFocus.current = origin instanceof HTMLElement ? { section, origin, firstNewMember } : null;
    setSectionAttempts(current => ({ ...current, [section]: current[section] + 1 }));
  };

  const retryAllSections = () => {
    resultsFocus.current = document.activeElement instanceof HTMLElement ? { section: null, origin: document.activeElement } : null;
    setAttempt(value => value + 1);
  };

  const allSectionsLoading = Object.values(sectionLoading).some(Boolean);

  return <FollowActionsProvider><main className={styles.page} aria-labelledby="community-title" aria-busy={allSectionsLoading}>
    <div className={styles.shell}>
      <section className={styles.hero} aria-labelledby="community-title">
        <h1 id="community-title" className={styles.srOnly}>{t("community")}</h1>
        <p>{t("communitySubtitle")}</p>
      </section>
      {allSectionsLoading && <p className={styles.loading} role="status">{t("loading")}</p>}
      {Object.keys(sectionErrors).length > 0 && <p className={styles.alert} ref={globalErrorRef} tabIndex={-1} role="alert">{t("loadCommunityError")} <RetryButton label={t("retry")} onClick={retryAllSections} /></p>}
      <div className={styles.grid}>
        <section className={styles.card} data-community-section="hq" aria-labelledby="community-hq" aria-busy={sectionLoading.hq}>
          <div className={styles.cardHeading}><h2 id="community-hq" tabIndex={-1}>{t("featuredMembers")}</h2></div>
          {sectionLoading.hq ? <p className={styles.loading} role="status">{t("loading")}</p> : sectionErrors.hq ? <RetryNotice className={styles.sectionStatus} message={t("loadCommunityError")} retryLabel={t("retry")} onRetry={() => retrySection("hq")} /> : !hqUsers || hqUsers.content.length === 0 ? <p className={styles.empty}>{t("noFeaturedMembers")}</p> : <ul className={`${styles.list} ${styles.showcaseList}`}>{hqUsers.content.slice(0, 5).map(member => <CommunityMemberCard key={member.id} user={member} showcase />)}</ul>}
        </section>
        <section className={styles.card} data-community-section="reviewers" aria-labelledby="community-reviewers" aria-busy={sectionLoading.reviewers}>
          <div className={styles.cardHeading}><div className={styles.headingRow}><h2 id="community-reviewers" tabIndex={-1}>{t("popularThisWeek")}</h2><Link to={{ pathname: path("/community/reviewers"), search: reviewerParams.toString() }}>{t("viewAll")}</Link></div></div>
          {sectionLoading.reviewers ? <p className={styles.loading} role="status">{t("loading")}</p> : sectionErrors.reviewers ? <RetryNotice className={styles.sectionStatus} message={t("loadCommunityError")} retryLabel={t("retry")} onRetry={() => retrySection("reviewers")} /> : reviewers.length === 0 ? <p className={styles.empty}>{t("noPopularReviewers")}</p> : <ul className={`${styles.list} ${styles.showcaseList}`}>{reviewers.slice(0, 5).map(reviewer => <CommunityMemberCard key={reviewer.id} user={reviewer} showcase />)}</ul>}
        </section>
        <section className={`${styles.card} ${styles.directoryCard}`} data-community-section="directory" aria-labelledby="community-directory" aria-busy={sectionLoading.directory}>
          <h2 id="community-directory" className={styles.srOnly} tabIndex={-1}>{t("allUsers")}</h2>
          <button ref={searchToggleRef} className={styles.directorySearchToggle} type="button" aria-expanded={showDirectorySearch} aria-controls={showDirectorySearch ? "community-user-search-form" : undefined} onClick={() => setShowDirectorySearch(value => !value)}>{t("searchUsers")}</button>
          {showDirectorySearch && <form id="community-user-search-form" className={styles.searchForm} onSubmit={submitDirectorySearch} onKeyDown={event => {
            if (event.key !== "Escape") return;
            event.preventDefault();
            setShowDirectorySearch(false);
            searchToggleRef.current?.focus();
          }}>
            <label htmlFor="community-user-search">{t("searchUsers")}</label>
            <div><input id="community-user-search" ref={searchInputRef} autoFocus aria-label={t("searchUsers")} value={directoryQuery} onChange={event => setDirectoryQuery(event.target.value)} placeholder={t("searchUsers")} /><button type="submit">{t("search")}</button></div>
          </form>}
          {directorySearch && <div className={styles.activeSearch}>
            <p>{t("communitySearchResults").replace("{query}", () => directorySearch)}</p>
            <button type="button" onClick={() => {
              changeDirectorySearch("");
              (searchInputRef.current ?? searchToggleRef.current)?.focus();
            }}>{t("clearSearch")}</button>
          </div>}
          {directoryMembers.some(member => member.watchedCount !== undefined) && <div className={styles.directoryMetricsHeading} aria-hidden="true"><span>{t("watched")}</span><span>{t("searchLists")}</span><span>{t("likes")}</span></div>}
          {directoryMembers.length > 0 && <ul className={styles.list}>{directoryMembers.map(member => {
            const anchor = `community-directory-member-${member.id}`;
            return <CommunityMemberCard key={member.id} user={member} profileLink={{ id: anchor, onClick: rememberResult({ anchor }) }} />;
          })}</ul>}
          {sectionLoading.directory && !directory && <p className={styles.loading} role="status">{t("loading")}</p>}
          {sectionErrors.directory && <RetryNotice className={styles.sectionStatus} message={t("loadCommunityError")} retryLabel={t("retry")} onRetry={() => retrySection("directory")} />}
          {!sectionLoading.directory && !sectionErrors.directory && directoryMembers.length === 0 && <p className={styles.empty}>{t("noUsers")}</p>}
          {!sectionErrors.directory && directory && directory.number + 1 < directory.totalPages && <button className={styles.viewMore} type="button" aria-busy={sectionLoading.directory} aria-disabled={sectionLoading.directory || undefined} onClick={event => {
            if (sectionLoading.directory) return;
            const origin = event.currentTarget;
            resultsFocus.current = document.activeElement === origin
              ? { section: "directory", origin, firstNewMember: directoryMembers.length }
              : null;
            setSearchParams(params => {
              params.set("page", String(directory.number + 2));
              return params;
            }, { replace: true });
          }}>{sectionLoading.directory ? t("loading") : t("communityViewMore")}</button>}
        </section>
      </div>
    </div>
  </main></FollowActionsProvider>;
}
