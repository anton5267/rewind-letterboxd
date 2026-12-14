import { usesHostedSupabaseAuth } from "../api/supabaseClient";
import { getMyContentUsage, type MyContentUsage, type ProfileReplyPreference } from "../api/profile.api";
import ReplyPreferenceField from "../components/ReplyPreferenceField";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { addMovieToList, createList, deleteList, getListItems, getUserLists, getUserListsPage, removeMovieFromList, reorderListItems, updateList, type UserList, type UserListItem } from "../api/lists.api";
import { getSitePolicyErrorKey } from "../api/site-policy-errors";
import { searchMovies, type MovieCard } from "../api/search.api";
import Pagination from "../components/Pagination";
import ResilientImage from "../components/ResilientImage";
import RetryButton from "../components/RetryButton";
import ConfirmDialog from "../components/ConfirmDialog";
import ListReorderHandle from "../components/ListReorderHandle";
import ListRankingField from "../components/ListRankingField";
import MobileListSettings from "../components/MobileListSettings";
import ListEntrySearch from "../components/ListEntrySearch";
import { getUserRating, setRating as saveUserRating } from "../api/ratings.api";
import { useAuth } from "../context/AuthContext";
import { editorialText, formatMovieCount, formatMovieYear, useLocale } from "../i18n";
import { getLastPageIndex, isPageOutOfRange } from "../utils/pagination";
import { quotaText } from "../utils/quotaText";
import styles from "./UserLists.module.css";

function DraftFilmRating({ rating, ratingSource }: Pick<MovieCard, "rating" | "ratingSource">) {
  const { lang, t } = useLocale();
  const score = rating == null ? null : `${new Intl.NumberFormat(lang, { maximumFractionDigits: 1 }).format(rating)}/10`;
  const fill = Math.max(0, Math.min(10, rating ?? 0)) * 10;

  return <span className={styles.mobileDraftRating} role="img" aria-label={score === null ? t("noRatings") : `${ratingSource ?? t("catalogFilmRating")}: ${score}`}>
    <span className={styles.mobileDraftRatingStars} aria-hidden="true" style={{ "--draft-rating-fill": `${fill}%` } as CSSProperties}>★★★★★</span>
    {score !== null && <span aria-hidden="true">{score}{ratingSource && ` ${ratingSource}`}</span>}
  </span>;
}

function MobileListEntryRating({ movieId, movieTitle }: { movieId: number; movieTitle: string }) {
  const { t } = useLocale();
  const ratingRef = useRef<HTMLDivElement>(null);
  const [rating, setRating] = useState(0);
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const element = ratingRef.current;
    if (!element) return;
    if (typeof IntersectionObserver === "undefined") { setVisible(true); return; }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setVisible(true);
      observer.disconnect();
    }, { rootMargin: "120px 0px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let current = true;
    setLoading(true);
    setLoadError(false);
    getUserRating(movieId)
      .then(({ data }) => { if (current) setRating(data?.rating ?? 0); })
      .catch(() => { if (current) setLoadError(true); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [movieId, attempt, visible]);

  const chooseRating = async (value: number) => {
    if (busy || loading || loadError) return;
    setBusy(true);
    setSaveError(false);
    try {
      await saveUserRating(movieId, value);
      setRating(value);
    } catch {
      setSaveError(true);
    } finally {
      setBusy(false);
    }
  };

  return <div ref={ratingRef} className={styles.entryRating} role="group" aria-label={`${t("rateFilm")} ${movieTitle}`} aria-busy={loading || busy}>
    <div className={styles.entryRatingStars}>
      {[1, 2, 3, 4, 5].map(value => <button
        key={value}
        type="button"
        disabled={loading || loadError || busy}
        aria-label={`${t("rateAs")} ${value}`}
        aria-pressed={rating === value}
        onClick={() => void chooseRating(value)}
      >★</button>)}
    </div>
    {loadError && <span className={styles.entryRatingError} role="alert">{t("loadRatingsError")} <button type="button" onClick={() => setAttempt(value => value + 1)}>{t("retry")}</button></span>}
    {saveError && <span className={styles.entryRatingError} role="alert">{t("saveRatingError")}</span>}
  </div>;
}

export default function UserLists() {
  const { isAuth, ready, user } = useAuth();
  const { path, t, lang } = useLocale();
  const navigate = useNavigate();
  const location = useLocation();
  const listParams = new URLSearchParams(location.search);
  const requestedListValue = listParams.get("list");
  const requestedListId = requestedListValue !== null && /^\d+$/.test(requestedListValue) && Number.isSafeInteger(Number(requestedListValue)) && Number(requestedListValue) > 0 ? Number(requestedListValue) : null;
  const detailMode = requestedListId !== null && listParams.get("mode") !== "edit";
  const [linkedList, setLinkedList] = useState<UserList | null>(null);
  const [linkedLoading, setLinkedLoading] = useState(false);
  const [linkedError, setLinkedError] = useState(false);
  const [linkedRetry, setLinkedRetry] = useState(0);
  const [lists, setLists] = useState<UserList[]>([]);
  const [listPage, setListPage] = useState(0);
  const [listTotalPages, setListTotalPages] = useState(0);
  const [listTotalElements, setListTotalElements] = useState(0);
  const [listsLoading, setListsLoading] = useState(false);
  const [listsLoadError, setListsLoadError] = useState(false);
  const [listsReload, setListsReload] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [selectedListSnapshot, setSelectedListSnapshot] = useState<UserList | null>(null);
  const selectedRef = useRef<number | null>(null);
  const requestedListRef = useRef(requestedListId);
  requestedListRef.current = requestedListId;
  const isSelectedList = (listId: number) => selectedRef.current === listId && requestedListRef.current === listId;
  const editorNameRef = useRef<HTMLInputElement>(null);
  const editAddFilmsRef = useRef<HTMLAnchorElement>(null);
  const selectedHeadingRef = useRef<HTMLHeadingElement>(null);
  const mobileEntriesRef = useRef<HTMLButtonElement>(null);
  const [phoneLayout, setPhoneLayout] = useState(() => window.matchMedia("(max-width: 767px)").matches);
  const mobileEntriesOpen = phoneLayout && !detailMode && selected !== null && location.hash === "#add-films";
  const previousEntries = useRef<{ ownerId: number | null; listId: number | null } | null>(null);
  const viewportEditorFocus = useRef<{ field: string; ownerId: number | null; listId: number | null; start: number | null; end: number | null } | null>(null);
  const focusEditor = useRef(false);
  const [items, setItems] = useState<UserListItem[]>([]);
  const pendingReorderFocus = useRef<{ itemId: number; origin: HTMLElement | null } | null>(null);
  const [itemsLoading, setItemsLoading] = useState(false);
  const [itemsLoadError, setItemsLoadError] = useState(false);
  const [itemsReload, setItemsReload] = useState(0);
  const [itemsBusy, setItemsBusy] = useState(false);
  useLayoutEffect(() => {
    const pending = pendingReorderFocus.current;
    if (!pending || itemsBusy) return;
    const active = document.activeElement;
    if (active !== document.body && active !== pending.origin) {
      pendingReorderFocus.current = null;
      return;
    }
    const controls = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-list-reorder-item]"));
    const control = controls.find(button => button.dataset.listReorderItem === String(pending.itemId) && button.getClientRects().length > 0 && !button.disabled);
    if (!control) return;
    pendingReorderFocus.current = null;
    control.focus();
  }, [items, itemsBusy]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [isRanked, setIsRanked] = useState(false);
  const [editReplyPreference, setEditReplyPreference] = useState<ProfileReplyPreference | null>(null);
  const [tags, setTags] = useState("");
  const [tagsEditing, setTagsEditing] = useState(true);
  const tagsCollapseTimer = useRef<number | null>(null);
  const tagsInputRef = useRef<HTMLInputElement>(null);
  const tagsToggleRef = useRef<HTMLButtonElement>(null);
  const listsHeadingRef = useRef<HTMLHeadingElement>(null);
  const retryFocus = useRef<{ kind: "linked" | "films" | "items" | "lists"; route: string; lang: string; userId: number | null; query: string; selected: number | null; origin: HTMLElement | null } | null>(null);

  useEffect(() => () => {
    if (tagsCollapseTimer.current !== null) window.clearTimeout(tagsCollapseTimer.current);
  }, []);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editPublic, setEditPublic] = useState(false);
  const [editRanked, setEditRanked] = useState(true);
  const [editTags, setEditTags] = useState("");
  const [error, setError] = useState("");
  const actionErrorRef = useRef<HTMLParagraphElement>(null);
  const pendingErrorFocus = useRef<{ kind: "list" | "item"; ownerId: number | null; listId: number | null; requestId: number; origin: Element | null } | null>(null);
  const [status, setStatus] = useState("");
  const [createBusy, setCreateBusy] = useState(false);
  const [contentUsage, setContentUsage] = useState<MyContentUsage | null>(null);
  const [usageAttempt, setUsageAttempt] = useState(0);
  const [draftFilms, setDraftFilms] = useState<MovieCard[]>([]);
  const draftFocus = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    const handle = draftFocus.current;
    draftFocus.current = null;
    if (handle?.isConnected && (document.activeElement === document.body || document.activeElement === handle)) {
      handle.focus({ preventScroll: true });
      handle.scrollIntoView({ block: "nearest" });
    }
  }, [draftFilms]);
  const [filmSearchOpen, setFilmSearchOpen] = useState(false);
  const [filmQuery, setFilmQuery] = useState("");
  const [filmResults, setFilmResults] = useState<MovieCard[]>([]);
  const [filmSearchLoading, setFilmSearchLoading] = useState(false);
  const [filmSearchError, setFilmSearchError] = useState(false);
  const [filmSearchRetry, setFilmSearchRetry] = useState(0);
  const [draftPreviewOpen, setDraftPreviewOpen] = useState(false);
  const draftPreviewRef = useRef<HTMLElement>(null);
  const draftPreviewButtonRef = useRef<HTMLButtonElement>(null);
  const filmQueryRef = useRef<HTMLInputElement>(null);
  const mobileFilmQueryRef = useRef<HTMLInputElement>(null);
  const draftAddFilmsRef = useRef<HTMLButtonElement>(null);
  const [saveBusy, setSaveBusy] = useState(false);
  const [settingsSaveError, setSettingsSaveError] = useState<{ message: string; origin: Element | null } | null>(null);
  const settingsSaveErrorRef = useRef<HTMLParagraphElement>(null);
  const [deleting, setDeleting] = useState(false);
  const [pendingListDelete, setPendingListDelete] = useState<{ id: number; ownerId: number; url: string; trigger: HTMLButtonElement } | null>(null);
  const activeUserId = useRef<number | null>(null);
  const usageRequest = useRef(0);
  const listMutation = useRef(0);
  const itemMutation = useRef(0);

  activeUserId.current = user?.id ?? null;

  useLayoutEffect(() => {
    setPendingListDelete(null);
    setSettingsSaveError(null);
  }, [location.key, selected, isAuth, user?.id]);

  useLayoutEffect(() => {
    if (!settingsSaveError || saveBusy) return;
    if (document.activeElement === document.body || document.activeElement === settingsSaveError.origin) {
      settingsSaveErrorRef.current?.scrollIntoView({ block: "center", behavior: "instant" });
    }
  }, [settingsSaveError, saveBusy]);

  useLayoutEffect(() => {
    const preview = draftPreviewRef.current;
    if (!draftPreviewOpen || !preview) return;
    preview.focus({ preventScroll: true });
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    preview.scrollIntoView({ block: "center", behavior: reduceMotion ? "instant" : "smooth" });
  }, [draftPreviewOpen]);

  useEffect(() => {
    let current = true;
    const requestId = ++usageRequest.current;
    const actorId = user?.id ?? null;
    setContentUsage(null);
    if (!isAuth || actorId === null || requestedListId !== null) return () => { current = false; };
    getMyContentUsage()
      .then(({ data }) => {
        if (current && requestId === usageRequest.current && activeUserId.current === actorId) setContentUsage(data);
      })
      .catch(() => {
        if (current && requestId === usageRequest.current && activeUserId.current === actorId) setContentUsage(null);
      });
    return () => { current = false; usageRequest.current += 1; };
  }, [isAuth, requestedListId, usageAttempt, user?.id]);

  useLayoutEffect(() => {
    const pending = pendingErrorFocus.current;
    if (!pending || !error || createBusy || saveBusy || itemsBusy) return;
    pendingErrorFocus.current = null;
    const latestRequest = pending.kind === "list" ? listMutation.current : itemMutation.current;
    if (pending.ownerId !== activeUserId.current || pending.listId !== selectedRef.current || pending.listId !== requestedListRef.current || pending.requestId !== latestRequest) return;
    const alert = actionErrorRef.current;
    if (alert && (document.activeElement === document.body || document.activeElement === pending.origin)) {
      alert.focus({ preventScroll: true });
      alert.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    }
  }, [error, createBusy, saveBusy, itemsBusy]);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 767px)");
    const update = () => {
      const active = document.activeElement;
      if ((active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) && active.dataset.listField) {
        viewportEditorFocus.current = { field: active.dataset.listField, ownerId: activeUserId.current, listId: selectedRef.current, start: active.selectionStart, end: active.selectionEnd };
      }
      setPhoneLayout(media.matches);
    };
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useLayoutEffect(() => {
    const pending = viewportEditorFocus.current;
    viewportEditorFocus.current = null;
    if (!pending || pending.ownerId !== activeUserId.current || pending.listId !== selectedRef.current || document.activeElement !== document.body) return;
    const target = document.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[data-list-field="${pending.field}"]`);
    if (!target?.getClientRects().length) return;
    target.focus();
    if (pending.start !== null && pending.end !== null) target.setSelectionRange(pending.start, pending.end);
  }, [phoneLayout]);

  useLayoutEffect(() => {
    const ownerId = user?.id ?? null;
    if (mobileEntriesOpen) {
      previousEntries.current = { ownerId, listId: selected };
      selectedHeadingRef.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: "instant" });
      return;
    }

    const previous = previousEntries.current;
    previousEntries.current = null;
    if (previous?.ownerId === ownerId && previous.listId === selected && document.activeElement === document.body) {
      mobileEntriesRef.current?.focus();
    }
  }, [mobileEntriesOpen, selected, user?.id]);

  useEffect(() => {
    listMutation.current += 1;
    itemMutation.current += 1;
    setCreateBusy(false);
    setSaveBusy(false);
    setDeleting(false);
    setItemsBusy(false);
    setSelected(null);
    setSelectedListSnapshot(null);
    setItems([]);
    setDraftFilms([]);
    setDraftPreviewOpen(false);
    setFilmSearchOpen(false);
    setFilmQuery("");
    setName("");
    setDescription("");
    setTags("");
    setIsPublic(false);
    setIsRanked(false);
    setEditReplyPreference(null);
  }, [isAuth, user?.id]);

  useEffect(() => {
    if (!filmSearchOpen || !filmQuery.trim()) {
      setFilmResults([]);
      setFilmSearchLoading(false);
      setFilmSearchError(false);
      return;
    }
    let active = true;
    setFilmSearchLoading(true);
    const pending = retryFocus.current;
    if (pending?.kind !== "films" || pending.query !== filmQuery) setFilmSearchError(false);
    const timer = window.setTimeout(() => {
      searchMovies({ q: filmQuery.trim(), sort: "newest", page: 0, size: 8 })
        .then(({ data }) => {
          if (!active) return;
          if (!Array.isArray(data?.content)) throw new Error("Missing film results");
          setFilmResults(data.content);
          setFilmSearchError(false);
        })
        .catch(() => { if (active) { setFilmResults([]); setFilmSearchError(true); } })
        .finally(() => { if (active) setFilmSearchLoading(false); });
    }, 200);
    return () => { active = false; window.clearTimeout(timer); };
  }, [filmSearchOpen, filmQuery, filmSearchRetry]);

  useEffect(() => {
    if (filmSearchOpen) filmQueryRef.current?.focus();
  }, [filmSearchOpen]);

  useEffect(() => {
    setLinkedList(null);
    setLinkedError(false);
    if (requestedListValue === null) { setLinkedLoading(false); return; }
    if (!isAuth) return;
    if (requestedListId === null) { setLinkedLoading(false); setLinkedError(true); return; }
    let active = true;
    setLinkedLoading(true);
    getUserLists().then(({ data }) => {
      if (!active) return;
      const list = data.find(item => item.id === requestedListId);
      if (!list) { setLinkedError(true); return; }
      setLinkedList(list);
      selectedRef.current = list.id;
      setSelected(list.id);
      setEditName(list.name);
      setEditDescription(list.description ?? "");
      setEditPublic(list.isPublic);
      setEditRanked(list.isRanked !== false);
      setEditReplyPreference(list.replyPreference ?? null);
      setEditTags(list.tags.join(", "));
    }).catch(() => { if (active) setLinkedError(true); })
      .finally(() => { if (active) setLinkedLoading(false); });
    return () => { active = false; };
  }, [isAuth, user?.id, requestedListValue, requestedListId, linkedRetry]);

  useEffect(() => {
    if (!isAuth) return;
    let active = true;
    setListsLoading(true);
    setListsLoadError(false);
    setLists([]);
    if (requestedListId === null) {
      selectedRef.current = null;
      setSelected(null);
    }
    getUserListsPage(listPage)
      .then(({ data }) => {
        if (!active) return;
        if (isPageOutOfRange(listPage, data.totalPages)) {
          setListTotalPages(data.totalPages);
          setListTotalElements(data.totalElements);
          setListPage(getLastPageIndex(data.totalPages));
          return;
        }
        setLists(data.content);
        setListTotalPages(data.totalPages);
        setListTotalElements(data.totalElements);
      })
      .catch(() => { if (active) setListsLoadError(true); })
      .finally(() => { if (active) setListsLoading(false); });
    return () => { active = false; };
  }, [isAuth, listPage, listsReload, user?.id, requestedListId]);
  useEffect(() => {
    setItemsLoading(true);
    setItemsLoadError(false);
    setError("");
    if (selected == null) {
      setItems([]);
      setItemsLoading(false);
      return;
    }
    let active = true;
    setItems([]);
    getListItems(selected)
      .then(({ data }) => { if (active) setItems(data); })
      .catch(() => { if (active) setItemsLoadError(true); })
      .finally(() => { if (active) setItemsLoading(false); });
    return () => { active = false; };
  }, [selected, itemsReload]);

  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  useEffect(() => {
    const pending = retryFocus.current;
    if (!pending) return;
    if (pending.route !== `${location.pathname}${location.search}` || pending.lang !== lang || pending.userId !== (user?.id ?? null)) {
      retryFocus.current = null;
      return;
    }
    const busy = pending.kind === "linked" ? linkedLoading
      : pending.kind === "films" ? filmSearchLoading
        : pending.kind === "items" ? itemsLoading : listsLoading;
    if (busy) return;
    const failed = pending.kind === "linked" ? linkedError
      : pending.kind === "films" ? filmSearchError
        : pending.kind === "items" ? itemsLoadError : listsLoadError;
    if (pending.kind === "linked" && !failed) return;
    if (pending.kind === "films" && pending.query !== filmQuery) {
      retryFocus.current = null;
      return;
    }
    if (pending.kind === "items" && pending.selected !== selected) {
      retryFocus.current = null;
      return;
    }
    const frame = window.requestAnimationFrame(() => {
      if (retryFocus.current !== pending) return;
      retryFocus.current = null;
      if (document.activeElement !== document.body && document.activeElement !== pending.origin) return;
      const scope = pending.kind === "linked"
        ? document.querySelector<HTMLElement>('main[aria-labelledby="list-detail-title"]')
        : pending.kind === "films"
          ? document.getElementById(phoneLayout ? "draft-film-search-mobile" : "draft-film-search")
          : pending.kind === "items"
            ? document.querySelector<HTMLElement>("[data-selected-list]")
            : document.querySelector<HTMLElement>('[aria-labelledby="my-lists-heading"]');
      if (failed) scope?.querySelector<HTMLElement>("[data-retry-button]")?.focus();
      else if (pending.kind === "films") (phoneLayout ? mobileFilmQueryRef : filmQueryRef).current?.focus();
      else if (pending.kind === "items") (selectedHeadingRef.current ?? editorNameRef.current)?.focus();
      else listsHeadingRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [location.pathname, location.search, lang, user?.id, linkedLoading, linkedError, filmSearchLoading, filmSearchError, filmQuery, phoneLayout, itemsLoading, itemsLoadError, selected, listsLoading, listsLoadError]);

  const rememberRetry = (kind: NonNullable<typeof retryFocus.current>["kind"], origin: HTMLElement) => {
    retryFocus.current = {
      kind,
      route: `${location.pathname}${location.search}`,
      lang,
      userId: user?.id ?? null,
      query: filmQuery,
      selected,
      origin,
    };
  };

  useEffect(() => {
    if (!focusEditor.current) return;
    const target = editorNameRef.current ?? selectedHeadingRef.current;
    if (target) {
      focusEditor.current = false;
      target.focus();
      target.scrollIntoView({ block: "center" });
    }
  }, [selected]);

  useEffect(() => {
    if (requestedListId === null || linkedLoading || linkedError) return;
    const pending = retryFocus.current;
    if (pending?.kind === "linked") {
      retryFocus.current = null;
      if (document.activeElement !== document.body && document.activeElement !== pending.origin) return;
    }
    if (mobileEntriesRef.current === document.activeElement) return;
    const target = detailMode ? selectedHeadingRef.current : location.hash === "#add-films" ? editAddFilmsRef.current : editorNameRef.current;
    target?.focus();
  }, [requestedListId, detailMode, linkedLoading, linkedError, selected, location.hash]);

  if (!ready) return <main className={styles.page} aria-labelledby="user-lists-loading-title" aria-busy={true}><h1 id="user-lists-loading-title" className="srOnly">{t("lists")}</h1><div className={styles.stateCard} role="status"><span className={styles.stateMark} aria-hidden="true">…</span><strong>{t("loading")}</strong></div></main>;
  if (!isAuth) return <Navigate to={path("/login")} replace state={{ returnTo: `${location.pathname}${location.search}${location.hash}` }} />;
  if (requestedListValue !== null && (linkedLoading || linkedError || linkedList?.id !== requestedListId)) return <main className={styles.page} aria-labelledby="list-detail-title" aria-busy={linkedLoading}>
    <div className={styles.content}><h1 id="list-detail-title" tabIndex={-1} className={styles.retryFocusHeading}>{t("lists")}</h1>
      {linkedError ? <div className={styles.alert} role="alert">{t("loadListsError")} <RetryButton label={t("retry")} onClick={() => { rememberRetry("linked", document.activeElement as HTMLElement); setLinkedRetry(value => value + 1); }} /></div> : <p role="status">{t("loading")}</p>}
      <Link className={styles.browseFilms} to={path("/lists")}>{t("newList")}</Link>
    </div>
  </main>;

  const create = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim() || draftFilms.length === 0 || createBusy) return;
    const origin = document.activeElement;
    const requestId = ++listMutation.current;
    const requestUserId = activeUserId.current;
    const isCurrentRequest = () => requestUserId !== null && activeUserId.current === requestUserId && listMutation.current === requestId;
    setCreateBusy(true);
    setError("");
    try {
      const { data } = await createList(name.trim(), description.trim(), isPublic, tags.split(",").map(tag => tag.trim()).filter(Boolean), draftFilms.map(film => film.id), isRanked);
      if (!isCurrentRequest()) return;
      const createdListId = data.id;
      setListPage(0);
      setListsReload(value => value + 1);
      setName("");
      setDescription("");
      setIsPublic(false);
      setIsRanked(false);
      setTags("");
      setDraftFilms([]);
      setDraftPreviewOpen(false);
      setFilmSearchOpen(false);
      setFilmQuery("");
      setError("");
      setStatus(t("listCreated"));
      setUsageAttempt(value => value + 1);
      navigate(path(`/lists?list=${createdListId}&mode=view`), { state: { listCreated: createdListId } });
    } catch (cause) {
      if (isCurrentRequest()) {
        pendingErrorFocus.current = { kind: "list", ownerId: requestUserId, listId: null, requestId, origin };
        setError(t(getSitePolicyErrorKey(cause) ?? "createListError"));
      }
    }
    finally { if (isCurrentRequest()) setCreateBusy(false); }
  };

  const remove = async (movieId: number) => {
    if (selected == null || itemsBusy || saveBusy || deleting) return;
    const listId = selected;
    const requestId = ++itemMutation.current;
    const requestUserId = activeUserId.current;
    const isCurrentMutation = () => requestUserId !== null && activeUserId.current === requestUserId && itemMutation.current === requestId;
    const isCurrentRequest = () => isCurrentMutation() && isSelectedList(listId);
    setItemsBusy(true);
    setError("");
    setStatus("");
    try {
      await removeMovieFromList(listId, movieId);
      if (isCurrentRequest()) {
        setItems(current => current.filter(item => item.movie.id !== movieId));
        setStatus(t("filmRemovedFromList"));
      }
    } catch { if (isCurrentRequest()) setError(t("removeItemError")); }
    finally { if (isCurrentMutation()) setItemsBusy(false); }
  };

  const selectedList = lists.find(list => list.id === selected)
    ?? (linkedList?.id === selected ? linkedList : null)
    ?? (selectedListSnapshot?.id === selected ? selectedListSnapshot : null);
  const listControlsBusy = listsLoading || itemsBusy || createBusy || saveBusy || deleting;
  const phoneCustomEditor = phoneLayout && !detailMode && selectedList?.listType === "CUSTOM";
  const DraftPreviewFilmList = isRanked ? "ol" : "ul";
  const openMobileEntries = () => {
    navigate({ pathname: location.pathname, search: location.search, hash: "#add-films" }, {
      state: { ...location.state, listEntriesFromSettings: true },
    });
  };
  const closeMobileEntries = () => {
    if (location.state?.listEntriesFromSettings === true) {
      navigate(-1);
      return;
    }
    navigate({ pathname: location.pathname, search: location.search }, { replace: true, state: location.state });
  };
  const cancelMobileSettings = () => {
    if (!selectedList || listControlsBusy) return;
    setEditName(selectedList.name);
    setEditDescription(selectedList.description ?? "");
    setEditPublic(selectedList.isPublic);
    setEditRanked(selectedList.isRanked !== false);
    setEditReplyPreference(selectedList.replyPreference ?? null);
    setEditTags(selectedList.tags.join(", "));
    setError("");
    setStatus("");
    navigate(path(`/lists?list=${selectedList.id}&mode=view`));
  };
  const addEntry = async (movieId: number) => {
    if (!selectedList || selectedList.listType !== "CUSTOM" || itemsLoading || itemsLoadError || listControlsBusy) return false;
    const listId = selectedList.id;
    const ownerId = activeUserId.current;
    const origin = document.activeElement;
    const requestId = ++itemMutation.current;
    const isCurrentMutation = () => ownerId !== null && activeUserId.current === ownerId && itemMutation.current === requestId;
    const isCurrentRequest = () => isCurrentMutation() && isSelectedList(listId);
    setItemsBusy(true);
    setError("");
    try {
      await addMovieToList(listId, movieId);
      if (!isCurrentRequest()) return false;
      setStatus(t("filmAdded"));
      setItemsReload(value => value + 1);
      return true;
    } catch {
      if (isCurrentRequest()) {
        pendingErrorFocus.current = { kind: "item", ownerId, listId, requestId, origin };
        setError(t("addFilmError"));
      }
      return false;
    } finally { if (isCurrentMutation()) setItemsBusy(false); }
  };
  const focusFilmSearch = () => {
    if (window.matchMedia("(min-width: 1024px)").matches) {
      setFilmSearchOpen(true);
      window.requestAnimationFrame(() => filmQueryRef.current?.focus());
      return;
    }
    setFilmSearchOpen(open => {
      const next = !open;
      if (next && window.matchMedia("(max-width: 767px)").matches) window.requestAnimationFrame(() => mobileFilmQueryRef.current?.focus());
      return next;
    });
  };
  const closeDraftPreview = () => {
    setDraftPreviewOpen(false);
    const button = draftPreviewButtonRef.current;
    const target = button?.getClientRects().length ? button : editorNameRef.current;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "nearest", behavior: "instant" });
  };
  const closeDraftFilmSearch = () => {
    if (retryFocus.current?.kind === "films") retryFocus.current = null;
    setFilmSearchOpen(false);
    window.requestAnimationFrame(() => draftAddFilmsRef.current?.focus());
  };
  const retryDraftFilmSearch = () => {
    rememberRetry("films", document.activeElement as HTMLElement);
    setFilmSearchLoading(true);
    setFilmSearchRetry(value => value + 1);
  };
  const filmSearchFeedback = filmSearchError ? (
    <p className={styles.filmSearchFeedback} role={filmSearchLoading ? "status" : "alert"}>
      {t(filmSearchLoading ? "loading" : "loadFilmsError")}{" "}
      <RetryButton label={t("retry")} onClick={retryDraftFilmSearch} busy={filmSearchLoading} keepFocusWhileBusy />
    </p>
  ) : filmSearchLoading ? <p role="status">{t("loading")}</p> : null;
  const moveDraftFilm = (sourceId: number, targetId: number) => setDraftFilms(current => {
    const sourceIndex = current.findIndex(film => film.id === sourceId);
    const targetIndex = current.findIndex(film => film.id === targetId);
    if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) return current;
    const next = [...current];
    const [film] = next.splice(sourceIndex, 1);
    next.splice(targetIndex, 0, film);
    return next;
  });
  const draftHandle = (film: MovieCard, index: number, mobile: boolean) => {
    const changePosition = (targetId?: number) => {
      if (!targetId || film.id === targetId || createBusy) return;
      if (document.activeElement instanceof HTMLButtonElement && document.activeElement.dataset.listReorderItem === String(film.id)) {
        draftFocus.current = document.activeElement;
      }
      moveDraftFilm(film.id, targetId);
    };
    return <ListReorderHandle className={styles.draftHandle} itemId={film.id}
      label={`${t("reorderItem")} ${editorialText(film.title, t("untitledFilm"))}`}
      instructionsId={mobile ? "mobile-draft-reorder-help" : "draft-reorder-help"}
      disabled={createBusy || draftFilms.length < 2}
      onStep={direction => changePosition(draftFilms[index + direction]?.id)}
      onDrop={changePosition}
      onActivate={() => changePosition(draftFilms[(index + 1) % draftFilms.length]?.id)}>
      <img src="/images/list-create-film-drag.svg" alt="" width="18" height="18" />
    </ListReorderHandle>;
  };
  const clearSelection = () => {
    setStatus("");
    if (requestedListValue !== null) navigate(path("/lists"));
    focusEditor.current = selectedRef.current !== null;
    if (!focusEditor.current) {
      editorNameRef.current?.focus();
      editorNameRef.current?.scrollIntoView({ block: "center" });
    }
    selectedRef.current = null;
    setSelected(null);
    setSelectedListSnapshot(null);
  };
  const select = (list: UserList) => {
    if (listControlsBusy) return;
    setStatus("");
    navigate(path(`/lists?list=${list.id}&mode=edit`));
    focusEditor.current = selectedRef.current !== list.id;
    if (!focusEditor.current) {
      const target = editorNameRef.current ?? selectedHeadingRef.current;
      target?.focus();
      target?.scrollIntoView({ block: "center" });
    }
    selectedRef.current = list.id;
    setSelected(list.id);
    setSelectedListSnapshot(list);
    setEditName(list.name);
    setEditDescription(list.description ?? "");
    setEditPublic(list.isPublic);
    setEditRanked(list.isRanked !== false);
    setEditReplyPreference(list.replyPreference ?? null);
    setEditTags(list.tags.join(", "));
  };

  const saveList = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedList || selectedList.listType !== "CUSTOM" || !editName.trim() || listControlsBusy) return;
    const origin = document.activeElement;
    const url = window.location.href;
    const requestId = ++listMutation.current;
    const requestUserId = activeUserId.current;
    const listId = selectedList.id;
    const isCurrentMutation = () => requestUserId !== null && activeUserId.current === requestUserId && listMutation.current === requestId;
    const isCurrentRequest = () => isCurrentMutation() && isSelectedList(listId);
    setSaveBusy(true);
    setSettingsSaveError(null);
    setError("");
    setStatus("");
    try {
      const trimmedDescription = editDescription.trim();
      const descriptionUpdate = trimmedDescription === (selectedList.description ?? "") ? undefined : trimmedDescription;
      const { data } = await updateList(selectedList.id, editName.trim(), descriptionUpdate, editPublic, editTags.split(",").map(tag => tag.trim()).filter(Boolean), editRanked, usesHostedSupabaseAuth ? editReplyPreference : undefined);
      if (!isCurrentMutation()) return;
      setLists(current => current.map(list => list.id === data.id ? data : list));
      setLinkedList(current => current?.id === data.id ? data : current);
      setSelectedListSnapshot(current => current?.id === data.id ? data : current);
      if (!isCurrentRequest()) return;
      setEditName(data.name);
      setEditDescription(data.description ?? "");
      setEditPublic(data.isPublic);
      setEditRanked(data.isRanked !== false);
      setEditReplyPreference(data.replyPreference ?? null);
      setEditTags(data.tags.join(", "));
      setError("");
      setStatus(t("saved"));
    } catch (cause) {
      if (isCurrentRequest() && window.location.href === url) {
        setSettingsSaveError({ message: t(getSitePolicyErrorKey(cause) ?? "updateListError"), origin });
      }
    }
    finally { if (isCurrentMutation()) setSaveBusy(false); }
  };

  const requestListDelete = (trigger: HTMLButtonElement) => {
    const ownerId = activeUserId.current;
    if (ownerId === null || !selectedList || selectedList.listType !== "CUSTOM" || deleting || saveBusy || itemsBusy) return;
    setPendingListDelete({ id: selectedList.id, ownerId, url: window.location.href, trigger });
  };
  const confirmListDelete = async () => {
    const pending = pendingListDelete;
    setPendingListDelete(null);
    if (!pending || pending.ownerId !== activeUserId.current || pending.url !== window.location.href
      || selectedList?.id !== pending.id || selectedList.listType !== "CUSTOM" || deleting || saveBusy || itemsBusy) return;
    const { id: listId, ownerId, url } = pending;
    const requestId = ++listMutation.current;
    const isCurrentMutation = () => activeUserId.current === ownerId && listMutation.current === requestId;
    const isCurrentRequest = () => isCurrentMutation() && selectedRef.current === listId && window.location.href === url;
    setDeleting(true);
    setError("");
    setStatus("");
    try {
      await deleteList(listId);
      if (!isCurrentMutation()) return;
      const stillEditing = isCurrentRequest();
      const deletingLastOnPage = stillEditing && lists.length === 1 && lists[0].id === listId && listPage > 0;
      if (deletingLastOnPage) setListPage(page => page - 1);
      else setListsReload(value => value + 1);
      if (!stillEditing) return;
      clearSelection();
      setItems([]);
      setStatus(t("listDeleted"));
    } catch {
      if (isCurrentRequest()) setError(t("deleteListError"));
    } finally {
      if (isCurrentMutation()) setDeleting(false);
    }
  };

  const moveToIndex = async (itemId: number, target: number) => {
    if (selected == null || itemsBusy || saveBusy || deleting) return;
    const listId = selected;
    const index = items.findIndex(item => item.id === itemId);
    if (index < 0 || target < 0 || target >= items.length || target === index) return;
    const requestId = ++itemMutation.current;
    const requestUserId = activeUserId.current;
    const isCurrentMutation = () => requestUserId !== null && activeUserId.current === requestUserId && itemMutation.current === requestId;
    const isCurrentRequest = () => isCurrentMutation() && isSelectedList(listId);
    const focusOrigin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setItemsBusy(true);
    const reordered = [...items];
    const [moving] = reordered.splice(index, 1);
    reordered.splice(target, 0, moving);
    try {
      await reorderListItems(listId, reordered.map(item => item.id));
      if (!isCurrentRequest()) return;
      pendingReorderFocus.current = { itemId, origin: focusOrigin };
      setItems(reordered);
      setError("");
    } catch {
      if (isCurrentRequest()) {
        pendingReorderFocus.current = { itemId, origin: focusOrigin };
        setError(t("reorderListError"));
      }
    }
    finally { if (isCurrentMutation()) setItemsBusy(false); }
  };

  const move = (itemId: number, direction: -1 | 1) => {
    const index = items.findIndex(item => item.id === itemId);
    if (index >= 0) void moveToIndex(itemId, index + direction);
  };

  const handleItemDrop = (event: React.DragEvent<HTMLLIElement>, targetItemId: number) => {
    event.preventDefault();
    if (detailMode || selectedList?.listType !== "CUSTOM") return;
    const sourceItemId = Number(event.dataTransfer.getData("text/plain"));
    const targetIndex = items.findIndex(item => item.id === targetItemId);
    if (Number.isSafeInteger(sourceItemId) && targetIndex >= 0) void moveToIndex(sourceItemId, targetIndex);
  };

  const itemsFeedback = <>
    {itemsLoading && <div className={styles.stateCard} role="status"><span className={styles.stateMark} aria-hidden="true">…</span><strong>{t("loading")}</strong></div>}
    {itemsLoadError && <div className={`${styles.stateCard} ${styles.stateError}`} role="alert"><strong>{t("loadItemsError")}</strong><RetryButton label={t("retry")} onClick={() => { rememberRetry("items", document.activeElement as HTMLElement); setItemsReload(value => value + 1); }} /></div>}
  </>;

  const settingsSaveErrorId = settingsSaveError ? "list-settings-save-error" : undefined;
  const settingsSaveFeedback = settingsSaveError && (
    <p ref={settingsSaveErrorRef} id={settingsSaveErrorId} className={`${styles.alert} ${styles.settingsSaveError}`} role="alert">{settingsSaveError.message}</p>
  );
  return <main className={`${styles.page} ${styles.mobileEditorPage} ${!selectedList ? styles.createPage : ""} ${phoneCustomEditor ? styles.phoneCustomPage : ""}`} data-list-editor={!selectedList ? "create" : "edit"} data-film-picker={!selectedList && filmSearchOpen && phoneLayout ? "true" : undefined} data-preview-open={draftPreviewOpen ? "true" : "false"} aria-labelledby="user-lists-title" aria-busy={listsLoading || itemsLoading || itemsBusy || createBusy || saveBusy || deleting}>
    {!phoneCustomEditor && <div className={styles.mobileListHeader}>
      <Link to={path("/profile?view=lists")} aria-label={t("backToProfile")}><img src="/images/list-create-back.svg" alt="" width="18" height="18" /></Link>
      <span>{t(selectedList ? "lists" : "createListTitle")}</span>
      <span aria-hidden="true" />
    </div>}
    {!selectedList && filmSearchOpen && phoneLayout && <section id="draft-film-search-mobile" className={styles.mobileFilmPicker} aria-label={t("addFilm")}>
      <header><button type="button" aria-label={t("backToListDraft")} onClick={closeDraftFilmSearch}><img src="/images/list-create-back.svg" alt="" width="18" height="18" /></button><h1>{t("newList")}</h1></header>
      <label className={styles.mobileFilmSearch} htmlFor="draft-film-query-mobile"><span aria-hidden="true">⌕</span><input ref={mobileFilmQueryRef} id="draft-film-query-mobile" type="search" aria-label={t("searchFilms")} placeholder={t("addFilm")} value={filmQuery} disabled={createBusy} onChange={event => setFilmQuery(event.target.value)} onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); if (event.key === "Escape") { event.preventDefault(); closeDraftFilmSearch(); } }} /></label>
      {filmSearchFeedback}
      {!filmSearchLoading && !filmSearchError && filmQuery.trim() && filmResults.length === 0 && <p>{t("noFilms")}</p>}
      {!filmSearchLoading && filmResults.length > 0 && <ul className={styles.mobileFilmResults}>{filmResults.map(film => <li key={film.id}><button type="button" disabled={draftFilms.some(item => item.id === film.id)} onClick={() => setDraftFilms(current => current.some(item => item.id === film.id) ? current : [...current, film])}>{film.photoUrl && <ResilientImage className={styles.mobileResultPoster} src={film.photoUrl} alt="" fallback={<span className={styles.mobileResultPoster} aria-hidden="true" />} />}{editorialText(film.title, t("untitledFilm"))}<span>{formatMovieYear(film.releaseDate, t("unknownYear"))}</span></button></li>)}</ul>}
      <p className="srOnly" id="mobile-draft-reorder-help">{t("listReorderHelp")}</p>
      <ul className={styles.mobileDraftFilms}>{draftFilms.map((film, index) => <li key={film.id} data-list-item-id={film.id} draggable onDragStart={event => event.dataTransfer.setData("text/plain", String(film.id))} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); moveDraftFilm(Number(event.dataTransfer.getData("text/plain")), film.id); }}>
        {film.photoUrl ? <ResilientImage className={styles.mobileDraftPoster} src={film.photoUrl} alt="" fallback={<span className={styles.mobileDraftPosterFallback} aria-hidden="true" />} /> : <span className={styles.mobileDraftPosterFallback} aria-hidden="true" />}
        <span className={styles.mobileDraftInfo}><strong>{editorialText(film.title, t("untitledFilm"))}</strong><small>{formatMovieYear(film.releaseDate, t("unknownYear"))}</small><DraftFilmRating rating={film.rating} ratingSource={film.ratingSource} /></span>
        <span className={styles.mobileDraftActions}><button type="button" aria-label={`${t("remove")} ${editorialText(film.title, t("untitledFilm"))}`} onClick={() => setDraftFilms(current => current.filter(item => item.id !== film.id))}>−</button>{draftHandle(film, index, true)}</span>
      </li>)}</ul>
      <button className={styles.mobileFilmDone} type="button" onClick={closeDraftFilmSearch}>{t("done")}</button>
    </section>}
    <header className={styles.hero}>
      <p className={styles.eyebrow}>{t("listsEyebrow")}</p>
      <h1 id="user-lists-title">{!detailMode && selectedList?.listType === "CUSTOM" ? t("listSettings") : editorialText(selectedList?.name, t("newList"))}</h1>
      <p className={styles.heroCopy}>{selectedList && !detailMode && selectedList.listType === "CUSTOM" ? t("listEditorIntro") : t("createListIntro")}</p>
      {!selectedList && contentUsage && <p className={styles.quotaUsage} role="status">{quotaText(t("monthlyListsUsage"), { used: contentUsage.listsUsed, limit: contentUsage.monthlyListLimit, remaining: contentUsage.listsRemaining })}</p>}
    </header>
    <div className={styles.content}>
    {error && <p ref={actionErrorRef} className={styles.alert} role="alert" tabIndex={-1}>{error}</p>}
    {(status || (detailMode && location.state?.listCreated === selectedList?.id)) && <p className={styles.status} role="status">{status || t("listCreated")}</p>}
    {!selectedList && <form className={`${styles.form} ${styles.createForm}`} data-draft-count={draftFilms.length} aria-labelledby="user-lists-title" aria-busy={createBusy} onSubmit={create}>
      <label className={styles.nameField} htmlFor="new-list-name"><span className={styles.nameLabelDesktop}>{t("name")}</span><span className={styles.nameLabelMobile}>{t("listName")}</span><input ref={editorNameRef} id="new-list-name" required disabled={createBusy} value={name} maxLength={120} onChange={e => setName(e.target.value)} /></label>
      <label className={styles.descriptionField} htmlFor="new-list-description">{t("description")} <textarea id="new-list-description" rows={5} disabled={createBusy} value={description} maxLength={5000} onChange={e => setDescription(e.target.value)} /></label>
      <div className={styles.createTags}>
        <label className={styles.tagsField} htmlFor="new-list-tags"><span className={styles.tagsLabelRow}><span>{t("tags")}</span><small>{lang === "en" ? "Press Tab to complete, Enter to create" : "Натисніть Tab, щоб завершити, Enter — щоб додати"}</small></span><input ref={tagsInputRef} id="new-list-tags" className={!tagsEditing && tags.trim() ? styles.tagsInputCollapsed : ""} value={tags} maxLength={509} disabled={createBusy} placeholder={t("tagsHint")} onChange={e => setTags(e.target.value)} onFocus={() => { if (tagsCollapseTimer.current !== null) window.clearTimeout(tagsCollapseTimer.current); tagsCollapseTimer.current = null; setTagsEditing(true); }} onBlur={() => { if (tagsCollapseTimer.current !== null) window.clearTimeout(tagsCollapseTimer.current); tagsCollapseTimer.current = window.setTimeout(() => { tagsCollapseTimer.current = null; setTagsEditing(false); }, 250); }} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); if (tagsCollapseTimer.current !== null) window.clearTimeout(tagsCollapseTimer.current); tagsCollapseTimer.current = null; setTagsEditing(false); if (tags.trim()) window.requestAnimationFrame(() => tagsToggleRef.current?.focus()); } }} /></label>
        {tags.trim() && <div className={styles.draftTags}>{tags.split(",").map(tag => tag.trim()).filter(Boolean).map((tag, index) => <span key={`${tag}-${index}`}>{tag}</span>)}<button ref={tagsToggleRef} type="button" disabled={createBusy} aria-label={t("tags")} onClick={() => { if (tagsCollapseTimer.current !== null) window.clearTimeout(tagsCollapseTimer.current); tagsCollapseTimer.current = null; setTagsEditing(true); window.requestAnimationFrame(() => tagsInputRef.current?.focus()); }}><img src="/images/list-create-tag-add.svg" alt="" width="16" height="16" /></button></div>}
      </div>
      <fieldset className={styles.createSettings}>
        <legend><span className={styles.settingsLegendMobile}>{t("settings")}</span><span className={styles.settingsLegendDesktop}>{t("whoCanView")}</span></legend>
        <label className={styles.checkboxLabel}><input type="checkbox" checked={isPublic} disabled={createBusy} onChange={e => setIsPublic(e.target.checked)} /><span className={styles.settingIcon}><img src="/images/list-create-public.svg" alt="" width="18" height="18" /></span><span className={styles.settingAudienceMobile}>{t("publicList")}</span><span className={styles.settingAudienceDesktop}>{isPublic ? (lang === "en" ? "Everyone (public list)" : "Усі (публічний список)") : (lang === "en" ? "You (private list)" : "Лише ви (приватний список)")}</span></label>
        <div className={styles.rankedSetting}><ListRankingField checked={isRanked} disabled={createBusy} icon="/images/list-create-ranked.svg" label={lang === "en" ? "Ranked" : "Ранжований"} onChange={setIsRanked} /></div>
      </fieldset>
      <section className={styles.draftFilms} aria-labelledby="draft-films-title">
        <div className={styles.draftFilmsHeading}><h2 id="draft-films-title">{t("films")}</h2><span>{formatMovieCount(draftFilms.length, lang)}</span></div>
        <button ref={draftAddFilmsRef} className={styles.draftAddFilms} type="button" disabled={createBusy} aria-expanded={filmSearchOpen} aria-controls={phoneLayout ? filmSearchOpen ? "draft-film-search-mobile" : undefined : "draft-film-search"} onClick={focusFilmSearch}><img src="/images/list-create-film-add.svg" alt="" width="18" height="18" />{t("addFilm")}</button>
        <div id="draft-film-search" className={styles.draftFilmSearch} hidden={!filmSearchOpen}>
          <label htmlFor="draft-film-query">{t("searchFilms")}</label>
            <input ref={filmQueryRef} id="draft-film-query" type="search" placeholder={t("searchFilmPlaceholder")} value={filmQuery} disabled={createBusy} onChange={event => setFilmQuery(event.target.value)} onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); if (event.key === "Escape") { event.preventDefault(); closeDraftFilmSearch(); } }} />
          {filmSearchFeedback}
          {!filmSearchLoading && !filmSearchError && filmQuery.trim() && filmResults.length === 0 && <p>{t("noFilms")}</p>}
            {!filmSearchLoading && !filmSearchError && filmResults.length > 0 && <ul className={styles.draftResults}>{filmResults.map(film => <li key={film.id}><button type="button" disabled={createBusy || draftFilms.some(item => item.id === film.id)} onClick={() => setDraftFilms(current => current.some(item => item.id === film.id) ? current : [...current, film])}>{editorialText(film.title, t("untitledFilm"))} · {formatMovieYear(film.releaseDate, t("unknownYear"))}</button></li>)}</ul>}
        </div>
        <p className="srOnly" id="draft-reorder-help">{t("listReorderHelp")}</p>
        {draftFilms.length === 0 ? <div className={styles.draftEmpty}><strong>{t("listNoFilmsTitle")}</strong><p>{t("listNoFilmsHint")}</p></div> : <ul className={styles.draftSelection}>{draftFilms.map((film, index) => <li key={film.id} data-list-item-id={film.id} draggable onDragStart={event => event.dataTransfer.setData("text/plain", String(film.id))} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); moveDraftFilm(Number(event.dataTransfer.getData("text/plain")), film.id); }}>
          <span className={styles.draftFilmPoster}>{film.photoUrl ? <ResilientImage src={film.photoUrl} alt="" fallback={<span aria-hidden="true" />} /> : <span aria-hidden="true" />}</span>
          <span className={styles.draftFilmDetails}>{isRanked && <span data-list-rank="true">{index + 1}</span>}<strong>{editorialText(film.title, t("untitledFilm"))}</strong><span>{film.rating == null ? "☆☆☆☆☆" : <>★ {film.rating.toFixed(1)}{film.ratingSource && ` ${film.ratingSource}`}</>}</span></span>
          <button type="button" disabled={createBusy} aria-label={`${t("remove")} ${editorialText(film.title, t("untitledFilm"))}`} onClick={() => setDraftFilms(current => current.filter(item => item.id !== film.id))}><img src="/images/list-create-film-remove.svg" alt="" width="18" height="18" /></button>
          {draftHandle(film, index, false)}
        </li>)}</ul>}
        <div className={styles.createActions}>
          <Link className={styles.createCancel} to={path("/profile?view=lists")} aria-disabled={createBusy || undefined} onClick={event => { if (createBusy) event.preventDefault(); }}>{t("cancel")}</Link>
          <button ref={draftPreviewButtonRef} className={styles.createPreview} type="button" aria-controls="list-draft-preview" aria-expanded={draftPreviewOpen} onClick={() => draftPreviewOpen ? closeDraftPreview() : setDraftPreviewOpen(true)}>{t("viewList")}</button>
          <button type="submit" aria-busy={createBusy} disabled={createBusy || !name.trim() || draftFilms.length === 0}>{createBusy ? t("saving") : t("save")}</button>
        </div>
      </section>
    </form>}
    {!selectedList && <aside ref={draftPreviewRef} id="list-draft-preview" className={styles.emptyPreview} aria-label={t("previewLabel")} tabIndex={-1} onKeyDown={event => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeDraftPreview();
      }
    }}>
      <p className={styles.eyebrow}>{t("previewLabel")}</p>
      <button className={styles.previewClose} type="button" onClick={closeDraftPreview}>{t("done")}</button>
      <strong>{name.trim() || t("newList")}</strong>
      {description.trim() && <p>{description.trim()}</p>}
      {tags.trim() && <div className={styles.previewTags}>{tags.split(",").map(tag => tag.trim()).filter(Boolean).map(tag => <span key={tag}>#{tag}</span>)}</div>}
      {draftPreviewOpen && (draftFilms.length === 0 ? <p>{t("emptyList")}</p> : <DraftPreviewFilmList className={styles.previewFilms}>
        {draftFilms.map(film => <li key={film.id}>{editorialText(film.title, t("untitledFilm"))}</li>)}
      </DraftPreviewFilmList>)}
    </aside>}
      {selectedList && <section data-selected-list={selectedList.id} className={`${styles.section} ${styles.selectedSection} ${selectedList.listType === "CUSTOM" ? styles.customEditor : ""} ${phoneCustomEditor ? styles.phoneCustomSection : ""}`} aria-labelledby={phoneCustomEditor ? undefined : "selected-list-heading"} aria-label={phoneCustomEditor ? selectedList.name : undefined} aria-busy={itemsLoading || itemsBusy || saveBusy || deleting}>
      {!phoneCustomEditor && !detailMode && selectedList.listType === "CUSTOM" && <div className={styles.desktopEditorHeader} data-figma-list-editor-header>
        <Link className={styles.desktopEditorBack} to={path("/profile?view=lists")} aria-label={t("backToProfile")}><img src="/images/list-entry-back.png" width="30" height="30" alt="" /></Link>
        <h2>{t("profileSettings")}</h2>
        {usesHostedSupabaseAuth && <details className={styles.desktopReplySettings}><summary>{t("moreProfileSettings")}</summary><ReplyPreferenceField className={styles.replyPreferenceField} value={editReplyPreference} disabled={listControlsBusy} onChange={setEditReplyPreference} onReset={() => setEditReplyPreference(null)} hint={t("listRepliesHint")} /></details>}
      </div>}
      {phoneCustomEditor && itemsFeedback}
      {phoneCustomEditor && !mobileEntriesOpen && <MobileListSettings
        key={`${user?.id}:${selectedList.id}:${lang}`}
        name={editName} description={editDescription} tags={editTags} isPublic={editPublic} isRanked={editRanked}
        replyPreference={editReplyPreference} onReplyPreference={setEditReplyPreference}
        items={items} itemsReady={!itemsLoading && !itemsLoadError} busy={listControlsBusy} saving={saveBusy}
        nameRef={editorNameRef} entriesRef={mobileEntriesRef}
        initialTagsFocus={viewportEditorFocus.current?.field === "tags"}
        publicHref={selectedList.isPublic ? path(`/lists/public/${selectedList.id}`) : undefined}
        onName={setEditName} onDescription={setEditDescription} onTags={setEditTags} onPublic={setEditPublic} onRanked={setEditRanked}
        onEntries={openMobileEntries} onCancel={cancelMobileSettings} onSave={saveList} onDelete={requestListDelete}
        saveFeedback={settingsSaveFeedback} saveErrorId={settingsSaveErrorId}
      />}
      {phoneCustomEditor && mobileEntriesOpen && <>
        <header className={styles.entriesToolbar}>
          <button type="button" disabled={listControlsBusy} aria-label={t("listSettings")} onClick={closeMobileEntries}><img src="/images/list-entry-back.png" width={22} height={22} alt="" /></button>
          <h2 ref={selectedHeadingRef} id="selected-list-heading" tabIndex={-1}>{t("editList")}</h2>
        </header>
        <ListEntrySearch key={`${user?.id}:${selectedList.id}:${lang}`} existingIds={items.map(item => item.movie.id)} busy={listControlsBusy || itemsLoading || itemsLoadError} onAdd={addEntry} />
      </>}
      {!phoneCustomEditor && <div className={styles.sectionHeader}>
        <div>
          <p className={styles.eyebrow}>{selectedList.isPublic ? t("publicList") : t("privateList")}</p>
          <h2 ref={selectedHeadingRef} id="selected-list-heading" tabIndex={-1} className={styles.retryFocusHeading}>{editorialText(selectedList.name, t("lists"))}</h2>
          {selectedList.publicationPending && <p role="status">{t("publicationPendingStatus")}</p>}
        </div>
        <button type="button" className={styles.secondaryButton} disabled={listControlsBusy} onClick={clearSelection}>{t("newList")}</button>
      </div>}
      {detailMode && <div className={styles.ownerDetail}>
        {selectedList.description && <p>{selectedList.description}</p>}
        <p>{selectedList.isPublic ? t("publicList") : t("privateList")}</p>
        {selectedList.tags.length > 0 && <div className={styles.draftTags}>{selectedList.tags.map(tag => <span key={tag}>{tag}</span>)}</div>}
        <div className={styles.editActions}>
          <Link className={styles.viewListButton} to={path(`/lists?list=${selectedList.id}&mode=edit`)}>{t("listSettings")}</Link>
          <Link className={styles.viewListButton} to={path(`/lists?list=${selectedList.id}&mode=edit#add-films`)}>{t("addFilm")}</Link>
          {selectedList.isPublic && <Link className={styles.viewListButton} to={path(`/lists/public/${selectedList.id}`)}>{t("viewList")}</Link>}
        </div>
      </div>}
      {!phoneCustomEditor && !detailMode && selectedList.listType === "CUSTOM" && <form className={`${styles.form} ${styles.editForm}`} aria-labelledby="selected-list-heading" aria-busy={itemsBusy || saveBusy || deleting} onSubmit={saveList}>
        <label className={styles.nameField} htmlFor="edit-list-name">{t("listName")} <input ref={editorNameRef} id="edit-list-name" data-list-field="name" required maxLength={120} disabled={itemsBusy || saveBusy || deleting} value={editName} onChange={event => setEditName(event.target.value)} aria-invalid={!editName.trim()} aria-describedby={!editName.trim() ? "edit-list-name-error" : undefined} />{!editName.trim() && <span className={styles.nameError} id="edit-list-name-error" role="alert">{t("listNameRequired")}</span>}</label>
        <label className={styles.descriptionField} htmlFor="edit-list-description">{t("description")} <textarea id="edit-list-description" data-list-field="description" rows={5} maxLength={5000} disabled={itemsBusy || saveBusy || deleting} value={editDescription} onChange={event => setEditDescription(event.target.value)} /></label>
        <label className={styles.tagsField} htmlFor="edit-list-tags">{t("tags")} <input id="edit-list-tags" data-list-field="tags" value={editTags} maxLength={509} disabled={itemsBusy || saveBusy || deleting} placeholder={t("tagsHint")} onChange={event => setEditTags(event.target.value)} /><span className={styles.editTagChips} aria-hidden="true">{editTags.split(",").map(tag => tag.trim()).filter(Boolean).map(tag => <span key={tag}>{tag}</span>)}</span></label>
        <div className={styles.visibilityField}>
          <label className={styles.visibilityDesktop} htmlFor="edit-list-visibility">{t("whoCanView")}<select id="edit-list-visibility" data-list-field="visibility" value={editPublic ? "public" : "private"} disabled={listControlsBusy} onChange={event => setEditPublic(event.target.value === "public")}><option value="private">{t("privateList")}</option><option value="public">{t("publicList")}</option></select></label>
          <label className={`${styles.checkboxLabel} ${styles.visibilityMobile}`}><input type="checkbox" data-list-field="visibility" checked={editPublic} disabled={itemsBusy || saveBusy || deleting} onChange={event => setEditPublic(event.target.checked)} /> <span>{t("publicList")}</span></label>
        </div>
        <div className={styles.rankingField}><ListRankingField checked={editRanked} disabled={listControlsBusy} onChange={setEditRanked} /></div>
        <div className={styles.editActions}>
          <Link ref={editAddFilmsRef} className={styles.browseFilms} to={path("/films")} aria-disabled={listControlsBusy || undefined} onClick={event => { if (listControlsBusy) event.preventDefault(); }}>
            <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
            <span className={styles.browseDesktop}>{t("addFilm")}</span>
            <span className={styles.browseMobile}>{t("addFilm")}</span>
          </Link>
          <ListEntrySearch key={`${user?.id}:${selectedList.id}:${lang}`} existingIds={items.map(item => item.movie.id)} busy={listControlsBusy || itemsLoading || itemsLoadError} onAdd={addEntry} embedded />
          <button type="button" className={styles.secondaryButton} disabled={itemsBusy || saveBusy || deleting} onClick={() => { clearSelection(); setError(""); }}>{t("cancelListChanges")}</button>
          <button type="button" className={styles.dangerButton} aria-busy={deleting} disabled={itemsBusy || deleting || saveBusy} onClick={event => requestListDelete(event.currentTarget)}>{deleting ? t("deletingList") : t("deleteList")}</button>
          {selectedList.isPublic && <Link className={styles.viewListButton} to={path(`/lists/public/${selectedList.id}`)} aria-disabled={listControlsBusy || undefined} onClick={event => { if (listControlsBusy) event.preventDefault(); }}>{t("viewList")}</Link>}
          <button type="submit" aria-busy={saveBusy} aria-disabled={saveBusy} aria-describedby={settingsSaveErrorId} disabled={!editName.trim() || (listControlsBusy && !saveBusy)}>{saveBusy ? t("saving") : t("save")}</button>
          {settingsSaveFeedback}
        </div>
      </form>}
      {!phoneCustomEditor && itemsFeedback}
      {!detailMode && !itemsLoading && !itemsLoadError && selectedList.listType === "CUSTOM" && items.length === 1 && <p className={styles.heroCopy}>{t("listKeepOneFilm")}</p>}
      {!itemsLoading && !itemsLoadError && items.length === 0 && <div className={`${styles.emptyPreview} ${styles.selectedEmpty}`}><p className={styles.eyebrow}>{t("emptyListLabel")}</p><strong>{editorialText(selectedList.name, t("lists"))}</strong><p>{t("emptyList")}</p></div>}
      {(!phoneCustomEditor || mobileEntriesOpen) && !itemsLoading && !itemsLoadError && items.length > 0 && <>
        {selectedList.listType === "CUSTOM" && <p id="list-reorder-instructions" className="srOnly">{t("listReorderHelp")}</p>}
        <ul className={styles.items}>{items.map((item, index) => {
        const movieTitle = editorialText(item.movie.title, t("untitledFilm"));
        const ranked = selectedList.listType === "CUSTOM" && (detailMode ? selectedList.isRanked !== false : editRanked);
        return <li className={`${styles.itemRow} ${ranked ? styles.rankedItemRow : ""}`} key={item.id} data-list-item-id={item.id} onDragOver={event => { if (selectedList.listType === "CUSTOM") event.preventDefault(); }} onDrop={event => handleItemDrop(event, item.id)}>
          {ranked && <span className={styles.itemRank} data-list-rank="true">{index + 1}</span>}
          <Link className={styles.itemPosterLink} to={path(`/films/${item.movie.id}`)} aria-label={`${movieTitle} ${t("poster")}`}>
            <ResilientImage className={styles.itemPoster} src={item.movie.photoUrl} alt="" fallback={<span className={styles.itemPosterFallback}>{movieTitle}</span>} />
          </Link>
          <div className={styles.itemInfo}>
            <Link className={styles.itemTitle} to={path(`/films/${item.movie.id}`)}>{movieTitle}</Link>
          <span className={styles.itemMeta}><span className={styles.itemYear}>{formatMovieYear(item.movie.releaseDate, t("unknownYear"))}</span>{!phoneCustomEditor && item.movie.rating !== null && <span className={styles.itemRating}> · ★ {item.movie.rating}</span>}</span>
          {phoneCustomEditor && <MobileListEntryRating movieId={item.movie.id} movieTitle={movieTitle} />}
          </div>
          {!detailMode && <div className={styles.itemActions}>
            <button className={styles.itemRemoveButton} type="button" aria-busy={itemsBusy} disabled={itemsBusy || saveBusy || deleting || (selectedList.listType === "CUSTOM" && items.length === 1)} onClick={() => void remove(item.movie.id)}>
              <img src="/images/list-entry-remove.png" width={25} height={25} alt="" /><span className="srOnly">{t("remove")} {movieTitle}</span>
            </button>
            {selectedList.listType === "CUSTOM" && <>
              <ListReorderHandle
                key={`${user?.id}:${selectedList.id}:${lang}`}
                className={styles.mobileMoveHandle}
                itemId={item.id}
                label={`${t("reorderItem")} ${movieTitle}`}
                disabled={itemsBusy || saveBusy || deleting}
                onStep={direction => void moveToIndex(item.id, index + direction)}
                onDrop={targetItemId => void moveToIndex(item.id, items.findIndex(entry => entry.id === targetItemId))}
              />
              <button className={styles.itemMoveButton} type="button" data-list-reorder-item={item.id} aria-busy={itemsBusy} disabled={itemsBusy || saveBusy || deleting || index === 0} onClick={() => void move(item.id, -1)} aria-label={t("moveUp")}>↑</button>
              <button className={styles.itemMoveButton} type="button" data-list-reorder-item={item.id} aria-busy={itemsBusy} disabled={itemsBusy || saveBusy || deleting || index === items.length - 1} onClick={() => void move(item.id, 1)} aria-label={t("moveDown")}>↓</button>
            </>}
          </div>}
        </li>;
        })}</ul>
      </>}
    </section>}
    <section className={`${styles.section} ${styles.listPicker}`} aria-labelledby="my-lists-heading" aria-busy={listsLoading}>
      <h2 ref={listsHeadingRef} id="my-lists-heading" tabIndex={-1} className={styles.retryFocusHeading}>{t("lists")}</h2>
      {listsLoading && <div className={styles.stateCard} role="status"><span className={styles.stateMark} aria-hidden="true">…</span><strong>{t("loading")}</strong></div>}
      {listsLoadError && <p className={styles.alert} role="alert">{t("loadListsError")} <RetryButton label={t("retry")} onClick={() => { rememberRetry("lists", document.activeElement as HTMLElement); setListsReload(value => value + 1); }} /></p>}
      {!listsLoading && !listsLoadError && lists.length === 0 && <p>{t("noLists")}</p>}
      {!listsLoading && !listsLoadError && <div className={styles.listButtons}>
        {lists.map(list => <button key={list.id} type="button" disabled={listControlsBusy} onClick={() => select(list)} aria-pressed={selected === list.id}>{editorialText(list.name, t("lists"))}</button>)}
      </div>}
      {!listsLoading && !listsLoadError && <Pagination className={styles.pagination} page={listPage} totalPages={listTotalPages} label={t("listsPagination")} busy={listControlsBusy} statusSuffix={listTotalElements} onPageChange={setListPage} />}
    </section>
    </div>
    <ConfirmDialog open={pendingListDelete !== null} title={t("deleteList")} description={t("deleteListConfirm")} cancelLabel={t("cancel")} confirmLabel={t("deleteList")} trigger={pendingListDelete?.trigger ?? null} onCancel={() => setPendingListDelete(null)} onConfirm={() => void confirmListDelete()} />
  </main>;
}
