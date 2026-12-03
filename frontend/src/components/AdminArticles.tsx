import AdminLoading from "./AdminLoading";
import ConfirmDialog from "./ConfirmDialog";
import { useEffect, useRef, useState } from "react";
import {
  createAdminArticle,
  getAdminArticles,
  getAdminNewsletterStatus,
  getAdminUsers,
  queueAdminNewsletter,
  updateAdminArticle,
  type AdminArticle,
  type AdminUser,
  type NewsletterDeliveryStatus,
} from "../api/admin.api";
import type { Page } from "../api/types";
import type { JournalMedia } from "../api/journal-content";
import type { JournalContributor } from "../api/journal.api";
import { usesHostedSupabaseAuth } from "../api/supabaseClient";
import JournalCoverFields from "./journal/JournalCoverFields";
import JournalPosterFields from "./journal/JournalPosterFields";
import JournalContentEditor from "./journal/JournalContentEditor";
import Pagination from "./Pagination";
import RetryNotice from "./RetryNotice";
import { editorialText, localizeJournalCategory, useLocale, type Language } from "../i18n";
import { isJournalCategory, isNewsletterCategory, journalCategories } from "../utils/journalCategories";
import styles from "./AdminArticles.module.css";

const emptyArticle: JournalMedia & { slug: string; language: Language; category: string; title: string; excerpt: string; creditLine: string; content: string; coverUrl: string; audioUrl: string; published: boolean } = { slug: "", language: "uk", category: "", title: "", excerpt: "", creditLine: "", content: "", coverUrl: "", audioUrl: "", published: false };

export default function AdminArticles({ onDirtyChange }: { onDirtyChange: (dirty: boolean) => void }) {
  const { lang, t } = useLocale();
  const [data, setData] = useState<Page<AdminArticle> | null>(null);
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [article, setArticle] = useState(() => ({ ...emptyArticle, language: lang }));
  const draftBaseline = useRef({ article, contributorIds: "" });
  const [contributors, setContributors] = useState<JournalContributor[]>([]);
  const [contributorsTouched, setContributorsTouched] = useState(false);
  const [contributorQuery, setContributorQuery] = useState("");
  const [contributorResults, setContributorResults] = useState<AdminUser[]>([]);
  const [contributorsLoading, setContributorsLoading] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [pendingEditorChange, setPendingEditorChange] = useState<{ item: AdminArticle | null; trigger: HTMLButtonElement } | null>(null);
  const [legacyCategory, setLegacyCategory] = useState<string | null>(null);
  const slugInput = useRef<HTMLInputElement>(null);
  const editingTrigger = useRef<HTMLButtonElement | null>(null);
  const [newsletterStatuses, setNewsletterStatuses] = useState<Record<number, NewsletterDeliveryStatus>>({});
  const [newsletterBusyId, setNewsletterBusyId] = useState<number | null>(null);
  const [newsletterStatusErrorId, setNewsletterStatusErrorId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [actionError, setActionError] = useState("");
  const [saveReceipt, setSaveReceipt] = useState<"adminArticleCreated" | "adminArticleSaved" | null>(null);
  const saveReceiptRef = useRef<HTMLParagraphElement>(null);
  const saveOrigin = useRef<Element | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const retryFocusScope = JSON.stringify([lang, page]);
  const retryFocus = useRef<{ scope: string; origin: HTMLElement | null } | null>(null);
  const newsletterRetryFocus = useRef<{ articleId: number; scope: string; origin: HTMLElement | null } | null>(null);
  const currentNewsletterScope = useRef(retryFocusScope);
  currentNewsletterScope.current = retryFocusScope;
  const baseline = draftBaseline.current;
  const dirty = JSON.stringify(article) !== JSON.stringify(baseline.article)
    || contributors.map(contributor => contributor.id).join(",") !== baseline.contributorIds;

  useEffect(() => {
    if (!dirty) return;
    onDirtyChange(true);
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", warnBeforeUnload);
      onDirtyChange(false);
    };
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    if (!saveReceipt) return;
    const active = document.activeElement;
    if (active === document.body || active === saveOrigin.current) saveReceiptRef.current?.focus();
    saveOrigin.current = null;
  }, [saveReceipt]);

  useEffect(() => {
    const query = contributorQuery.trim();
    if (!usesHostedSupabaseAuth || !query) { setContributorResults([]); setContributorsLoading(false); return; }
    let current = true;
    const timer = window.setTimeout(() => {
      setContributorsLoading(true);
      getAdminUsers(query, 0, 20)
        .then(({ data: result }) => { if (current) setContributorResults(result.content.filter(user => user.isActive)); })
        .catch(() => { if (current) setContributorResults([]); })
        .finally(() => { if (current) setContributorsLoading(false); });
    }, 180);
    return () => { current = false; window.clearTimeout(timer); };
  }, [contributorQuery]);

  useEffect(() => {
    newsletterRetryFocus.current = null;
  }, [lang, page]);

  useEffect(() => {
    const pending = newsletterRetryFocus.current;
    if (!pending || newsletterBusyId !== null) return;
    const frame = window.requestAnimationFrame(() => {
      if (newsletterRetryFocus.current !== pending) return;
      newsletterRetryFocus.current = null;
      if (pending.scope !== currentNewsletterScope.current) return;
      const active = document.activeElement;
      if (active !== document.body && active !== pending.origin) return;
      if (newsletterStatusErrorId === pending.articleId) {
        sectionRef.current?.querySelector<HTMLButtonElement>(`[data-newsletter-retry="${pending.articleId}"] [data-retry-button]`)?.focus();
      } else {
        sectionRef.current?.querySelector<HTMLElement>(`[data-newsletter-status="${pending.articleId}"]`)?.focus();
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [newsletterBusyId, newsletterStatusErrorId]);

  useEffect(() => {
    if (retryFocus.current?.scope !== retryFocusScope) retryFocus.current = null;
  }, [retryFocusScope]);

  useEffect(() => {
    const pending = retryFocus.current;
    if (!pending || loading) return;
    const frame = window.requestAnimationFrame(() => {
      if (retryFocus.current !== pending) return;
      retryFocus.current = null;
      if (pending.scope !== retryFocusScope) return;
      const active = document.activeElement;
      if (active !== document.body && active !== pending.origin) return;
      if (error) sectionRef.current?.querySelector<HTMLButtonElement>("[data-retry-button]")?.focus();
      else headingRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [error, loading, retryFocusScope]);

  const retryLoad = () => {
    retryFocus.current = { scope: retryFocusScope, origin: document.activeElement instanceof HTMLElement ? document.activeElement : null };
    setLoading(true);
    setError(false);
    setRevision(value => value + 1);
  };

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(false);
    setData(null);
    getAdminArticles(page)
      .then(({ data: response }) => {
        if (!current) return;
        const lastPage = Math.max(0, response.totalPages - 1);
        if (page > lastPage) {
          setPage(lastPage);
          return;
        }
        setData(response);
      })
      .catch(() => { if (current) setError(true); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [page, revision]);

  const editArticle = (item: AdminArticle, trigger: HTMLButtonElement) => {
    editingTrigger.current = trigger;
    setSaveReceipt(null);
    const nextArticle: typeof emptyArticle = {
      slug: item.slug,
      language: item.language === "en" ? "en" : "uk",
      category: item.category,
      title: item.title,
      excerpt: item.excerpt ?? "",
      creditLine: item.creditLine ?? "",
      content: item.content,
      coverUrl: item.coverUrl ?? "",
      audioUrl: item.audioUrl ?? "",
      published: item.publishedAt !== null,
      coverImages: item.coverImages ?? null,
      posterImages: item.posterImages ?? null,
      contentBlocks: item.contentBlocks ?? null,
    };
    const nextContributors = item.contributors ?? [];
    draftBaseline.current = { article: nextArticle, contributorIds: nextContributors.map(contributor => contributor.id).join(",") };
    setArticle(nextArticle);
    setContributors(nextContributors);
    setContributorsTouched(false);
    setContributorQuery("");
    setContributorResults([]);
    setEditingId(item.id);
    setLegacyCategory(isJournalCategory(item.category) ? null : item.category);
    setActionError("");
    slugInput.current?.focus();
  };

  const resetEditor = () => {
    const nextArticle = { ...emptyArticle, language: article.language, category: isJournalCategory(article.category) ? article.category : "" };
    draftBaseline.current = { article: nextArticle, contributorIds: "" };
    setArticle(nextArticle);
    setContributors([]);
    setContributorsTouched(false);
    setContributorQuery("");
    setContributorResults([]);
    setEditingId(null);
    setLegacyCategory(null);
    setActionError("");
  };

  const cancelEditing = () => {
    resetEditor();
    if (editingTrigger.current?.isConnected) editingTrigger.current.focus();
    else slugInput.current?.focus();
    editingTrigger.current = null;
  };

  const requestEditorChange = (item: AdminArticle | null, trigger: HTMLButtonElement) => {
    if (item?.id === editingId) {
      slugInput.current?.focus();
      return;
    }
    if (dirty) setPendingEditorChange({ item, trigger });
    else if (item) editArticle(item, trigger);
    else cancelEditing();
  };

  const saveArticle = async (event: React.FormEvent) => {
    event.preventDefault();
    if (creating || !article.slug.trim() || !article.category.trim() || !article.title.trim() || !article.content.trim()) return;
    const origin = document.activeElement;
    setCreating(true);
    setActionError("");
    setSaveReceipt(null);
    try {
      const { coverImages, posterImages, contentBlocks, ...fields } = article;
      const request = {
        ...fields,
        ...(usesHostedSupabaseAuth ? {
          coverImages: coverImages?.some(image => image.trim()) ? coverImages.map(image => image.trim()) : null,
          posterImages: posterImages?.some(image => image.trim()) ? posterImages.map(image => image.trim()) : null,
          contentBlocks: contentBlocks ?? null,
          ...(contributorsTouched ? { contributorIds: contributors.map(contributor => contributor.id) } : {}),
        } : {}),
        slug: article.slug.trim(),
        category: article.category.trim(),
        title: article.title.trim(),
        excerpt: article.excerpt.trim() || null,
        creditLine: article.creditLine.trim() || null,
        content: article.content.trim(),
        coverUrl: article.coverUrl.trim() || null,
        audioUrl: article.audioUrl.trim() || null,
      };
      if (editingId === null) await createAdminArticle(request);
      else await updateAdminArticle(editingId, request);
      resetEditor();
      saveOrigin.current = origin;
      setSaveReceipt(editingId === null ? "adminArticleCreated" : "adminArticleSaved");
      if (page === 0) setRevision(value => value + 1); else setPage(0);
    } catch {
      setActionError(t(editingId === null ? "adminArticleCreateError" : "adminArticleSaveError"));
    } finally {
      setCreating(false);
    }
  };

  const sendNewsletter = async (item: AdminArticle, origin: HTMLButtonElement) => {
    if (!item.publishedAt || !isNewsletterCategory(item.category) || newsletterBusyId !== null) return;
    const scope = currentNewsletterScope.current;
    setNewsletterBusyId(item.id);
    setActionError("");
    setNewsletterStatusErrorId(null);
    try {
      await queueAdminNewsletter(item.id);
    } catch {
      setActionError(t("adminNewsletterError"));
      setNewsletterBusyId(null);
      return;
    }
    if (currentNewsletterScope.current === scope) newsletterRetryFocus.current = { articleId: item.id, scope, origin };
    try {
      const { data: status } = await getAdminNewsletterStatus(item.id);
      setNewsletterStatuses(current => ({ ...current, [item.id]: status }));
    } catch {
      setNewsletterStatusErrorId(item.id);
    } finally { setNewsletterBusyId(null); }
  };

  const retryNewsletterStatus = async (articleId: number) => {
    if (newsletterBusyId !== null) return;
    newsletterRetryFocus.current = { articleId, scope: currentNewsletterScope.current, origin: document.activeElement instanceof HTMLElement ? document.activeElement : null };
    setNewsletterBusyId(articleId);
    setNewsletterStatusErrorId(null);
    try {
      const { data: status } = await getAdminNewsletterStatus(articleId);
      setNewsletterStatuses(current => ({ ...current, [articleId]: status }));
    } catch {
      setNewsletterStatusErrorId(articleId);
    } finally { setNewsletterBusyId(null); }
  };

  return <section ref={sectionRef} className={styles.section} aria-label={t("journalEditor")} aria-busy={loading || creating || newsletterBusyId !== null}>
    <h2 ref={headingRef} className={styles.title} tabIndex={-1}>{t("journalEditor")}</h2>
    {actionError && <p className={styles.error} role="alert">{actionError}</p>}
    <form className={styles.form} onSubmit={saveArticle} aria-busy={creating}>
      {editingId !== null && <p className={styles.feedback}>{t("editArticle")} · {article.title}</p>}
      <input ref={slugInput} className={styles.input} required maxLength={180} disabled={creating} aria-label={t("articleSlug")} placeholder={t("articleSlug")} value={article.slug} onChange={event => setArticle({ ...article, slug: event.target.value })} />
      <input className={styles.input} required maxLength={255} disabled={creating} aria-label={t("articleTitle")} placeholder={t("articleTitle")} value={article.title} onChange={event => setArticle({ ...article, title: event.target.value })} />
      <select className={styles.select} required disabled={creating} aria-label={t("articleCategory")} value={article.category} onChange={event => setArticle({ ...article, category: event.target.value })}>
        <option value="" disabled>{t("articleCategory")}</option>
        {legacyCategory !== null && <option value={legacyCategory}>{t("articleCurrentCategory")}: {legacyCategory}</option>}
        {journalCategories.map(category => <option key={category} value={category}>{localizeJournalCategory(category, t)}</option>)}
      </select>
      <select className={styles.select} disabled={creating} aria-label={t("articleLanguage")} value={article.language} onChange={event => setArticle({ ...article, language: event.target.value as Language })}><option value="uk">{t("articleLanguageUk")}</option><option value="en">{t("articleLanguageEn")}</option></select>
      <input className={styles.input} maxLength={500} disabled={creating} aria-label={t("articleExcerpt")} placeholder={t("articleExcerpt")} value={article.excerpt} onChange={event => setArticle({ ...article, excerpt: event.target.value })} />
      <input className={styles.input} maxLength={180} disabled={creating} aria-label={t("articleCreditLine")} placeholder={t("articleCreditLine")} value={article.creditLine} onChange={event => setArticle({ ...article, creditLine: event.target.value })} />
      {usesHostedSupabaseAuth ? <JournalCoverFields values={article.coverImages ?? [article.coverUrl]} disabled={creating}
        onChange={coverImages => setArticle({ ...article, coverImages, coverUrl: coverImages[0] ?? "" })} /> :
        <input className={styles.input} type="url" maxLength={500} disabled={creating} aria-label={t("articleCoverUrl")} placeholder={t("articleCoverUrl")} value={article.coverUrl} onChange={event => setArticle({ ...article, coverUrl: event.target.value })} />}
      {usesHostedSupabaseAuth && <JournalPosterFields values={article.posterImages ?? []} disabled={creating}
        onChange={posterImages => setArticle({ ...article, posterImages })} />}
      {usesHostedSupabaseAuth && <fieldset className={styles.contributorPicker} disabled={creating}>
        <legend>{t("articleContributors")}</legend>
        <label className={styles.contributorSearch}>{t("articleContributorSearch")}
          <input className={styles.input} type="search" value={contributorQuery} maxLength={80} aria-label={t("articleContributorSearch")}
            onChange={event => setContributorQuery(event.target.value)} placeholder={t("articleContributorSearch")} />
        </label>
        {contributors.length > 0 && <ol className={styles.contributorSelection} aria-label={t("articleContributors")}>
          {contributors.map((person, index) => <li key={person.id}>
            {person.avatarUrl ? <img src={person.avatarUrl} alt="" /> : <span className={styles.contributorInitial} aria-hidden="true">{(person.displayName || person.username).slice(0, 1).toUpperCase()}</span>}
            <span>{person.displayName?.trim() || person.username}<small>@{person.username}</small></span>
            <button type="button" aria-label={`${t("moveContributorUp")}: ${person.username}`} disabled={index === 0} onClick={() => { setContributorsTouched(true); setContributors(items => { const next = [...items]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; return next; }); }}>↑</button>
            <button type="button" aria-label={`${t("moveContributorDown")}: ${person.username}`} disabled={index === contributors.length - 1} onClick={() => { setContributorsTouched(true); setContributors(items => { const next = [...items]; [next[index], next[index + 1]] = [next[index + 1], next[index]]; return next; }); }}>↓</button>
            <button type="button" aria-label={`${t("removeContributor")}: ${person.username}`} onClick={() => { setContributorsTouched(true); setContributors(items => items.filter(item => item.id !== person.id)); }}>×</button>
          </li>)}
        </ol>}
        {contributors.length < 3 && contributorQuery.trim() && (contributorsLoading ? <p role="status">{t("loading")}</p> : <ul className={styles.contributorResults}>
          {contributorResults.filter(person => !contributors.some(selected => selected.id === person.id)).map(person => <li key={person.id}><button type="button" onClick={() => { setContributorsTouched(true); setContributors(items => items.length < 3 && !items.some(item => item.id === person.id) ? [...items, { id: person.id, username: person.username, displayName: person.displayName, avatarUrl: person.avatarUrl }] : items); setContributorQuery(""); }}>{person.displayName?.trim() || person.username} · @{person.username}</button></li>)}
        </ul>)}
        <small>{t("articleContributorLimit")}</small>
      </fieldset>}
      <input className={styles.input} type="url" maxLength={500} disabled={creating} aria-label={t("audioUrl")} placeholder={t("audioUrl")} value={article.audioUrl} onChange={event => setArticle({ ...article, audioUrl: event.target.value })} />
      {usesHostedSupabaseAuth ? <JournalContentEditor key={editingId ?? "new"} text={article.content} blocks={article.contentBlocks ?? null} disabled={creating}
        onChange={(content, contentBlocks) => setArticle({ ...article, content, contentBlocks })} /> :
        <textarea className={styles.textarea} required disabled={creating} aria-label={t("articleContent")} placeholder={t("articleContent")} value={article.content} onChange={event => setArticle({ ...article, content: event.target.value })} rows={8} />}
      <label className={styles.publishToggle}><input type="checkbox" disabled={creating} checked={article.published} onChange={event => setArticle({ ...article, published: event.target.checked })} /> {t("publishArticle")}</label>
      <button type="submit" aria-busy={creating} disabled={creating || !article.slug.trim() || !article.category.trim() || !article.title.trim() || !article.content.trim()}>{creating ? t("loading") : t(editingId === null ? "create" : "save")}</button>
      {editingId !== null && <button type="button" disabled={creating} onClick={event => requestEditorChange(null, event.currentTarget)}>{t("cancel")}</button>}
      <p className={styles.saveReceipt} ref={saveReceiptRef} role="status" tabIndex={-1}>{saveReceipt && t(saveReceipt)}</p>
    </form>
    {loading && <AdminLoading label={t("loading")} layout="logs" />}
    {error && <RetryNotice className={styles.error} message={t("adminLoadError")} retryLabel={t("retry")} disabled={loading} busy={loading} onRetry={retryLoad} />}
    {data && data.content.length === 0 && <p>{t("noAdminArticles")}</p>}
    {data && <>
      <ul className={styles.articleList}>{data.content.map(item => { const status = newsletterStatuses[item.id]; const articleTitle = editorialText(item.title, t("untitledArticle")); return <li className={styles.articleRow} key={item.id}>{item.language === "uk" ? t("articleLanguageUk") : t("articleLanguageEn")} · {articleTitle} · {t(item.publishedAt ? "articlePublished" : "articleDraft")}{item.audioUrl && ` · ${t("podcastAudio")}`}<button type="button" disabled={creating} aria-label={`${t("editArticle")}: ${articleTitle}`} onClick={event => requestEditorChange(item, event.currentTarget)}>{t("editArticle")}</button>{item.publishedAt && isNewsletterCategory(item.category) && <><button type="button" aria-busy={newsletterBusyId === item.id} disabled={newsletterBusyId !== null} onClick={event => void sendNewsletter(item, event.currentTarget)}>{newsletterBusyId === item.id ? t("loading") : t("sendNewsletter")}</button>{status && <span className={styles.newsletterStatus} role="status" tabIndex={-1} data-newsletter-status={item.id}>{t("newsletterQueueStatus")}: {status.pending}/{status.sent}/{status.failed}</span>}{newsletterStatusErrorId === item.id && <div data-newsletter-retry={item.id}><RetryNotice className={styles.error} message={t("adminNewsletterStatusError")} retryLabel={t("retry")} disabled={newsletterBusyId !== null} busy={newsletterBusyId === item.id} onRetry={() => void retryNewsletterStatus(item.id)} /></div>}</>}</li>; })}</ul>
      <Pagination className={styles.pagination} page={page} totalPages={data.totalPages} label={t("adminArticlesPagination")} busy={loading} statusSuffix={data.totalElements} onPageChange={setPage} />
    </>}
    <ConfirmDialog
      open={pendingEditorChange !== null}
      title={t("articleDiscardTitle")}
      description={t("articleDiscardDescription")}
      cancelLabel={t("articleKeepEditing")}
      confirmLabel={t("articleDiscardChanges")}
      trigger={pendingEditorChange?.trigger ?? null}
      onCancel={() => setPendingEditorChange(null)}
      onConfirm={() => {
        if (!pendingEditorChange) return;
        const { item, trigger } = pendingEditorChange;
        setPendingEditorChange(null);
        if (item) editArticle(item, trigger);
        else cancelEditing();
      }}
    />
  </section>;
}
