import AdminLoading from "./AdminLoading";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { deleteAdminUser, getAdminUser, getAdminUserOverview, getAdminUsers, setAdminHq, setAdminUserActive, updateAdminUser, type AdminUser, type AdminUserOverview } from "../api/admin.api";
import type { Page } from "../api/types";
import { useAuth } from "../context/AuthContext";
import Pagination from "./Pagination";
import ResilientImage from "./ResilientImage";
import RetryNotice from "./RetryNotice";
import AdminAnnouncementComposer, { type PendingAnnouncementRequest } from "./AdminAnnouncementComposer";
import { formatDateTime, localizeAuditAction, localizeAuditTarget, localizeUserRole, useLocale } from "../i18n";
import { getUserInitial, getUserName } from "../utils/userIdentity";
import styles from "./AdminShared.module.css";
import tableStyles from "./AdminUsers.module.css";

interface Props {
  onHqCountChange: (delta: number) => void;
  activityMode?: boolean;
  profileUserId?: number;
  onOpenUserProfile: (id: number) => void;
  onCloseUserProfile: () => void;
}

export default function AdminUsers({ onHqCountChange, activityMode = false, profileUserId, onOpenUserProfile, onCloseUserProfile }: Props) {
  const { lang, path, t } = useLocale();
  const { user } = useAuth();
  const [data, setData] = useState<Page<AdminUser> | null>(null);
  const [draftQuery, setDraftQuery] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [actionError, setActionError] = useState<"adminSelfChangeError" | "adminSelfDeleteError" | "adminLastAdminError" | "adminUserActionError" | "adminDeleteUserError" | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const selectedId = profileUserId ?? null;
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);
  const [displayNameDraft, setDisplayNameDraft] = useState("");
  const [avatarUrlDraft, setAvatarUrlDraft] = useState("");
  const [profileSaveFeedback, setProfileSaveFeedback] = useState<"saved" | "error" | "invalidName" | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(false);
  const [detailOverview, setDetailOverview] = useState<AdminUserOverview | null>(null);
  const [detailOverviewLoading, setDetailOverviewLoading] = useState(false);
  const [detailOverviewError, setDetailOverviewError] = useState(false);
  const [detailAttempt, setDetailAttempt] = useState(0);
  const [detailOverviewAttempt, setDetailOverviewAttempt] = useState(0);
  const [noticeReason, setNoticeReason] = useState<"COMPLAINT" | "BLOCKING" | null>(null);
  const noticeTrigger = useRef<HTMLButtonElement | null>(null);
  const pendingNoticeRequest = useRef<PendingAnnouncementRequest | null>(null);
  const detailRequest = useRef(0);
  const detailOverviewRequest = useRef(0);
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const usersHeading = useRef<HTMLHeadingElement>(null);
  const detailTrigger = useRef<{ element: HTMLButtonElement; userId: number } | null>(null);
  const overviewHeading = useRef<HTMLHeadingElement>(null);
  const identityError = useRef<HTMLDivElement>(null);
  const overviewError = useRef<HTMLDivElement>(null);
  const catalogRequest = useRef(0);
  const scopeGeneration = useRef(0);
  const mounted = useRef(false);
  const retryFocus = useRef<{ kind: "catalog" | "identity" | "overview"; scope: number; request: number; origin: HTMLElement | null } | null>(null);
  const actor = `${user?.id ?? ""}:${user?.role ?? ""}`;
  const currentActor = useRef(actor);
  const currentSelectedId = useRef(selectedId);
  const mutationToken = useRef<object | null>(null);
  const actionAlert = useRef<HTMLParagraphElement>(null);
  const usersSection = useRef<HTMLElement>(null);
  const mutationFocus = useRef<{ scope: number; origin: HTMLElement; id: number; action: "role" | "hq" | "active"; error: boolean } | null>(null);
  const pageFocusCarry = useRef<{ page: number; query: string; lang: string; actor: string; focus: NonNullable<typeof retryFocus.current> } | null>(null);

  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      scopeGeneration.current += 1;
      retryFocus.current = null;
      mutationFocus.current = null;
      mutationToken.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    scopeGeneration.current += 1;
    const carry = pageFocusCarry.current;
    retryFocus.current = carry && selectedId === null && carry.page === page && carry.query === query && carry.lang === lang && carry.actor === actor && retryFocus.current === carry.focus
      ? { ...carry.focus, scope: scopeGeneration.current } : null;
    pageFocusCarry.current = null;
    mutationFocus.current = null;
    setActionError(null);
    if (currentActor.current !== actor) { mutationToken.current = null; setBusyId(null); }
    currentActor.current = actor;
    currentSelectedId.current = selectedId;
  }, [selectedId, query, page, lang, user?.id, user?.role]);

  useEffect(() => {
    const pending = mutationFocus.current;
    if (!pending || busyId !== null || loading || detailLoading) return;
    const frame = window.requestAnimationFrame(() => {
      if (mutationFocus.current !== pending) return;
      mutationFocus.current = null;
      if (!mounted.current || scopeGeneration.current !== pending.scope) return;
      if (document.activeElement !== document.body && document.activeElement !== pending.origin) return;
      if (pending.error) actionAlert.current?.focus();
      else {
        const control = usersSection.current?.querySelector<HTMLButtonElement | HTMLSelectElement>(`[data-admin-user-id="${pending.id}"][data-admin-user-action="${pending.action}"]`);
        if (control && !control.disabled) control.focus();
        else (selectedId === null ? usersHeading.current : detailHeading.current)?.focus();
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [busyId, loading, detailLoading, data, selectedUser, actionError, selectedId, lang, page, query]);

  useEffect(() => {
    const pending = retryFocus.current;
    if (!pending) return;
    const request = pending.kind === "catalog" ? catalogRequest.current : pending.kind === "identity" ? detailRequest.current : detailOverviewRequest.current;
    const busy = pending.kind === "catalog" ? loading : pending.kind === "identity" ? detailLoading : detailOverviewLoading;
    const settled = pending.kind === "catalog" ? error || data !== null : pending.kind === "identity" ? detailError || selectedUser !== null : detailOverviewError || detailOverview !== null;
    if (busy || !settled || request !== pending.request) return;
    const frame = window.requestAnimationFrame(() => {
      if (retryFocus.current !== pending) return;
      retryFocus.current = null;
      if (!mounted.current || scopeGeneration.current !== pending.scope) return;
      const latestRequest = pending.kind === "catalog" ? catalogRequest.current : pending.kind === "identity" ? detailRequest.current : detailOverviewRequest.current;
      if (latestRequest !== pending.request || (document.activeElement !== document.body && document.activeElement !== pending.origin)) return;
      const failed = pending.kind === "catalog" ? error : pending.kind === "identity" ? detailError : detailOverviewError;
      const retryScope = pending.kind === "catalog" ? usersSection.current
        : pending.kind === "identity" ? identityError.current : overviewError.current;
      const target = failed
        ? retryScope?.querySelector<HTMLButtonElement>("[data-retry-button]")
        : pending.kind === "catalog" ? usersHeading.current
          : pending.kind === "identity" ? detailHeading.current : overviewHeading.current;
      target?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [loading, error, data, detailLoading, detailError, selectedUser, detailOverviewLoading, detailOverviewError, detailOverview, lang, selectedId, page, query]);

  const retry = (kind: "catalog" | "identity" | "overview") => {
    mutationFocus.current = null;
    const request = kind === "catalog" ? catalogRequest.current : kind === "identity" ? detailRequest.current : detailOverviewRequest.current;
    retryFocus.current = { kind, scope: scopeGeneration.current, request: request + 1, origin: document.activeElement instanceof HTMLElement ? document.activeElement : null };
    if (kind === "catalog") { setLoading(true); setRevision(value => value + 1); }
    else if (kind === "identity") { setDetailLoading(true); setDetailAttempt(value => value + 1); }
    else { setDetailOverviewLoading(true); setDetailOverviewAttempt(value => value + 1); }
  };

  useEffect(() => {
    if (selectedId !== null) {
      detailHeading.current?.focus();
      return;
    }
    const trigger = detailTrigger.current;
    if (!trigger || loading || (!data && !error)) return;
    detailTrigger.current = null;
    if (document.activeElement !== document.body && document.activeElement !== trigger.element) return;
    const restored = trigger.element.isConnected ? trigger.element : usersSection.current?.querySelector<HTMLButtonElement>(
      `[data-admin-user-id="${trigger.userId}"][data-admin-user-action="profile"]`,
    );
    (restored && !restored.disabled ? restored : usersHeading.current)?.focus();
  }, [selectedId, loading, data, error]);

  const explainActionError = (reason: unknown) => {
    const message = (reason as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
    if (message === "Administrators cannot deactivate or demote their own account") return "adminSelfChangeError" as const;
    if (message === "Administrators cannot delete their own account") return "adminSelfDeleteError" as const;
    if (message === "At least one active administrator is required") return "adminLastAdminError" as const;
    return "adminUserActionError" as const;
  };

  useEffect(() => {
    const requestId = ++catalogRequest.current;
    const scope = scopeGeneration.current;
    if (profileUserId !== undefined) {
      setLoading(false);
      setError(false);
      setData(null);
      return;
    }
    let current = true;
    setLoading(true);
    setError(false);
    setActionError(null);
    setData(null);
    getAdminUsers(query, page, activityMode ? 14 : 50)
      .then(({ data: response }) => {
        if (!current || scopeGeneration.current !== scope || catalogRequest.current !== requestId) return;
        const lastPage = Math.max(0, response.totalPages - 1);
        if (page > lastPage) {
          const focus = retryFocus.current;
          if (focus?.kind === "catalog" && focus.scope === scope) pageFocusCarry.current = { page: lastPage, query, lang, actor, focus: { ...focus, request: requestId + 1 } };
          if (pageFocusCarry.current) retryFocus.current = pageFocusCarry.current.focus;
          setPage(lastPage);
          return;
        }
        setData(response);
      })
      .catch(() => { if (current && scopeGeneration.current === scope && catalogRequest.current === requestId) setError(true); })
      .finally(() => { if (current && scopeGeneration.current === scope && catalogRequest.current === requestId) setLoading(false); });
    return () => { current = false; };
  }, [page, profileUserId, query, revision, lang, user?.id, user?.role, activityMode]);

  useEffect(() => {
    const requestId = ++detailRequest.current;
    const scope = scopeGeneration.current;
    if (selectedId === null) {
      setSelectedUser(null);
      setDisplayNameDraft("");
      setAvatarUrlDraft("");
      setProfileSaveFeedback(null);
      setDetailLoading(false);
      setDetailError(false);
      return;
    }

    let current = true;
    setDetailLoading(true);
    setDetailError(false);
    setSelectedUser(null);
    getAdminUser(selectedId)
      .then(({ data: response }) => {
        if (current && scopeGeneration.current === scope && requestId === detailRequest.current) {
          setSelectedUser(response);
          setDisplayNameDraft(response.displayName ?? "");
          setAvatarUrlDraft(response.avatarUrl ?? "");
          setProfileSaveFeedback(null);
        }
      })
      .catch(() => {
        if (current && scopeGeneration.current === scope && requestId === detailRequest.current) setDetailError(true);
      })
      .finally(() => {
        if (current && scopeGeneration.current === scope && requestId === detailRequest.current) setDetailLoading(false);
      });
    return () => { current = false; };
  }, [selectedId, detailAttempt, lang, user?.id, user?.role]);

  useEffect(() => {
    const requestId = ++detailOverviewRequest.current;
    const scope = scopeGeneration.current;
    if (selectedId === null) {
      setDetailOverview(null);
      setDetailOverviewLoading(false);
      setDetailOverviewError(false);
      return;
    }

    let current = true;
    setDetailOverview(null);
    setDetailOverviewLoading(true);
    setDetailOverviewError(false);
    getAdminUserOverview(selectedId)
      .then(({ data: response }) => {
        if (current && scopeGeneration.current === scope && requestId === detailOverviewRequest.current) setDetailOverview(response);
      })
      .catch(() => {
        if (current && scopeGeneration.current === scope && requestId === detailOverviewRequest.current) setDetailOverviewError(true);
      })
      .finally(() => {
        if (current && scopeGeneration.current === scope && requestId === detailOverviewRequest.current) setDetailOverviewLoading(false);
      });
    return () => { current = false; };
  }, [selectedId, detailOverviewAttempt, lang, user?.id, user?.role]);

  const search = (event: React.FormEvent) => {
    event.preventDefault();
    const nextQuery = draftQuery.trim();
    setPage(0);
    if (nextQuery === query) setRevision(value => value + 1);
    else setQuery(nextQuery);
  };
  const formatFollowerCount = (count: number | undefined) => new Intl.NumberFormat(lang, { notation: "compact", maximumFractionDigits: 1 }).format(count ?? 0);

  const changePage = (nextPage: number) => {
    if (nextPage === page || nextPage < 0 || nextPage >= (data?.totalPages ?? 0)) return;
    mutationFocus.current = null;
    const focus = { kind: "catalog" as const, scope: scopeGeneration.current, request: catalogRequest.current + 1, origin: document.activeElement instanceof HTMLElement ? document.activeElement : null };
    retryFocus.current = focus;
    pageFocusCarry.current = { page: nextPage, query, lang, actor, focus };
    setLoading(true);
    setPage(nextPage);
  };

  const refreshCurrentView = () => {
    if (currentSelectedId.current === null) setRevision(value => value + 1);
    else {
      setDetailAttempt(value => value + 1);
      setDetailOverviewAttempt(value => value + 1);
    }
  };

  const mutateUser = async (target: AdminUser, action: "role" | "hq" | "active", origin: HTMLElement, role?: "USER" | "ADMIN") => {
    if (mutationToken.current !== null || (action === "role" && (!role || role === target.role))) return;
    const token = {};
    mutationToken.current = token;
    const scope = scopeGeneration.current;
    const sameActor = () => mounted.current && currentActor.current === actor && mutationToken.current === token;
    const sameScope = () => sameActor() && scopeGeneration.current === scope;
    retryFocus.current = null;
    mutationFocus.current = null;
    setActionError(null);
    setBusyId(target.id);
    try {
      let updated: AdminUser;
      if (action === "hq") updated = (await setAdminHq(target.id, !target.isHq)).data;
      else if (action === "role") updated = (await updateAdminUser(target.id, { role: role! })).data;
      else {
        await setAdminUserActive(target.id, !target.isActive);
        updated = { ...target, isActive: !target.isActive };
      }
      if (!sameActor()) return;
      if (action === "hq" && updated.isHq !== target.isHq) onHqCountChange(updated.isHq ? 1 : -1);
      if (!sameScope()) { refreshCurrentView(); return; }
      setData(current => current ? { ...current, content: current.content.map(item => item.id === updated.id ? updated : item) } : current);
      setSelectedUser(current => current?.id === updated.id ? updated : current);
      if (currentSelectedId.current === target.id) setDetailOverviewAttempt(value => value + 1);
      mutationFocus.current = { scope, origin, id: target.id, action, error: false };
    } catch (reason) {
      if (!sameActor()) return;
      if (!sameScope()) { refreshCurrentView(); return; }
      setActionError(explainActionError(reason));
      mutationFocus.current = { scope, origin, id: target.id, action, error: true };
    } finally {
      if (sameActor()) { mutationToken.current = null; setBusyId(null); }
    }
  };

  const saveProfileFields = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedUser || mutationToken.current !== null || busyId !== null) return;
    const displayName = displayNameDraft.trim();
    if (displayName.length === 1) {
      setProfileSaveFeedback("invalidName");
      return;
    }

    const targetId = selectedUser.id;
    const token = {};
    mutationToken.current = token;
    const scope = scopeGeneration.current;
    const sameActor = () => mounted.current && currentActor.current === actor && mutationToken.current === token;
    const sameScope = () => sameActor() && scopeGeneration.current === scope && currentSelectedId.current === targetId;
    setProfileSaveFeedback(null);
    setActionError(null);
    setBusyId(targetId);
    try {
      const { data: updated } = await updateAdminUser(targetId, {
        displayName,
        avatarUrl: avatarUrlDraft.trim(),
      });
      if (!sameActor()) return;
      if (!sameScope()) {
        refreshCurrentView();
        return;
      }
      setSelectedUser(updated);
      setDisplayNameDraft(updated.displayName ?? "");
      setAvatarUrlDraft(updated.avatarUrl ?? "");
      setData(current => current ? { ...current, content: current.content.map(item => item.id === updated.id ? updated : item) } : current);
      setProfileSaveFeedback("saved");
    } catch {
      if (!sameActor()) return;
      if (!sameScope()) {
        refreshCurrentView();
        return;
      }
      setProfileSaveFeedback("error");
    } finally {
      if (sameActor()) {
        mutationToken.current = null;
        setBusyId(null);
      }
    }
  };

  const deleteUser = async (target: AdminUser, origin: HTMLButtonElement) => {
    if (mutationToken.current !== null || busyId !== null || !window.confirm(t("adminDeleteUserConfirm"))) return;
    const token = {};
    mutationToken.current = token;
    const scope = scopeGeneration.current;
    const sameActor = () => mounted.current && currentActor.current === actor && mutationToken.current === token;
    retryFocus.current = null;
    mutationFocus.current = null;
    setActionError(null);
    setBusyId(target.id);
    try {
      await deleteAdminUser(target.id);
      if (!sameActor()) return;
      if (scopeGeneration.current !== scope || currentSelectedId.current !== target.id) { refreshCurrentView(); return; }
      setSelectedUser(null);
      setDetailOverview(null);
      onCloseUserProfile();
      setRevision(value => value + 1);
    } catch (reason) {
      if (!sameActor()) return;
      setActionError(explainActionError(reason) === "adminUserActionError" ? "adminDeleteUserError" : explainActionError(reason));
      requestAnimationFrame(() => actionAlert.current?.focus());
      if (origin.isConnected) origin.focus();
    } finally {
      if (sameActor()) { mutationToken.current = null; setBusyId(null); }
    }
  };

  const selectUser = (target: AdminUser, trigger: HTMLButtonElement) => {
    detailTrigger.current = { element: trigger, userId: target.id };
    setActionError(null);
    setDetailAttempt(0);
    setDetailOverviewAttempt(0);
    onOpenUserProfile(target.id);
    if (selectedId === target.id) detailHeading.current?.focus();
  };

  const closeUserProfile = () => {
    setNoticeReason(null);
    onCloseUserProfile();
    setSelectedUser(null);
    setDetailOverview(null);
  };

  const openUserNotice = (reason: "COMPLAINT" | "BLOCKING", trigger: HTMLButtonElement) => {
    noticeTrigger.current = trigger;
    setNoticeReason(reason);
  };

  const closeUserNotice = () => {
    setNoticeReason(null);
    window.requestAnimationFrame(() => noticeTrigger.current?.focus());
  };
  const openProfileLabel = t(activityMode ? "adminActivityOpenProfile" : "viewUserProfile");

  return <section ref={usersSection} data-admin-user-list-section={profileUserId === undefined && !activityMode ? "true" : undefined} className={`${styles.section} ${styles.usersSection} ${activityMode ? styles.activityUsersSection : ""} ${selectedId !== null ? styles.userProfileSection : ""}`} aria-label={t(profileUserId === undefined ? "adminUsers" : "adminUserProfile")} aria-busy={loading || detailLoading || detailOverviewLoading || busyId !== null}>
    <h2 ref={profileUserId === undefined ? usersHeading : undefined} className={`${styles.title} ${profileUserId !== undefined ? "srOnly" : ""}`} tabIndex={profileUserId === undefined ? -1 : undefined}>{t(profileUserId === undefined ? activityMode ? "adminActivityTitle" : "adminUserList" : "adminUserProfile")}</h2>
    {actionError && <p ref={actionAlert} className={`${styles.error} ${styles.userRetryFocus}`} tabIndex={-1} role="alert">{t(actionError)}</p>}
    {profileUserId === undefined && <form className={styles.toolbar} onSubmit={search} aria-busy={loading}>
      <input className={styles.control} type="search" aria-label={t("userSearch")} placeholder={t("userSearch")} value={draftQuery} onChange={event => setDraftQuery(event.target.value)} />
      <button type="submit" aria-label={t("search")} data-admin-users-search><i className="fa-solid fa-magnifying-glass" aria-hidden="true" /></button>
    </form>}
    {selectedId !== null && <><section className={styles.detailPanel} id="admin-user-profile" aria-labelledby="admin-user-profile-title" aria-busy={detailLoading || busyId === selectedId}>
      <div className={styles.detailHeader}>
        <div>
          <h3 ref={detailHeading} className={`${styles.detailTitle} ${styles.userRetryFocus}`} id="admin-user-profile-title" tabIndex={-1}>{selectedUser ? getUserName(selectedUser, t("someone")) : t(detailLoading ? "loading" : "adminUserProfile")}</h3>
        </div>
        <button type="button" onClick={closeUserProfile}>{t("close")}</button>
      </div>
      {detailLoading && <AdminLoading label={t("loading")} layout="detail" />}
      {detailError && <div ref={identityError} className={styles.userRetryFocus} tabIndex={-1}><RetryNotice className={styles.error} message={t("loadAdminUserError")} retryLabel={t("retry")} disabled={detailLoading} busy={detailLoading} onRetry={() => retry("identity")} /></div>}
      {selectedUser && <>
        <form className={styles.adminProfileForm} onSubmit={saveProfileFields} aria-busy={busyId === selectedUser.id}>
          <div className={styles.adminProfileColumns}>
            <div className={styles.adminProfileColumn}>
              <div className={styles.adminProfileField}><label htmlFor={`admin-display-name-${selectedUser.id}`}>{t("adminUserNameColumn")}</label>
                <span className={styles.adminProfileValueRow}>
                  <input id={`admin-display-name-${selectedUser.id}`} className={`${styles.control} ${styles.userRetryFocus}`} type="text" maxLength={60} value={displayNameDraft} disabled={busyId !== null} onChange={event => { setDisplayNameDraft(event.target.value); setProfileSaveFeedback(null); }} />
                  <button type="submit" disabled={busyId !== null} aria-busy={busyId === selectedUser.id}>{busyId === selectedUser.id ? t("loading") : t("save")}</button>
                </span>
              </div>
              <div className={styles.adminProfileField}><span>{t("email")}</span><span className={styles.adminProfileValue}>{selectedUser.email}</span></div>
              <label className={styles.adminProfileField}>{t("adminUserRoleColumn")}
                <select className={`${styles.control} ${styles.userRetryFocus} ${styles.adminProfileValue}`} data-admin-user-id={selectedUser.id} data-admin-user-action="role" aria-label={`${t("adminUserRoleColumn")}: ${getUserName(selectedUser, t("someone"))}`} value={selectedUser.role} disabled={busyId !== null} onChange={event => void mutateUser(selectedUser, "role", event.currentTarget, event.target.value as "USER" | "ADMIN")}>
                  <option value="USER">{localizeUserRole("USER", t)}</option><option value="ADMIN">{localizeUserRole("ADMIN", t)}</option>
                </select>
              </label>
              <div className={styles.adminProfileField}><span>{t("userStatus")}</span><span className={styles.adminProfileValue}>{selectedUser.isActive ? t("activeUser") : t("blockedUser")}</span></div>
              <section className={styles.adminProfileActions} aria-labelledby="admin-user-notice-actions">
                <h4 id="admin-user-notice-actions">{t("adminUserNotices")}</h4>
                <div>
                  <button className={styles.userRetryFocus} data-admin-user-id={selectedUser.id} data-admin-user-action="notice-complaint" type="button" disabled={busyId !== null || !selectedUser.isActive} onClick={event => openUserNotice("COMPLAINT", event.currentTarget)}>{t("adminNotifyComplaint")}</button>
                  <button className={styles.userRetryFocus} data-admin-user-id={selectedUser.id} data-admin-user-action="notice-blocking" type="button" disabled={busyId !== null || !selectedUser.isActive} onClick={event => openUserNotice("BLOCKING", event.currentTarget)}>{t("adminNotifyBlocking")}</button>
                </div>
              </section>
              <div className={`${styles.adminProfileActions} ${styles.adminProfileDangerActions}`}>
                <button className={styles.userRetryFocus} data-admin-user-id={selectedUser.id} data-admin-user-action="delete" type="button" disabled={busyId !== null} aria-busy={busyId === selectedUser.id} onClick={event => void deleteUser(selectedUser, event.currentTarget)}>{busyId === selectedUser.id ? t("loading") : t("adminDeleteUser")}</button>
                <button className={styles.userRetryFocus} data-admin-user-id={selectedUser.id} data-admin-user-action="active" type="button" disabled={busyId !== null} aria-busy={busyId === selectedUser.id} onClick={event => void mutateUser(selectedUser, "active", event.currentTarget)}>{selectedUser.isActive ? t("blockUser") : t("activateUser")}</button>
              </div>
            </div>
            <div className={styles.adminProfileColumn}>
              <div className={styles.adminProfileField}>
                <span>{t("adminUserAvatar")}</span>
                <div className={styles.adminProfileAvatarRow}>
                  <ResilientImage className={styles.detailAvatar} src={selectedUser.avatarUrl} alt="" width={68} height={68} fallback={<span className={styles.detailAvatarFallback} aria-hidden="true">{getUserInitial(selectedUser)}</span>} />
                  <details className={styles.adminProfileAvatarEdit}><summary>{t("adminChangeAvatar")}</summary><label className={styles.adminProfileSrOnly} htmlFor={`admin-avatar-url-${selectedUser.id}`}>{t("avatarUrl")}</label><input id={`admin-avatar-url-${selectedUser.id}`} className={`${styles.control} ${styles.userRetryFocus}`} type="url" pattern="https?://.+" maxLength={255} value={avatarUrlDraft} disabled={busyId !== null} onChange={event => { setAvatarUrlDraft(event.target.value); setProfileSaveFeedback(null); }} /><button type="submit" disabled={busyId !== null}>{t("save")}</button></details>
                </div>
              </div>
              <div className={styles.adminProfileField}><span>{t("userCreatedAt")}</span><time className={styles.adminProfileValue} dateTime={selectedUser.createdAt || undefined}>{selectedUser.createdAt ? formatDateTime(selectedUser.createdAt, lang) : "—"}</time></div>
              <div className={styles.adminProfileField}><span>{t("userId")}</span><code className={styles.adminProfileValue}>{selectedUser.id}</code></div>
              <div className={styles.adminProfileField}><span>{t("adminLastActivityRecorded")}</span><span className={styles.adminProfileValue}>{detailOverviewLoading ? t("loading") : detailOverview?.lastActivityAt ? formatDateTime(detailOverview.lastActivityAt, lang) : t("adminNoRecordedActivity")}</span></div>
              <section className={styles.adminProfileActions} aria-labelledby="admin-user-message-actions">
                <h4 id="admin-user-message-actions">{t("adminWriteToUser")}</h4>
                <Link to={`${path("/messages")}?user=${selectedUser.id}`}>{t("openConversation")}</Link>
              </section>
              <div className={styles.adminProfileSecondaryActions}>
                <button className={styles.userRetryFocus} data-admin-user-id={selectedUser.id} data-admin-user-action="hq" type="button" disabled={busyId !== null} aria-busy={busyId === selectedUser.id} onClick={event => void mutateUser(selectedUser, "hq", event.currentTarget)}>{busyId === selectedUser.id ? t("loading") : selectedUser.isHq ? t("revokeHq") : t("grantHq")}</button>
                <Link to={path(`/users/${selectedUser.id}`)}>{t("viewPublicProfile")}</Link>
              </div>
            </div>
          </div>
          {profileSaveFeedback && <p className={profileSaveFeedback === "error" ? styles.error : styles.feedback} role={profileSaveFeedback === "error" || profileSaveFeedback === "invalidName" ? "alert" : "status"}>{t(profileSaveFeedback === "saved" ? "adminUserProfileSaved" : profileSaveFeedback === "invalidName" ? "adminUserProfileInvalidName" : "adminUserProfileSaveError")}</p>}
        </form>
        {noticeReason && <AdminAnnouncementComposer
          key={`${selectedUser.id}:${noticeReason}`}
          initialKind="UPDATES"
          onClose={closeUserNotice}
          pendingRequest={pendingNoticeRequest}
          recipient={{ id: selectedUser.id, name: getUserName(selectedUser, t("someone")), reason: noticeReason }}
        />}
      </>}
    </section>
      {detailOverviewLoading && <AdminLoading label={t("loading")} layout="detail" />}
      {detailOverviewError && <div ref={overviewError} className={styles.userRetryFocus} tabIndex={-1}><RetryNotice className={styles.error} message={t("loadAdminUserOverviewError")} retryLabel={t("retry")} disabled={detailOverviewLoading} busy={detailOverviewLoading} onRetry={() => retry("overview")} /></div>}
      {detailOverview && <div className={styles.detailOverviewGrid}>
        <section className={styles.detailSubsection} aria-labelledby="admin-user-history">
          <h4 id="admin-user-history" ref={overviewHeading} className={styles.userRetryFocus} tabIndex={-1}>{t("adminActionHistory")}</h4>
          {detailOverview.adminHistory.length === 0 ? <p className={styles.feedback}>{t("noAdminHistory")}</p> : <ul className={styles.detailList}>
            {detailOverview.adminHistory.map(item => <li key={item.id}>
              <div className={styles.detailListHeading}><span>{localizeAuditAction(item.action, lang)}</span><time dateTime={item.createdAt}>{formatDateTime(item.createdAt, lang)}</time></div>
              <p className={styles.detailListText}>{localizeAuditTarget(item.targetType, lang)} #{item.targetId ?? "—"}</p>
            </li>)}
          </ul>}
        </section>
        <section className={styles.detailSubsection} aria-labelledby="admin-user-stats">
          <h4 id="admin-user-stats">{t("adminUserStats")}</h4>
          <div className={styles.detailStats}>
            <div className={styles.detailStat}><strong>{detailOverview.stats.watched}</strong><span>{t("adminWatchedMovies")}</span></div>
            <div className={styles.detailStat}><strong>{detailOverview.stats.reviews}</strong><span>{t("adminUserReviewsCount")}</span></div>
            <div className={`${styles.detailStat} ${styles.detailStatEngagement}`}><div className={styles.detailStatPair}>
              <div><strong>{detailOverview.stats.likesReceived}</strong><span>{t("adminUserLikesReceived")}</span></div>
              <div><strong>{detailOverview.stats.comments}</strong><span>{t("adminUserCommentsCount")}</span></div>
            </div></div>
            <div className={styles.detailStat}><strong>{detailOverview.stats.customLists}</strong><span>{t("adminUserListsCount")}</span></div>
          </div>
        </section>
      </div>}
    </>}
    {profileUserId === undefined && loading && <AdminLoading label={t("loading")} layout="users" />}
    {profileUserId === undefined && error && <RetryNotice className={styles.error} message={t("adminLoadError")} retryLabel={t("retry")} disabled={loading} busy={loading} onRetry={() => retry("catalog")} />}
    {profileUserId === undefined && data && data.content.length === 0 && <p>{t("noAdminUsers")}</p>}
    {profileUserId === undefined && data && <>
      <div data-admin-user-list-rail={!activityMode ? "true" : undefined} data-admin-user-row-count={!activityMode ? data.content.length : undefined} className={`${tableStyles.tableRail} ${activityMode ? tableStyles.activityTableRail : ""}`}>
      {!activityMode && <div className={tableStyles.tableActions}>
        <button className={tableStyles.addUser} type="button" disabled aria-label={`${t("adminAddUser")} — ${t("adminAddUserUnavailable")}`} title={t("adminAddUserUnavailable")}>{t("adminAddUser")}</button>
      </div>}
      <table className={`${tableStyles.table} ${activityMode ? tableStyles.activityTable : ""}`}>
        <caption className={tableStyles.caption}>{t("adminUsers")}</caption>
        <thead><tr>
          <th scope="col">{t("adminUserNameColumn")}</th>
          <th scope="col">{t("email")}</th>
          <th scope="col">{activityMode ? t("adminUserFollowers") : t("adminUserRoleColumn")}</th>
          <th scope="col">{t("userStatus")}</th>
          <th scope="col"><span className="srOnly">{t("adminUserActionsColumn")}</span></th>
        </tr></thead>
        <tbody>{data.content.map(target => <tr key={target.id}>
        <td>
          <span className={tableStyles.cellLabel} aria-hidden="true">{t("adminUserNameColumn")}</span>
          <strong className={styles.userName}>{getUserName(target, t("someone"))}</strong>
        </td>
        <td>
          <span className={tableStyles.cellLabel} aria-hidden="true">{t("email")}</span>
          <span>{target.email}</span>
        </td>
        <td>
          <span className={tableStyles.cellLabel} aria-hidden="true">{activityMode ? t("adminUserFollowers") : t("adminUserRoleColumn")}</span>
          {activityMode ? <span>{formatFollowerCount(target.followerCount)}</span> : <select className={`${styles.control} ${styles.userRetryFocus}`} data-admin-user-id={target.id} data-admin-user-action="role" aria-label={`${t("userRole")}: ${getUserName(target, t("someone"))}`} value={target.role} disabled={busyId !== null} onChange={event => void mutateUser(target, "role", event.currentTarget, event.target.value as "USER" | "ADMIN")}>
            <option value="USER">{t("adminUserRoleOption")}</option>
            <option value="ADMIN">{t("adminAdministratorRoleOption")}</option>
          </select>}
        </td>
        <td>
          <span className={tableStyles.cellLabel} aria-hidden="true">{t("userStatus")}</span>
          <span>{target.isActive ? activityMode ? t("adminActivityStatusActive") : t("activeUser") : activityMode ? t("adminActivityStatusBlocked") : t("blockedUser")}</span>
        </td>
        <td>
          <span className={tableStyles.cellLabel} aria-hidden="true">{t("adminUserActionsColumn")}</span>
          <div className={`${styles.rowActions} ${tableStyles.actions}`}>
          <button type="button" data-admin-user-id={target.id} data-admin-user-action="profile" aria-label={`${openProfileLabel}: ${getUserName(target, t("someone"))}`} title={openProfileLabel} onClick={event => selectUser(target, event.currentTarget)}>{activityMode ? <i className="fa-solid fa-pen" aria-hidden="true" /> : openProfileLabel}</button>
          {!activityMode && <button className={styles.userRetryFocus} data-admin-user-id={target.id} data-admin-user-action="hq" type="button" aria-busy={busyId === target.id} disabled={busyId !== null} onClick={event => void mutateUser(target, "hq", event.currentTarget)}>{busyId === target.id ? t("loading") : target.isHq ? t("revokeHq") : t("grantHq")}</button>}
          <button className={styles.userRetryFocus} data-admin-user-id={target.id} data-admin-user-action="active" type="button" aria-label={`${target.isActive ? t("blockUser") : t("activateUser")}: ${getUserName(target, t("someone"))}`} title={target.isActive ? t("blockUser") : t("activateUser")} aria-busy={busyId === target.id} disabled={busyId !== null} onClick={event => void mutateUser(target, "active", event.currentTarget)}>{activityMode ? <i className={`fa-solid ${target.isActive ? "fa-trash" : "fa-rotate-left"}`} aria-hidden="true" /> : busyId === target.id ? t("loading") : target.isActive ? t("blockUser") : t("activateUser")}</button>
        </div>
        </td>
      </tr>)}</tbody>
      </table>
      </div>
      {activityMode && data.totalPages > 1 ? <nav className={`${styles.pagination} ${tableStyles.activityPagination}`} aria-label={t("adminUsersPagination")} aria-busy={loading}>
        {Array.from(new Set([0, 1, 2, ...(data.totalPages > 4 ? ["ellipsis" as const, data.totalPages - 1] : data.totalPages === 4 ? [3] : [])])).map(item => item === "ellipsis"
          ? <span key="ellipsis" aria-hidden="true">…</span>
          : <button key={item} type="button" aria-current={page === item ? "page" : undefined} aria-label={`${t("page")} ${item + 1}`} disabled={loading} onClick={() => changePage(item)}>{item + 1}</button>)}
      </nav> : <Pagination className={styles.pagination} page={page} totalPages={data.totalPages} label={t("adminUsersPagination")} busy={loading} statusSuffix={data.totalElements} onPageChange={changePage} />}
    </>}
  </section>;
}
