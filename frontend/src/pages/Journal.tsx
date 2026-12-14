import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { getJournal, getJournalArchive, type JournalArticle, type JournalArchiveEntry } from "../api/journal.api";
import Pagination from "../components/Pagination";
import { useFilmResultReturn } from "../hooks/useFilmResultReturn";
import ResilientImage from "../components/ResilientImage";
import JournalCover from "../components/journal/JournalCover";
import RetryNotice from "../components/RetryNotice";
import { editorialText, formatArchiveMonth, formatJournalFeedDate, localizeJournalCategory, useLocale } from "../i18n";
import { safeHttpUrl } from "../utils/externalUrl";
import { getLastPageIndex, isPageOutOfRange } from "../utils/pagination";
import { isJournalCategory, journalCategories } from "../utils/journalCategories";
import styles from "./Journal.module.css";

const MAX_JOURNAL_PAGE = 1000;

export default function Journal() {
  const { lang, path, t } = useLocale();
  const { key: locationKey, state } = useLocation();
  const returnSlug = typeof state?.journalArticleSlug === "string" ? state.journalArticleSlug : null;
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedCategory = searchParams.get("category") ?? "";
  const category = isJournalCategory(requestedCategory) ? requestedCategory : "";
  const year = Number(searchParams.get("year"));
  const month = Number(searchParams.get("month"));
  const archiveMonth = useMemo(() => Number.isInteger(year) && year >= 1900 && year <= 9999
    && Number.isInteger(month) && month >= 1 && month <= 12 ? { year, month } : undefined, [year, month]);
  const requestedPage = Number(searchParams.get("page"));
  const page = Number.isSafeInteger(requestedPage) ? Math.min(MAX_JOURNAL_PAGE, Math.max(0, requestedPage)) : 0;
  const journalReturn = { journalSearch: searchParams.toString() };
  const [articles, setArticles] = useState<JournalArticle[]>([]);
  const [archive, setArchive] = useState<JournalArchiveEntry[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [hasLoadedFeed, setHasLoadedFeed] = useState(false);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [archiveLoading, setArchiveLoading] = useState(true);
  const { result: historyStory, rememberResult } = useFilmResultReturn(!loading && !archiveLoading, "journal-story-");
  const [archiveError, setArchiveError] = useState(false);
  const [archiveAttempt, setArchiveAttempt] = useState(0);
  const contentRef = useRef<HTMLElement>(null);
  const archiveRef = useRef<HTMLElement>(null);
  const pageTitleRef = useRef<HTMLHeadingElement>(null);
  const archiveTitleRef = useRef<HTMLHeadingElement>(null);
  const categoryRef = useRef<HTMLSelectElement>(null);
  const returnArticleRef = useRef<HTMLAnchorElement>(null);
  const restoredLocation = useRef<string | null>(null);
  const focusFeedAfterRetry = useRef(false);
  const focusArchiveAfterRetry = useRef(false);
  const focusAfterFilterReset = useRef(false);
  const retryOrigin = useRef<{ feed: Element | null; archive: Element | null }>({ feed: null, archive: null });
  const feedResultReady = useRef(false);
  const [featureCover, setFeatureCover] = useState<{ key: string; wide: boolean } | null>(null);
  const entirelyEmpty = !loading && !error && !archiveLoading && !archiveError
    && articles.length === 0 && archive.length === 0 && !category && !archiveMonth;
  const initialLoading = loading && !hasLoadedFeed;
  const featureCoverKey = JSON.stringify([lang, page, category, archiveMonth?.year, archiveMonth?.month, articles[0]?.id, articles[0]?.coverUrl]);
  const currentFeatureCoverKey = useRef(featureCoverKey);
  currentFeatureCoverKey.current = featureCoverKey;

  const changeFeed = (changes: Partial<Record<"category" | "year" | "month" | "page", string | null>>, replace = false) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setSearchParams(next, { replace });
  };

  const rememberFilterReset = () => {
    focusAfterFilterReset.current = true;
    feedResultReady.current = false;
  };

  useEffect(() => {
    if (!focusAfterFilterReset.current || category || archiveMonth) return;
    if (!entirelyEmpty && (loading || archiveLoading || !feedResultReady.current)) return;
    focusAfterFilterReset.current = false;
    if (entirelyEmpty && document.activeElement === document.body) pageTitleRef.current?.focus();
  }, [archiveLoading, archiveMonth, category, entirelyEmpty, loading]);

  useEffect(() => {
    focusFeedAfterRetry.current = false;
  }, [lang, category, archiveMonth, page]);

  useEffect(() => {
    focusArchiveAfterRetry.current = false;
  }, [lang]);

  useEffect(() => {
    if (historyStory || !returnSlug || loading || archiveLoading || restoredLocation.current === locationKey) return;
    const frame = window.requestAnimationFrame(() => {
      restoredLocation.current = locationKey;
      const link = returnArticleRef.current;
      const active = document.activeElement;
      // RouteTransition can focus the page heading before the feed settles.
      if (!link || (active !== document.body && active !== pageTitleRef.current)) return;
      link.focus({ preventScroll: true });
      link.scrollIntoView({ block: "center", behavior: "instant" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [historyStory, returnSlug, loading, archiveLoading, locationKey]);

  useEffect(() => {
    if (!focusFeedAfterRetry.current || loading || !feedResultReady.current) return;
    focusFeedAfterRetry.current = false;
    const frame = window.requestAnimationFrame(() => {
      if (document.activeElement !== document.body && document.activeElement !== retryOrigin.current.feed) return;
      if (error) {
        contentRef.current?.querySelector<HTMLButtonElement>("[data-retry-button]")?.focus();
        return;
      }
      contentRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [loading, error, articles, lang]);

  useEffect(() => {
    if (!focusArchiveAfterRetry.current || archiveLoading) return;
    focusArchiveAfterRetry.current = false;
    const frame = window.requestAnimationFrame(() => {
      if (document.activeElement !== document.body && document.activeElement !== retryOrigin.current.archive) return;
      if (archiveError) {
        archiveRef.current?.querySelector<HTMLButtonElement>("[data-retry-button]")?.focus();
        return;
      }
      const archiveTitle = archiveTitleRef.current;
      (archiveTitle?.isConnected ? archiveTitle : pageTitleRef.current)?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [archiveLoading, archiveError, archive, lang]);

  useEffect(() => {
    let current = true;
    setArchiveLoading(true);
    setArchiveError(false);
    setArchive([]);
    getJournalArchive(lang)
      .then(({ data }) => { if (current) setArchive(data); })
      .catch(() => { if (current) setArchiveError(true); })
      .finally(() => { if (current) setArchiveLoading(false); });
    return () => { current = false; };
  }, [lang, archiveAttempt]);

  useEffect(() => {
    let current = true;
    setLoading(true);
    feedResultReady.current = false;
    setError(false);
    setArticles([]);
    getJournal(lang, category, archiveMonth, page)
      .then(({ data }) => {
        if (!current) return;
        if (isPageOutOfRange(page, data.totalPages)) {
          const lastPage = getLastPageIndex(data.totalPages);
          changeFeed({ page: lastPage > 0 ? String(lastPage) : null }, true);
          return;
        }
        setArticles(data.content);
        setTotalPages(Math.min(data.totalPages, MAX_JOURNAL_PAGE + 1));
        feedResultReady.current = true;
      })
      .catch(() => {
        if (!current) return;
        setError(true);
        setTotalPages(0);
        feedResultReady.current = true;
      })
      .finally(() => {
        if (current) {
          setLoading(false);
          setHasLoadedFeed(true);
        }
      });
    return () => { current = false; };
  }, [lang, category, archiveMonth, page, attempt]);

  return (
    <main className={`${styles.page} ${entirelyEmpty ? styles.emptyPage : ""} ${initialLoading ? styles.loadingPage : ""}`} aria-labelledby="journal-page-title" aria-busy={loading || archiveLoading}>
      <section className={styles.intro}>
        <p className={styles.eyebrow}>{t("journalEyebrow")}</p>
        <h1 id="journal-page-title" ref={pageTitleRef} tabIndex={-1}>{t("journal")}</h1>
        <p>{t("journalIntro")}</p>
      </section>

      <div className={styles.layout}>
        <section className={styles.content} ref={contentRef} tabIndex={-1} aria-labelledby="journal-content-title" aria-busy={loading}>
          {!entirelyEmpty && <div className={styles.toolbar}>
            <label className={styles.field}>
              {t("journalCategory")}
              <select ref={categoryRef} value={category} onChange={event => {
                const nextCategory = event.target.value;
                if (!nextCategory && !archiveMonth && document.activeElement === categoryRef.current) rememberFilterReset();
                else focusAfterFilterReset.current = false;
                changeFeed({ category: nextCategory, page: null });
              }}>
                <option value="">{t("allJournalCategories")}</option>
                {journalCategories.map(value => <option key={value} value={value}>{localizeJournalCategory(value, t)}</option>)}
              </select>
            </label>
            {archiveMonth && <button className={styles.clearButton} type="button" onClick={() => {
              if (!category) rememberFilterReset();
              changeFeed({ year: null, month: null, page: null });
              categoryRef.current?.focus();
            }}>{t("clearArchive")}</button>}
          </div>}

          <h2 id="journal-content-title" className="srOnly">{t("journal")}</h2>
          {loading && <>
            <p className="srOnly" role="status">{t("loading")}</p>
            <div className={styles.loadingStatus} aria-hidden="true"><span className={styles.loadingSpinner} />{t("loading")}</div>
            <div className={`${styles.grid} ${styles.loadingGrid}`} aria-hidden="true">
              {[0, 1].map(index => <div className={`${styles.card} ${styles.loadingCard} ${index === 0 ? styles.feature : ""}`} key={index}>
                <div className={`${styles.cover} ${styles.skeleton}`} />
                <div className={styles.cardBody}>{Array.from({ length: index === 0 ? 4 : 3 }, (_, line) => <div className={styles.skeletonLine} key={line} />)}</div>
                <div className={`${styles.thumb} ${styles.skeleton}`} />
              </div>)}
            </div>
          </>}
          {error && <RetryNotice className={styles.error} message={t("journalLoadError")} retryLabel={t("retry")} onRetry={() => { retryOrigin.current.feed = document.activeElement; focusFeedAfterRetry.current = true; setAttempt(value => value + 1); }} />}
          {!loading && !error && articles.length === 0 && (entirelyEmpty
            ? <div className={styles.emptyState}><p>{t("noJournalArticles")}</p><Link className={styles.emptyAction} to={path("/films/discover")}>{t("browseFilms")}</Link></div>
            : <p className={styles.empty}>{t("noJournalArticles")}</p>)}

          {!loading && !error && articles.length > 0 && <div className={styles.grid}>
            {articles.map((article, index) => {
              const articlePath = path(`/journal/${encodeURIComponent(article.slug)}`);
              const anchor = `journal-story-${article.id}`;
              const articleLink = { to: articlePath, state: journalReturn, onClick: rememberResult({ anchor }) };
              const title = editorialText(article.title, t("untitledArticle"));
              const articleLang = article.language === "uk" || article.language === "en" ? article.language : lang;
              const titleLang = article.title?.trim() ? articleLang : lang;
              const audioUrl = safeHttpUrl(article.audioUrl);
              const articleContributors = article.contributors ?? [];
              const posterImages = (article.posterImages ?? []).slice(0, 3);
              return <article className={`${styles.card} ${posterImages.length ? styles.hasPosterStack : ""} ${index === 0 ? styles.feature : ""} ${index === 0 && article.category !== "INTERVIEW" && featureCover?.key === featureCoverKey && featureCover.wide ? styles.wideFeature : ""} ${index === 0 && article.category === "PLATFORM" ? styles.platformFeature : ""} ${index === 0 && article.category === "CINEMASCOPE" ? styles.cinemascopeFeature : ""}`} key={article.id}>
                <Link className={styles.cover} {...articleLink} aria-label={title} lang={titleLang}>
                  <JournalCover coverUrl={article.coverUrl} images={article.coverImages} label={title} loading={index === 0 ? "eager" : "lazy"} fallback={<span aria-hidden="true">REWIND</span>}
                    onLoad={index === 0 ? event => {
                      if (currentFeatureCoverKey.current !== featureCoverKey) return;
                      const image = event.currentTarget;
                      if (image.currentSrc !== safeHttpUrl(article.coverUrl)) return;
                      setFeatureCover({ key: featureCoverKey, wide: (article.coverImages?.length ?? 0) > 1 || (image.naturalHeight > 0 && image.naturalWidth > image.naturalHeight) });
                    } : undefined}
                    onError={index === 0 ? () => {
                      if (currentFeatureCoverKey.current === featureCoverKey) setFeatureCover({ key: featureCoverKey, wide: (article.coverImages?.length ?? 0) > 1 });
                    } : undefined}
                  />
                </Link>
                {index === 0 && articleContributors.length > 1 && <ul className={styles.contributors} aria-label={t("articleContributors")}>
                  {articleContributors.map(person => <li key={person.id}>
                    {person.avatarUrl ? <img src={person.avatarUrl} alt="" loading="lazy" /> : <span aria-hidden="true">{(person.displayName || person.username).slice(0, 1).toUpperCase()}</span>}
                    <span>{person.displayName?.trim() || person.username}</span>
                  </li>)}
                </ul>}
                <div className={styles.cardBody}>
                  <div className={styles.cardMeta}>
                    <span>{localizeJournalCategory(article.category, t)}</span>
                    {article.publishedAt && <time dateTime={article.publishedAt}>{formatJournalFeedDate(article.publishedAt, lang)}</time>}
                  </div>
                  <h3 lang={titleLang}><Link id={anchor} ref={article.slug === returnSlug ? returnArticleRef : undefined} {...articleLink}>{title}</Link></h3>
                  {article.excerpt?.trim() && <p lang={articleLang}>{article.excerpt.trim()}</p>}
                  <div className={styles.cardFooter}>
                    <Link className={styles.readLink} {...articleLink}><span className={styles.desktopReadText}>{t("journalRead")}</span><span className={styles.mobileReadText}>{t("journalReadStory")}</span></Link>
                    <span className={styles.byline}>{articleContributors.length === 1
                      ? articleContributors[0].displayName?.trim() || articleContributors[0].username
                      : articleContributors.length > 1 ? articleContributors.map(person => person.displayName?.trim() || person.username).join(", ")
                        : article.authorName?.trim() || (audioUrl ? t("podcastAudio") : t("journalEyebrow"))}</span>
                  </div>
                </div>
                <Link className={styles.thumb} to={articlePath} state={journalReturn} aria-hidden="true" tabIndex={-1}>
                  <ResilientImage src={article.coverUrl} alt="" loading="lazy" fallback={<span>?</span>} />
                </Link>
                {posterImages.length > 0 && <Link
                  className={styles.posterStack}
                  {...articleLink}
                  aria-hidden="true"
                  tabIndex={-1}
                  data-journal-poster-stack
                >
                  {posterImages.map((image, posterIndex) => <span className={styles.posterLayer} data-poster-index={posterIndex} key={`${article.id}-poster-${posterIndex}`}>
                    <ResilientImage src={image} alt="" loading="lazy" fallback={<span className={styles.posterFallback}>?</span>} />
                  </span>)}
                </Link>}
              </article>;
            })}
          </div>}

          {!loading && !error && <Pagination className={styles.pagination} page={page} totalPages={totalPages} label={t("journalPagination")} busy={loading} onPageChange={nextPage => changeFeed({ page: nextPage > 0 ? String(nextPage) : null })} />}
        </section>

        {!entirelyEmpty && (archiveLoading || archiveError || archive.length > 0) && <aside ref={archiveRef} className={styles.archive} aria-labelledby="journal-archive-title" aria-busy={archiveLoading}>
          <h2 id="journal-archive-title" ref={archiveTitleRef} tabIndex={-1}>{t("journalArchive")}</h2>
          {archiveLoading ? <p className={styles.status} role="status">{t("loading")}</p> : archiveError ? (
            <RetryNotice className={styles.error} message={t("journalArchiveError")} retryLabel={t("retry")} onRetry={() => { retryOrigin.current.archive = document.activeElement; focusArchiveAfterRetry.current = true; setArchiveAttempt(value => value + 1); }} />
          ) : archive.length === 0 ? <p className={styles.empty}>{t("noJournalArchive")}</p> : (
            <ul className={styles.archiveList}>
              {archive.map(item => (
                <li key={`${item.year}-${item.month}`}>
                  <button type="button" aria-pressed={archiveMonth?.year === item.year && archiveMonth.month === item.month} onClick={() => changeFeed({ year: String(item.year), month: String(item.month), page: null })}>
                    {formatArchiveMonth(item.year, item.month, lang)} · {item.articleCount}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>}
      </div>
    </main>
  );
}
