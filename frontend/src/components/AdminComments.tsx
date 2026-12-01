import { Link } from "react-router-dom";
import AdminLoading from "./AdminLoading";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { deleteAdminComment, dismissAdminCommentReport, getAdminComments, getAdminReportedComments, publishAdminComment, setAdminCommentHidden, type AdminComment, type AdminReportedComment } from "../api/admin.api";
import type { Page } from "../api/types";
import { useAuth } from "../context/AuthContext";
import Pagination from "./Pagination";
import RetryNotice from "./RetryNotice";
import { formatReviewDate, useLocale } from "../i18n";
import { getUserName } from "../utils/userIdentity";
import styles from "./AdminShared.module.css";
import dialogStyles from "./AdminConfirmDialog.module.css";

type VisibilityFilter = "all" | "visible" | "hidden" | "pending";
type CommentFilter = VisibilityFilter | "reported";

const hiddenValue = (filter: CommentFilter) => filter === "all" || filter === "reported" || filter === "pending" ? undefined : filter === "hidden";
export default function AdminComments() {
  const { t, lang, path } = useLocale();
  const { user } = useAuth();
  const [data, setData] = useState<Page<AdminComment | AdminReportedComment> | null>(null);
  const [filter, setFilter] = useState<CommentFilter>("all");
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [actionError, setActionError] = useState<"moderate" | "delete" | "report" | "publish" | false>(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ comment: AdminComment; trigger: HTMLButtonElement } | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const deleteDialogCancel = useRef<HTMLButtonElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const focusAfterReload = useRef(false);
  const retryReload = useRef(false);
  const reloadFocusOrigin = useRef<HTMLElement | null>(null);
  const queryGeneration = useRef(0);
  const mounted = useRef(true);
  const actor = `${user?.id ?? ""}:${user?.role ?? ""}`;
  const currentActor = useRef(actor);
  const mutationToken = useRef<object | null>(null);

  useLayoutEffect(() => {
    queryGeneration.current += 1;
    if (deleteDialog.current?.open) deleteDialog.current.close();
    setPendingDelete(null);
    if (currentActor.current !== actor) {
      currentActor.current = actor;
      mutationToken.current = null;
      setBusyId(null);
      setData(null);
      setLoading(true);
      setError(false);
      setActionError(false);
      focusAfterReload.current = false;
      retryReload.current = false;
      reloadFocusOrigin.current = null;
    }
  }, [filter, page, lang, actor]);

  useEffect(() => {
    if (!pendingDelete || !deleteDialog.current) return;
    if (!deleteDialog.current.open) deleteDialog.current.showModal();
    deleteDialogCancel.current?.focus();
  }, [pendingDelete]);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => { focusAfterReload.current = false; retryReload.current = false; reloadFocusOrigin.current = null; }, [lang]);

  useEffect(() => {
    if (!focusAfterReload.current || loading || busyId !== null) return;
    if (!error && data === null) return;
    const generation = queryGeneration.current;
    const frame = window.requestAnimationFrame(() => {
      if (!focusAfterReload.current) return;
      const origin = reloadFocusOrigin.current;
      const isRetry = retryReload.current;
      focusAfterReload.current = false;
      retryReload.current = false;
      reloadFocusOrigin.current = null;
      if (!mounted.current || queryGeneration.current !== generation || !origin) return;
      const active = document.activeElement;
      if (active !== document.body && active !== origin) return;
      if (isRetry && error) {
        sectionRef.current?.querySelector<HTMLButtonElement>("[data-retry-button]")?.focus();
        return;
      }
      if (origin.isConnected && !origin.matches(":disabled")) origin.focus();
      else if (!origin.isConnected) headingRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [loading, error, data, lang, busyId]);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(false);
    setData(null);
    (filter === "reported" ? getAdminReportedComments(page) : getAdminComments(page, hiddenValue(filter), filter === "pending" ? true : undefined))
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
  }, [filter, page, revision, actor]);

  const changeFilter = (next: CommentFilter) => {
    focusAfterReload.current = false;
    reloadFocusOrigin.current = null;
    setFilter(next);
    setPage(0);
  };

  const dismissReport = async (comment: AdminReportedComment, origin: HTMLButtonElement) => {
    if (busyId !== null || currentActor.current !== actor) return;
    const token = {};
    mutationToken.current = token;
    const isCurrentActor = () => mounted.current && currentActor.current === actor && mutationToken.current === token;
    const generation = queryGeneration.current;
    setBusyId(comment.id);
    setActionError(false);
    try {
      await dismissAdminCommentReport(comment.reportId);
      if (!isCurrentActor()) return;
      if (queryGeneration.current !== generation) { setRevision(value => value + 1); return; }
      reloadFocusOrigin.current = origin;
      focusAfterReload.current = true;
      if (data?.content.length === 1 && page > 0) setPage(value => value - 1);
      else setRevision(value => value + 1);
    } catch {
      if (!isCurrentActor()) return;
      setActionError("report");
    } finally {
      if (isCurrentActor()) { mutationToken.current = null; setBusyId(null); }
    }
  };

  const toggleHidden = async (comment: AdminComment, origin: HTMLButtonElement) => {
    if (busyId !== null || currentActor.current !== actor) return;
    const token = {};
    mutationToken.current = token;
    const isCurrentActor = () => mounted.current && currentActor.current === actor && mutationToken.current === token;
    focusAfterReload.current = false;
    reloadFocusOrigin.current = null;
    const generation = queryGeneration.current;
    setBusyId(comment.id);
    setActionError(false);
    try {
      const { data: updated } = await setAdminCommentHidden(comment.id, !comment.isHidden, comment.isHidden ? "" : t("moderationDefaultReason"));
      if (!isCurrentActor()) return;
      // A response from the previous filter/page/locale must not update the
      // new view with captured pagination or move focus away from its control.
      if (queryGeneration.current !== generation) {
        focusAfterReload.current = false;
        setRevision(value => value + 1);
        return;
      }
      reloadFocusOrigin.current = origin;
      focusAfterReload.current = true;
      const leavesFilter = filter !== "all" && updated.isHidden !== hiddenValue(filter);
      if (leavesFilter) {
        if (data?.content.length === 1 && page > 0) setPage(value => value - 1);
        else setRevision(value => value + 1);
      } else {
        setData(current => current ? { ...current, content: current.content.map(item => item.id === updated.id ? updated : item) } : current);
      }
    } catch {
      if (!isCurrentActor()) return;
      setActionError("moderate");
      if (queryGeneration.current !== generation) {
        focusAfterReload.current = false;
        setRevision(value => value + 1);
      } else {
        reloadFocusOrigin.current = origin;
        focusAfterReload.current = true;
      }
    } finally {
      if (isCurrentActor()) { mutationToken.current = null; setBusyId(null); }
    }
  };

  const publishComment = async (comment: AdminComment, origin: HTMLButtonElement) => {
    if (!comment.publicationPending || busyId !== null || currentActor.current !== actor) return;
    const token = {};
    mutationToken.current = token;
    const isCurrentActor = () => mounted.current && currentActor.current === actor && mutationToken.current === token;
    const generation = queryGeneration.current;
    setBusyId(comment.id);
    setActionError(false);
    try {
      await publishAdminComment(comment.id);
      if (!isCurrentActor()) return;
      if (queryGeneration.current !== generation) { setRevision(value => value + 1); return; }
      reloadFocusOrigin.current = origin;
      focusAfterReload.current = true;
      if (filter === "pending" && data?.content.length === 1 && page > 0) setPage(value => value - 1);
      else setRevision(value => value + 1);
    } catch {
      if (!isCurrentActor()) return;
      setActionError("publish");
    } finally { if (isCurrentActor()) { mutationToken.current = null; setBusyId(null); } }
  };

  const deleteComment = async (comment: AdminComment, origin: HTMLButtonElement) => {
    if (busyId !== null || currentActor.current !== actor) return;
    const token = {};
    mutationToken.current = token;
    const isCurrentActor = () => mounted.current && currentActor.current === actor && mutationToken.current === token;
    focusAfterReload.current = false;
    reloadFocusOrigin.current = null;
    const generation = queryGeneration.current;
    setBusyId(comment.id);
    setActionError(false);
    try {
      await deleteAdminComment(comment.id);
      if (!isCurrentActor()) return;
      if (queryGeneration.current !== generation) {
        focusAfterReload.current = false;
        setRevision(value => value + 1);
        return;
      }
      reloadFocusOrigin.current = origin;
      focusAfterReload.current = true;
      if (data?.content.length === 1 && page > 0) setPage(value => value - 1);
      else setRevision(value => value + 1);
    } catch {
      if (!isCurrentActor()) return;
      setActionError("delete");
      if (queryGeneration.current !== generation) {
        focusAfterReload.current = false;
        setRevision(value => value + 1);
      } else {
        reloadFocusOrigin.current = origin;
        focusAfterReload.current = true;
      }
    } finally {
      if (isCurrentActor()) { mutationToken.current = null; setBusyId(null); }
    }
  };

  const requestDelete = (comment: AdminComment, trigger: HTMLButtonElement) => {
    if (busyId !== null || currentActor.current !== actor) return;
    focusAfterReload.current = false;
    reloadFocusOrigin.current = null;
    setPendingDelete({ comment, trigger });
  };

  const cancelDelete = () => {
    if (deleteDialog.current?.open) deleteDialog.current.close();
    const trigger = pendingDelete?.trigger;
    setPendingDelete(null);
    window.requestAnimationFrame(() => {
      if (trigger?.isConnected) trigger.focus();
    });
  };

  const confirmDelete = () => {
    if (!pendingDelete || busyId !== null) return;
    const { comment, trigger } = pendingDelete;
    if (deleteDialog.current?.open) deleteDialog.current.close();
    setPendingDelete(null);
    void deleteComment(comment, trigger);
  };

  return <section ref={sectionRef} className={`${styles.section} ${styles.commentsSection}`} aria-label={t("adminComments")} aria-busy={loading || busyId !== null}>
    <h2 className={styles.title} ref={headingRef} tabIndex={-1}>{t("adminCommentsTitle")}</h2>
    {actionError && <p className={styles.error} role="alert">{t(actionError === "publish" ? "adminPublishError" : actionError === "delete" ? "adminCommentDeleteError" : actionError === "report" ? "adminReviewReportDismissError" : "adminCommentModerationError")}</p>}
    <div className={styles.commentsToolbar}>
      <Link className={styles.reportedCommentsLink} to={`${path("/admin")}?view=reported-comments`}>{t("viewReportedComments")}</Link>
      <label className={styles.filter}>{t("adminVisibilityFilter")}{" "}
        <select className={styles.control} value={filter} onChange={event => changeFilter(event.target.value as CommentFilter)}>
          <option value="all">{t("allVisibilityStates")}</option>
          <option value="visible">{t("visibleOnly")}</option>
          <option value="hidden">{t("hiddenOnly")}</option>
          <option value="pending">{t("publicationPendingOnly")}</option>
          <option value="reported">{t("reportedOnly")}</option>
        </select>
      </label>
    </div>
    {loading && <AdminLoading label={t("loading")} layout="comments" />}
    {error && <RetryNotice className={styles.error} message={t("adminLoadError")} retryLabel={t("retry")} disabled={loading} busy={loading} onRetry={() => { reloadFocusOrigin.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; retryReload.current = true; focusAfterReload.current = true; setRevision(value => value + 1); }} />}
    {data && data.content.length === 0 && <p>{t("noAdminComments")}</p>}
    {data && <>
      <ul className={styles.list}>{data.content.map(comment => {
        return <li className={styles.row} key={"reportId" in comment ? comment.reportId : comment.id}>
        <div className={styles.commentMain}>
          <strong className={styles.commentIdentity}>{getUserName({ username: comment.username }, t("someone"))}</strong>
          <p className={styles.commentText}>{comment.content}</p>
          {comment.publicationPending && <p className={styles.reviewStatus}>{t("publicationPendingStatus")}</p>}
          {comment.listId != null && <Link to={path(`/lists/public/${comment.listId}`)}>{t("viewList")} #{comment.listId}</Link>}
        </div>
        <div className={styles.commentSide}>
          <div className={styles.commentDate}>
            <span>{t("year")}</span>
            <time dateTime={comment.createdAt}>{formatReviewDate(comment.createdAt, lang)}</time>
          </div>
          <div className={styles.commentMetric}>
            <span>{t("likes")}</span>
            <strong>{comment.parentLikesCount}</strong>
          </div>
          <div className={styles.commentMetric}>
            <span>{t("adminReportedCommentsReplies")}</span>
            <strong>{comment.parentRepliesCount}</strong>
          </div>
          <p className={`srOnly ${styles.commentStatus}`}>{comment.isHidden ? t("hiddenComment") : t("visibleComment")}</p>
          {filter === "reported" && "reportId" in comment && <p className={styles.commentDate}>{t("reportedReason")}: {t(`reviewReportReason_${comment.reportReason}`)} · {formatReviewDate(comment.reportCreatedAt, lang)}</p>}
          <div className={styles.rowActions}>
            {filter === "reported" && "reportId" in comment && <button type="button" aria-busy={busyId === comment.id} disabled={busyId !== null} onClick={event => void dismissReport(comment, event.currentTarget)}>{busyId === comment.id ? t("loading") : t("dismissReport")}</button>}
            {comment.publicationPending && <button type="button" aria-busy={busyId === comment.id} disabled={busyId !== null} onClick={event => void publishComment(comment, event.currentTarget)}>{busyId === comment.id ? t("loading") : t("publishPendingContent")}</button>}
            <button type="button" aria-busy={busyId === comment.id} disabled={busyId !== null} onClick={event => void toggleHidden(comment, event.currentTarget)}>{busyId === comment.id ? t("loading") : comment.isHidden ? t("unhideComment") : t("hideComment")}</button>
            <button type="button" aria-busy={busyId === comment.id} disabled={busyId !== null} onClick={event => requestDelete(comment, event.currentTarget)}>{busyId === comment.id ? t("loading") : t("deleteComment")}</button>
          </div>
        </div>
      </li>;
      })}</ul>
      <Pagination className={styles.pagination} page={page} totalPages={data.totalPages} label={t("adminCommentsPagination")} variant="numbers" busy={loading} statusSuffix={data.totalElements} onPageChange={nextPage => { focusAfterReload.current = false; reloadFocusOrigin.current = null; setPage(nextPage); }} />
    </>}
    <dialog className={dialogStyles.deleteDialog} ref={deleteDialog} role="alertdialog" aria-labelledby="admin-comment-delete-title" aria-describedby="admin-comment-delete-description" onCancel={event => {
      event.preventDefault();
      cancelDelete();
    }}>
      <h3 id="admin-comment-delete-title">{t("deleteComment")}</h3>
      {pendingDelete && <p id="admin-comment-delete-description">{t("adminCommentDeleteConfirm")} <strong>{getUserName({ username: pendingDelete.comment.username }, t("someone"))}</strong></p>}
      <div className={dialogStyles.deleteDialogActions}>
        <button type="button" ref={deleteDialogCancel} disabled={busyId !== null} onClick={cancelDelete}>{t("cancel")}</button>
        <button type="button" className={dialogStyles.deleteDialogConfirm} disabled={busyId !== null} aria-busy={busyId === pendingDelete?.comment.id} onClick={confirmDelete}>{busyId === pendingDelete?.comment.id ? t("loading") : t("deleteComment")}</button>
      </div>
    </dialog>
  </section>;
}
