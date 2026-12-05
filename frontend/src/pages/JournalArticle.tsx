import JournalArticleHeader, { JournalArticleHeaderSkeleton } from "../components/journal/JournalArticleHeader";
import JournalBody from "../components/journal/JournalBody";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { getJournalArticle, type JournalArticle as Article } from "../api/journal.api";
import RetryButton from "../components/RetryButton";
import RetryNotice from "../components/RetryNotice";
import { readFilmResultOrigin } from "../hooks/useFilmResultReturn";
import { editorialText, useLocale } from "../i18n";
import { safeHttpUrl } from "../utils/externalUrl";
import styles from "./JournalArticle.module.css";

export default function JournalArticle() {
  const { slug = "" } = useParams();
  const { lang, path, t } = useLocale();
  const { state } = useLocation();
  const globalSearch = typeof state?.globalSearch === "string" ? new URLSearchParams(state.globalSearch).toString() : "";
  const journalSearch = typeof state?.journalSearch === "string" ? new URLSearchParams(state.journalSearch).toString() : "";
  const backHref = globalSearch ? `${path("/search")}?${globalSearch}` : `${path("/journal")}${journalSearch ? `?${journalSearch}` : ""}`;
  const backLabel = t(globalSearch ? "search" : "journal");
  const searchOrigin = readFilmResultOrigin(state?.filmResultOrigin);
  const backState = globalSearch
    ? (searchOrigin?.anchor.startsWith("global-search-journal-") ? { restoreFilmResult: searchOrigin } : undefined)
    : typeof state?.journalSearch === "string" ? { journalArticleSlug: slug } : undefined;
  const [article, setArticle] = useState<Article | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [audioError, setAudioError] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const errorPanelRef = useRef<HTMLDivElement>(null);
  const focusAfterRetry = useRef(false);
  const retryOrigin = useRef<Element | null>(null);
  const audioRetryFocus = useRef<{ origin: Element | null } | null>(null);

  useEffect(() => {
    focusAfterRetry.current = false;
    audioRetryFocus.current = null;
  }, [lang, slug]);

  useEffect(() => {
    if (!focusAfterRetry.current || (!article && !error)) return;
    focusAfterRetry.current = false;
    const frame = window.requestAnimationFrame(() => {
      if (document.activeElement !== document.body && document.activeElement !== retryOrigin.current) return;
      if (error) {
        errorPanelRef.current?.querySelector<HTMLButtonElement>("[data-retry-button]")?.focus();
        return;
      }
      titleRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [article, error, lang, slug]);

  useEffect(() => {
    const pending = audioRetryFocus.current;
    if (!pending || audioLoading) return;
    if (audioError) {
      audioRetryFocus.current = null;
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      if (audioRetryFocus.current !== pending) return;
      audioRetryFocus.current = null;
      const active = document.activeElement;
      if (active !== document.body && active !== pending.origin) return;
      audioRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [audioError, audioLoading]);

  const retryArticle = () => {
    retryOrigin.current = document.activeElement;
    focusAfterRetry.current = true;
    setAttempt(value => value + 1);
  };

  useEffect(() => {
    let current = true;
    setArticle(null);
    setError(false);
    setAudioError(false);
    setAudioLoading(false);
    getJournalArticle(lang, slug)
      .then(({ data }) => { if (current) setArticle(data); })
      .catch(() => { if (current) setError(true); });
    return () => { current = false; };
  }, [lang, slug, attempt]);

  if (error) {
    return (
      <main className={`${styles.page} ${styles.statePage}`} aria-labelledby="journal-article-state-title" aria-busy={false}>
        <h1 id="journal-article-state-title" className={styles.stateTitle} ref={titleRef} tabIndex={-1}>{t("journal")}</h1>
        <div ref={errorPanelRef} className={styles.error} role="alert">
          <p>{t("journalLoadError")}</p>
          <RetryButton label={t("retry")} size="large" onClick={retryArticle} />
        </div>
        <Link className={styles.errorBack} to={backHref} state={backState}>{backLabel}</Link>
      </main>
    );
  }

  if (!article) {
    return <main className={styles.page} aria-labelledby="journal-article-state-title" aria-busy={true}>
      <h1 id="journal-article-state-title" className="srOnly" ref={titleRef} tabIndex={-1}>{t("journal")}</h1>
      <p className="srOnly" role="status">{t("loading")}</p>
      <div className={styles.backdrop} aria-hidden="true" />
      <div className={styles.article} aria-hidden="true"><JournalArticleHeaderSkeleton /></div>
    </main>;
  }

  const audioUrl = safeHttpUrl(article.audioUrl);
  const title = editorialText(article.title, t("untitledArticle"));
  const articleLang = article.language === "uk" || article.language === "en" ? article.language : lang;
  const retryAudio = () => {
    audioRetryFocus.current = { origin: document.activeElement };
    setAudioLoading(true);
    audioRef.current?.load();
  };

  return (
    <main className={styles.page} aria-labelledby="journal-article-title" aria-busy={false}>
      <div className={styles.backdrop} aria-hidden="true" />
      <article className={styles.article}>
        <JournalArticleHeader
          article={article}
          title={title}
          articleLanguage={articleLang}
          titleRef={titleRef}
          hasAudio={Boolean(audioUrl)}
          backHref={backHref}
          backLabel={backLabel}
          backState={backState}
        />
        <div className={styles.articleContent}>
          {article.excerpt?.trim() && <p className={styles.excerpt} lang={articleLang}>{article.excerpt.trim()}</p>}
          {article.creditLine?.trim() && <p className={styles.creditLine} lang={articleLang}>{article.creditLine.trim()}</p>}
          {audioUrl && <div className={styles.audioBlock} role="group" aria-label={t("podcastAudio")} aria-busy={audioLoading}>
            <audio ref={audioRef} className={styles.audio} controls preload="metadata" src={audioUrl} aria-label={t("podcastAudio")}
              onLoadStart={() => setAudioLoading(true)}
              onLoadedMetadata={() => { setAudioLoading(false); setAudioError(false); }}
              onError={() => { setAudioLoading(false); setAudioError(true); }}
            >{t("podcastAudioUnavailable")}</audio>
            {audioLoading && !audioError && <p className={`${styles.status} ${styles.audioFeedback}`} role="status">{t("loading")}</p>}
            {audioError && <RetryNotice className={`${audioLoading ? styles.status : styles.error} ${styles.audioFeedback}`}
              role={audioLoading ? "status" : "alert"} message={t(audioLoading ? "loading" : "podcastAudioLoadError")}
              retryLabel={t("retry")} onRetry={retryAudio} busy={audioLoading} keepFocusWhileBusy />}
          </div>}
          <div className={styles.body} lang={article.content?.trim() ? articleLang : lang}><JournalBody text={editorialText(article.content, t("noArticleContent"))} blocks={article.contentBlocks} /></div>
        </div>
      </article>
    </main>
  );
}
