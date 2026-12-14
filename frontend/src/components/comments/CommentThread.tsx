import { useCallback, useEffect, useRef, useState } from "react";
import { isAxiosError } from "axios";
import { Link, useLocation } from "react-router-dom";
import { addComment, addListComment, commentPageSize, deleteComment, getComments, getListComments, updateComment, type Comment } from "../../api/comments.api";
import { getSitePolicyErrorKey } from "../../api/site-policy-errors";
import Pagination from "../Pagination";
import RetryButton from "../RetryButton";
import ConfirmDialog from "../ConfirmDialog";
import ContentReportAction from "../ContentReportAction";
import { useAuth } from "../../context/AuthContext";
import { useLocale } from "../../i18n";
import { getUserName } from "../../utils/userIdentity";
import styles from "./CommentThread.module.css";

type CommentAction = { type: "save"; commentId: number | null; text: string } | { type: "delete"; id: number };

type ThreadTarget = ({ reviewId: number; listId?: never } | { listId: number; reviewId?: never }) & { presentation?: "public-list" };

function CommentErrorNotice({ kind, message, retryLabel, onRetry, disabled = false, busy = false, compactType }: {
  kind: "load" | "action";
  message: string;
  retryLabel: string;
  onRetry: () => void;
  disabled?: boolean;
  busy?: boolean;
  compactType?: "add" | "load";
}) {
  return <div className={`${styles.error} ${compactType ? styles.errorCompact : ""} ${compactType === "load" ? styles.errorCompactLoad : ""}`} data-comment-error={kind} role="alert"><p>{message}</p><RetryButton label={retryLabel} disabled={disabled} busy={busy} onClick={onRetry} /></div>;
}

export default function CommentThread(props: ThreadTarget) {
  const { isAuth, user, ready } = useAuth();
  const target = props.listId === undefined ? `review:${props.reviewId}` : `list:${props.listId}`;
  // Carry only the reader's open/closed choice across initial profile loading.
  // Drafts, permissions and comments stay scoped to the current account.
  const [opening, setOpening] = useState<string | null>(null);
  useEffect(() => {
    if (ready || opening !== target) setOpening(null);
  }, [ready, target, opening]);
  return <CommentThreadContent key={`${target}:${isAuth ? user?.id : "guest"}`} {...props}
    resumeOpen={isAuth && opening === target}
    onEarlyToggle={ready ? undefined : open => setOpening(open ? target : null)} />;
}

function CommentThreadContent(props: ThreadTarget & { resumeOpen: boolean; onEarlyToggle?: (open: boolean) => void }) {
  const resumeOpen = useRef(props.resumeOpen);
  const targetId = props.listId ?? props.reviewId;
  const isList = props.listId !== undefined;
  const { isAuth, user } = useAuth();
  const { lang, path, t } = useLocale();
  const unavailableMessage = t(isList ? "publicListUnavailable" : "reviewNotFound");
  const { pathname, search, hash } = useLocation();
  const threadAnchor = `${isList ? "list" : "review"}-comments-${targetId}`;
  const [expanded, setExpanded] = useState(false);
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [editDrafts, setEditDrafts] = useState(() => new Map<number, string>());
  const [loadFailure, setLoadFailure] = useState<{ page: number; unavailable: boolean } | null>(null);
  const failedPage = loadFailure?.page ?? null;
  const [actionError, setActionError] = useState("");
  const [sendConfirmed, setSendConfirmed] = useState(false);
  const [pendingAction, setPendingAction] = useState<CommentAction | null>(null);
  const [loading, setLoading] = useState(false);
  const [mutationBusy, setMutationBusy] = useState<"save" | "delete" | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ id: number; trigger: HTMLButtonElement } | null>(null);
  const requestId = useRef(0);
  const pendingLoadFocus = useRef<{ targetId: number; origin: HTMLElement | null } | null>(null);
  const pendingActionFocus = useRef<{ targetId: number; origin: Element | null } | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const mutationRequest = useRef(0);
  const currentReviewId = useRef(targetId);
  currentReviewId.current = targetId;
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  useEffect(() => () => {
    requestId.current += 1;
    mutationRequest.current += 1;
  }, []);

  useEffect(() => {
    requestId.current += 1;
    mutationRequest.current += 1;
    setExpanded(false);
    setComments([]);
    setNewComment("");
    setEditing(null);
    setEditDrafts(new Map());
    setLoadFailure(null);
    setActionError("");
    setSendConfirmed(false);
    setPendingAction(null);
    setLoading(false);
    setMutationBusy(null);
    setPage(0);
    setTotalPages(0);
    pendingLoadFocus.current = null;
    pendingActionFocus.current = null;
  }, [targetId]);

  useEffect(() => {
    const pending = pendingLoadFocus.current;
    if (!pending || loading) return;
    const frame = window.requestAnimationFrame(() => {
      if (pendingLoadFocus.current !== pending) return;
      pendingLoadFocus.current = null;
      if (pending.targetId !== currentReviewId.current) return;
      const active = document.activeElement;
      if (active !== document.body && active !== pending.origin) return;
      if (failedPage !== null) panelRef.current?.querySelector<HTMLButtonElement>('[data-comment-error="load"] [data-retry-button]')?.focus();
      else panelRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [loading, failedPage, comments, targetId]);

  useEffect(() => {
    const pending = pendingActionFocus.current;
    if (!pending || mutationBusy !== null || loading) return;
    const frame = window.requestAnimationFrame(() => {
      if (pendingActionFocus.current !== pending) return;
      pendingActionFocus.current = null;
      if (pending.targetId !== currentReviewId.current) return;
      const active = document.activeElement;
      if (active !== document.body && active !== pending.origin) return;
      if (actionError) {
        const notice = panelRef.current?.querySelector<HTMLElement>('[data-comment-error="action"]');
        notice?.querySelector<HTMLButtonElement>("[data-retry-button]")?.focus({ preventScroll: true });
        notice?.scrollIntoView({ block: "center", behavior: "instant" });
      } else {
        panelRef.current?.focus();
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [actionError, comments, loading, mutationBusy, targetId]);

  const retryLoad = () => {
    if (failedPage === null) return;
    pendingActionFocus.current = null;
    pendingLoadFocus.current = { targetId, origin: document.activeElement instanceof HTMLElement ? document.activeElement : null };
    void load(failedPage);
  };

  const clearUnavailableThread = useCallback(() => {
    setComments([]);
    setPage(0);
    setTotalPages(0);
    setEditing(null);
    setPendingDelete(null);
    setSendConfirmed(false);
  }, []);

  const load = useCallback(async (requestedPage: number) => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setLoadFailure(null);
    try {
      const { data } = await (isList ? getListComments(targetId, requestedPage) : getComments(targetId, requestedPage));
      if (currentRequest !== requestId.current || currentReviewId.current !== targetId) return;
      setComments(data.content);
      setPage(data.number);
      setTotalPages(data.totalPages);
    } catch (error) {
      if (currentRequest !== requestId.current || currentReviewId.current !== targetId) return;
      const unavailable = isAxiosError(error) && error.response?.status === 404;
      if (unavailable) {
        clearUnavailableThread();
        setActionError("");
        setPendingAction(null);
      }
      setLoadFailure({ page: unavailable ? 0 : requestedPage, unavailable });
    } finally {
      if (currentRequest === requestId.current && currentReviewId.current === targetId) setLoading(false);
    }
  }, [clearUnavailableThread, isList, targetId]);

  useEffect(() => {
    const linked = hash === `#${threadAnchor}`;
    if (!linked && !resumeOpen.current) return;
    if (linked) resumeOpen.current = false;
    setExpanded(true);
    if (linked || document.activeElement === document.body) {
      pendingLoadFocus.current = { targetId, origin: document.activeElement instanceof HTMLElement ? document.activeElement : null };
    }
    void load(0);
  }, [hash, load, targetId, threadAnchor]);

  const toggle = () => {
    const next = !expanded;
    resumeOpen.current = false;
    props.onEarlyToggle?.(next);
    setExpanded(next);
    if (next) void load(failedPage ?? page);
    else setSendConfirmed(false);
  };

  const startMutation = (kind: "save" | "delete") => {
    if (mutationBusy || currentReviewId.current !== targetId) return null;
    const currentMutation = ++mutationRequest.current;
    setMutationBusy(kind);
    setSendConfirmed(false);
    return currentMutation;
  };

  const isCurrentMutation = (currentMutation: number) =>
    currentMutation === mutationRequest.current && currentReviewId.current === targetId;

  const clearEditDraft = (commentId: number) => {
    setEditDrafts(current => {
      if (!current.has(commentId)) return current;
      const remaining = new Map(current);
      remaining.delete(commentId);
      return remaining;
    });
    setEditing(current => current === commentId ? null : current);
  };

  const rememberActionFocus = () => {
    pendingLoadFocus.current = null;
    pendingActionFocus.current = { targetId, origin: document.activeElement };
  };

  const saveComment = async (value: string, commentId: number | null) => {
    if (!value.trim()) return;
    const currentMutation = startMutation("save");
    if (currentMutation === null) return;
    rememberActionFocus();
    setActionError("");
    setPendingAction(null);
    try {
      const { data: saved } = commentId !== null ? await updateComment(commentId, value)
        : isList ? await addListComment(targetId, value) : await addComment(targetId, value);
      if (!isCurrentMutation(currentMutation)) return;
      if (commentId === null) {
        setNewComment("");
        const appendOnCurrentPage = !loading && page >= totalPages - 1 && comments.length < commentPageSize;
        if (saved?.id && (saved.publicationPending || appendOnCurrentPage)) {
          setComments(current => current.some(comment => comment.id === saved.id) ? current : [...current, saved]);
        } else {
          setSendConfirmed(true);
        }
      } else {
        setComments(current => current.map(comment => {
          if (comment.id !== commentId) return comment;
          return saved?.id === commentId ? saved : { ...comment, text: value };
        }));
        clearEditDraft(commentId);
      }
      if (commentId !== null || !saved?.publicationPending) await load(page);
    } catch (error) {
      if (!isCurrentMutation(currentMutation)) return;
      setPendingAction({ type: "save", commentId, text: value });
      const createStatus = commentId === null && isAxiosError(error) ? error.response?.status : undefined;
      if (createStatus === 404) {
        // A list or review can become unavailable while the reader is composing.
        // Invalidate any older page load without discarding the unsent text.
        requestId.current += 1;
        pendingLoadFocus.current = null;
        setLoading(false);
        setLoadFailure(null);
        clearUnavailableThread();
        setActionError(unavailableMessage);
        return;
      }
      const policyError = getSitePolicyErrorKey(error);
      const message = policyError ? t(policyError) : createStatus === 403 ? t(isList ? "listCommentRepliesRestricted" : "commentRepliesRestricted")
        : commentId !== null ? t("updateCommentError") : t("createCommentError");
      setActionError(message);
    } finally {
      if (isCurrentMutation(currentMutation)) setMutationBusy(null);
    }
  };

  const submit = (event: React.FormEvent, text: string, commentId: number | null) => {
    event.preventDefault();
    void saveComment(text.trim(), commentId);
  };

  const clearPendingSave = () => {
    if (pendingAction?.type === "save") {
      setPendingAction(null);
      setActionError("");
      pendingActionFocus.current = null;
    }
  };

  const deleteCommentAction = async (id: number) => {
    const currentMutation = startMutation("delete");
    if (currentMutation === null) return;
    rememberActionFocus();
    setActionError("");
    setPendingAction(null);
    try {
      await deleteComment(id);
      if (!isCurrentMutation(currentMutation)) return;
      setComments(current => current.filter(comment => comment.id !== id));
      clearEditDraft(id);
      await load(page > 0 && comments.length === 1 ? page - 1 : page);
    } catch {
      if (!isCurrentMutation(currentMutation)) return;
      setPendingAction({ type: "delete", id });
      setActionError(t("deleteCommentError"));
    } finally {
      if (isCurrentMutation(currentMutation)) setMutationBusy(null);
    }
  };

  const remove = (id: number, trigger: HTMLButtonElement) => {
    if (mutationBusy !== null) return;
    setPendingDelete({ id, trigger });
  };

  const retryAction = () => {
    if (!pendingAction) return;
    if (pendingAction.type === "save") void saveComment(pendingAction.text, pendingAction.commentId);
    else {
      rememberActionFocus();
      void deleteCommentAction(pendingAction.id);
    }
  };

  const editingVisibleComment = comments.some(comment => comment.id === editing);

  return <section id={threadAnchor} className={`${styles.section} ${isList && props.presentation === "public-list" ? styles.publicList : ""}`} aria-label={t("commentsSection")} aria-busy={loading || mutationBusy !== null}>
    <button type="button" onClick={toggle} aria-expanded={expanded}>{expanded ? t("hideComments") : t("showComments")}</button>
    {expanded && <div className={styles.panel} ref={panelRef} tabIndex={-1} data-comments-panel>
      {loading && <p className={styles.loading} role="status">{t("loading")}</p>}
      {loadFailure && <CommentErrorNotice kind="load" message={loadFailure.unavailable ? unavailableMessage : t("loadCommentsError")} compactType={lang === "en" ? "load" : undefined} retryLabel={t("retry")} disabled={loading} busy={loading} onRetry={retryLoad} />}
      {actionError && <CommentErrorNotice kind="action" message={actionError} compactType={lang === "en" && actionError !== t("listCommentRepliesRestricted") ? "add" : undefined} retryLabel={mutationBusy ? t("loading") : t("retry")} disabled={mutationBusy !== null} busy={mutationBusy !== null} onRetry={retryAction} />}
      {sendConfirmed && <p role="status">{t("commentSent")}</p>}
      {!loading && failedPage === null && !actionError && comments.length === 0 && <p>{t("noComments")}</p>}
      <ul className={styles.list}>
        {comments.map(comment => {
          const canEdit = isAuth && comment.userId === user?.id;
          const canDelete = isAuth && (canEdit || user?.role === "ADMIN");
          const isEditing = editing === comment.id;
          const editText = editDrafts.get(comment.id) ?? comment.text;
          return <li className={styles.item} key={comment.id}>
            <strong>{getUserName({ username: comment.username }, t("someone"))}</strong>{isEditing ? <form onSubmit={event => submit(event, editText, comment.id)} aria-busy={mutationBusy === "save"}>
              <textarea className={styles.textarea} aria-label={t("editComment")} required maxLength={2000} value={editText} disabled={mutationBusy !== null} onChange={event => {
                const value = event.target.value;
                setEditDrafts(current => new Map(current).set(comment.id, value));
                clearPendingSave();
              }} />
              <button type="submit" aria-busy={mutationBusy === "save"} disabled={mutationBusy !== null || !editText.trim()}>{mutationBusy === "save" ? t("saving") : t("save")}</button>{" "}
              <button type="button" disabled={mutationBusy !== null} onClick={() => { clearEditDraft(comment.id); clearPendingSave(); }}>{t("cancel")}</button>
            </form> : <p className={styles.itemText}>{comment.text}</p>}
            {comment.publicationPending && canEdit && <p role="status">{t("publicationPendingStatus")}</p>}
            {canDelete && !isEditing && <>{canEdit && <button type="button" disabled={mutationBusy !== null} onClick={() => { setEditing(comment.id); clearPendingSave(); }}>{t("editComment")}</button>}{" "}<button type="button" disabled={mutationBusy !== null} aria-busy={mutationBusy === "delete"} onClick={event => remove(comment.id, event.currentTarget)}>{mutationBusy === "delete" ? t("deleting") : t("deleteComment")}</button></>}
            {isAuth && comment.userId !== user?.id && <ContentReportAction key={`${user?.id}:${comment.id}`} type="comment" id={comment.id} />}
          </li>;
        })}
      </ul>
      {!loading && failedPage === null && <Pagination className={styles.pagination} page={page} totalPages={totalPages} label={t("commentsPagination")} busy={loading || mutationBusy !== null} onPageChange={requestedPage => {
        clearPendingSave();
        setSendConfirmed(false);
        void load(requestedPage);
      }} />}
      {isAuth ? <form className={styles.form} onSubmit={event => submit(event, newComment, null)}>
        <label className={styles.field}>{t("yourComment")}<textarea className={styles.textarea} required maxLength={2000} value={newComment} disabled={editingVisibleComment || mutationBusy !== null} onChange={event => { setNewComment(event.target.value); clearPendingSave(); }} /></label>
        {!editingVisibleComment && <button type="submit" aria-busy={mutationBusy === "save"} disabled={mutationBusy !== null || !newComment.trim()}>{mutationBusy === "save" ? t("saving") : t("sendComment")}</button>}
      </form> : <>
        {isList && props.presentation === "public-list" && <form className={styles.form} onSubmit={event => event.preventDefault()}>
          <label className={styles.field}>{t("yourComment")}<textarea className={styles.textarea} disabled aria-label={t("yourComment")} /></label>
          <button type="button" disabled>{t("sendComment")}</button>
        </form>}
        <Link className={styles.signIn} to={path("/login")} state={{ returnTo: `${pathname}${search}#${threadAnchor}` }}>
          {t("loginToComment")}
        </Link>
      </>}
    </div>}
    <ConfirmDialog open={pendingDelete !== null} title={t("deleteComment")} description={t("deleteCommentConfirm")} cancelLabel={t("cancel")} confirmLabel={t("deleteComment")} trigger={pendingDelete?.trigger ?? null} onCancel={() => setPendingDelete(null)} onConfirm={() => { const id = pendingDelete?.id; setPendingDelete(null); if (id !== undefined) void deleteCommentAction(id); }} />
  </section>;
}
