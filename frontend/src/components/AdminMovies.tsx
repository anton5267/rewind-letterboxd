import AdminLoading from "./AdminLoading";
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { isAxiosError } from "axios";
import {
  createAdminMovie,
  deleteAdminMovie,
  discoverAndImportAdminTmdb,
  getAdminMovies,
  getAdminMovieDetails,
  getAdminMovieTmdbCandidates,
  getAdminTmdbQuality,
  importAdminTmdb,
  syncAdminMovieTmdb,
  syncAdminMoviesTmdb,
  updateAdminMovie,
  type AdminMovie,
  type AdminMovieCatalog,
  type AdminMovieWrite,
  type AdminTmdbMovieCandidate,
  type TmdbDiscoveryRequest,
  type TmdbQualityReport,
  type TmdbSyncBatchItem,
} from "../api/admin.api";
import type { Page } from "../api/types";
import { useAuth } from "../context/AuthContext";
import Pagination from "./Pagination";
import RetryNotice from "./RetryNotice";
import ResilientImage from "./ResilientImage";
import ConfirmDialog from "./ConfirmDialog";
import AdminMovieGenresField from "./AdminMovieGenresField";
import AdminMovieCreditsField, { type AdminMovieCreditsDraft } from "./AdminMovieCreditsField";
import { editorialText, formatMovieDuration, useLocale } from "../i18n";
import styles from "./AdminMovies.module.css";

interface Props {
  onTotalChange: (total: number) => void;
}

const emptyMovie: AdminMovieWrite = { title: "", imdbId: "", originalLanguage: "", releaseDate: "", ageRating: "", rating: null, photoUrl: "", backdropUrl: "", trailerUrl: "", durationMinutes: null, shortPlot: "", published: false, genreIds: [], actorCredits: [], directorIds: [], producerIds: [] };
const emptyMovieCredits: AdminMovieCreditsDraft = { actors: [], directors: [], producers: [] };
const verifiedTmdbCrosswalkUrl = "https://raw.githubusercontent.com/anton5267/rewind-letterboxd/master/docs/project/TMDB_VERIFIED_CROSSWALK.csv";

const parseTmdbId = (value: string): number | null => {
  const normalized = value.trim();
  if (!/^\d+$/.test(normalized)) return null;
  const id = Number(normalized);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};

const parseTmdbIds = (value: string): number[] | null => {
  const ids = value.trim().split(/[\s,]+/).filter(Boolean).map(parseTmdbId);
  if (ids.some(id => id === null)) return null;
  return [...new Set(ids.filter((id): id is number => id !== null))];
};

const parseTmdbSyncPairs = (value: string): Array<{ movieId: number; tmdbId: number }> | null => {
  const lines = value.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (lines[0]?.replace(/^\uFEFF/, "").toLowerCase() === "movie_id,tmdb_id") lines.shift();
  if (lines.length < 1 || lines.length > 50) return null;
  const pairs: Array<{ movieId: number; tmdbId: number }> = [];
  for (const line of lines) {
    const columns = line.split(/[\t,;]/).map(column => column.trim());
    if (columns.length !== 2) return null;
    const movieId = parseTmdbId(columns[0] ?? ""), tmdbId = parseTmdbId(columns[1] ?? "");
    if (movieId === null || tmdbId === null) return null;
    pairs.push({ movieId, tmdbId });
  }
  if (new Set(pairs.map(pair => pair.movieId)).size !== pairs.length
    || new Set(pairs.map(pair => pair.tmdbId)).size !== pairs.length) return null;
  return pairs;
};

const tmdbSearchHref = (movie: AdminMovie) => {
  const title = editorialText(movie.title, "").trim();
  const year = movie.releaseDate?.slice(0, 4);
  const query = year && /^\d{4}$/.test(year) ? `${title} y:${year}` : title;
  return `https://www.themoviedb.org/search/movie?query=${encodeURIComponent(query)}`;
};

export default function AdminMovies({ onTotalChange }: Props) {
  const { lang, t } = useLocale();
  const { user } = useAuth();
  const [data, setData] = useState<Page<AdminMovieCatalog> | null>(null);
  const [page, setPage] = useState(0);
  const [searchDraft, setSearchDraft] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [revision, setRevision] = useState(0);
  const [qualityRevision, setQualityRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [actionError, setActionError] = useState("");
  const [mutationBusy, setMutationBusy] = useState(false);
  const [movieDraft, setMovieDraft] = useState<AdminMovieWrite>(emptyMovie);
  const [moviePeople, setMoviePeople] = useState(emptyMovieCredits);
  const [editingMovieId, setEditingMovieId] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<AdminMovie | null>(null);
  const [editorLoading, setEditorLoading] = useState(false);
  const [editorDetailsFailed, setEditorDetailsFailed] = useState(false);
  const [tmdbIds, setTmdbIds] = useState<Record<number, string>>({});
  const [syncingMovieId, setSyncingMovieId] = useState<number | null>(null);
  const [tmdbCandidateMovieId, setTmdbCandidateMovieId] = useState<number | null>(null);
  const [tmdbCandidates, setTmdbCandidates] = useState<AdminTmdbMovieCandidate[]>([]);
  const [tmdbCandidatesBusy, setTmdbCandidatesBusy] = useState(false);
  const [tmdbCandidatesError, setTmdbCandidatesError] = useState<"unavailable" | "error" | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [tmdbImportIds, setTmdbImportIds] = useState("");
  const [tmdbDiscoveryDraft, setTmdbDiscoveryDraft] = useState({ page: "1", year: "", genreId: "", minRating: "", limit: "20" });
  const [tmdbImportBusy, setTmdbImportBusy] = useState(false);
  const [tmdbImportMessage, setTmdbImportMessage] = useState<string | null>(null);
  const [tmdbImportError, setTmdbImportError] = useState(false);
  const [tmdbSyncPairs, setTmdbSyncPairs] = useState("");
  const [tmdbSyncPairPreview, setTmdbSyncPairPreview] = useState<Array<{ movieId: number; tmdbId: number; movie?: AdminMovie }> | null>(null);
  const [tmdbSyncPairLoadBusy, setTmdbSyncPairLoadBusy] = useState(false);
  const [tmdbSyncBatchBusy, setTmdbSyncBatchBusy] = useState(false);
  const [pendingTmdbSync, setPendingTmdbSync] = useState<{
    pairs: NonNullable<ReturnType<typeof parseTmdbSyncPairs>>;
    trigger: HTMLElement | null;
  } | null>(null);
  const [tmdbSyncBatchMessage, setTmdbSyncBatchMessage] = useState<string | null>(null);
  const [tmdbSyncBatchError, setTmdbSyncBatchError] = useState(false);
  const [tmdbSyncBatchFailures, setTmdbSyncBatchFailures] = useState<TmdbSyncBatchItem[]>([]);
  const [tmdbSyncBatchUnconfirmed, setTmdbSyncBatchUnconfirmed] = useState<Array<{ movieId: number; tmdbId: number }>>([]);
  const [syncError, setSyncError] = useState(false);
  const [tmdbQuality, setTmdbQuality] = useState<TmdbQualityReport | null>(null);
  const [qualityLoading, setQualityLoading] = useState(true);
  const [qualityError, setQualityError] = useState(false);
  const qualityHeading = useRef<HTMLHeadingElement>(null);
  const qualitySection = useRef<HTMLDivElement>(null);
  const qualityFocus = useRef<{ scope: string; origin: HTMLElement | null } | null>(null);
  const qualityFocusScope = JSON.stringify([user?.id, user?.role]);

  useEffect(() => {
    if (qualityFocus.current?.scope !== qualityFocusScope) qualityFocus.current = null;
  }, [qualityFocusScope]);

  useEffect(() => {
    const pending = qualityFocus.current;
    if (!pending || qualityLoading) return;
    const frame = window.requestAnimationFrame(() => {
      if (qualityFocus.current !== pending) return;
      qualityFocus.current = null;
      if (pending.scope !== qualityFocusScope) return;
      const active = document.activeElement;
      if (active !== document.body && active !== pending.origin) return;
      if (qualityError) qualitySection.current?.querySelector<HTMLButtonElement>("[data-retry-button]")?.focus();
      else qualityHeading.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [qualityError, qualityLoading, qualityFocusScope]);
  const movieTitleInput = useRef<HTMLInputElement>(null);
  const moviePosterUrlInput = useRef<HTMLInputElement>(null);
  const catalogTitle = useRef<HTMLHeadingElement>(null);
  const catalogSection = useRef<HTMLElement>(null);
  const catalogFocus = useRef<{ page: number; origin: HTMLElement | null } | null>(null);
  const editingTrigger = useRef<HTMLButtonElement | null>(null);
  const editorRequestId = useRef(0);
  const movieEditor = useRef<HTMLDetailsElement>(null);
  const movieEditorSummary = useRef<HTMLElement | null>(null);
  const movieActionAlert = useRef<HTMLParagraphElement>(null);
  const deleteDialog = useRef<HTMLDialogElement>(null);
  const deleteDialogCancel = useRef<HTMLButtonElement>(null);
  const deleteTrigger = useRef<HTMLElement | null>(null);
  const movieDetailsError = useRef<HTMLDivElement>(null);
  const mounted = useRef(false);
  const scopeGeneration = useRef(0);
  const actionScopeGeneration = useRef(0);
  const saveToken = useRef<object | null>(null);
  const pendingFocus = useRef<{ scope: number; request: number; origin: HTMLElement | null; target: "title" | "return" | "error" | "details-error"; trigger: HTMLButtonElement | null; movieId?: number | null } | null>(null);

  useLayoutEffect(() => {
    catalogFocus.current = null;
  }, [lang, user?.id, user?.role]);

  useLayoutEffect(() => {
    actionScopeGeneration.current += 1;
    setPendingTmdbSync(null);
    setTmdbSyncBatchBusy(false);
    setSyncingMovieId(null);
    setTmdbCandidateMovieId(null);
    setTmdbCandidates([]);
    setTmdbCandidatesBusy(false);
    setTmdbCandidatesError(null);
    setTmdbImportBusy(false);
    setSyncMessage(null);
    setSyncError(false);
    setTmdbImportMessage(null);
    setTmdbImportError(false);
  }, [lang, user?.id, user?.role]);

  useEffect(() => {
    const pending = catalogFocus.current;
    if (!pending || pending.page !== page || loading) return;
    const frame = window.requestAnimationFrame(() => {
      if (!mounted.current || catalogFocus.current !== pending) return;
      catalogFocus.current = null;
      if (document.activeElement === document.body || document.activeElement === pending.origin) {
        if (error) {
          [...catalogSection.current?.querySelectorAll<HTMLButtonElement>("[data-retry-button]") ?? []]
            .find(button => button.getClientRects().length > 0)?.focus();
        } else catalogTitle.current?.focus();
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [page, loading, data, error]);

  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      scopeGeneration.current += 1;
      editorRequestId.current += 1;
      pendingFocus.current = null;
      saveToken.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    scopeGeneration.current += 1;
    editorRequestId.current += 1;
    pendingFocus.current = null;
    saveToken.current = null;
    editingTrigger.current = null;
    setMutationBusy(false);
    setEditorLoading(false);
    setEditorDetailsFailed(false);
    setEditingMovieId(null);
    setMovieDraft(emptyMovie);
    setMoviePeople(emptyMovieCredits);
    setActionError("");
    if (movieEditor.current) movieEditor.current.open = false;
  }, [lang, user?.id, user?.role, page]);

  useEffect(() => {
    if (!pendingDelete || !deleteDialog.current) return;
    if (!deleteDialog.current.open) deleteDialog.current.showModal();
    deleteDialogCancel.current?.focus();
  }, [pendingDelete]);

  useEffect(() => {
    const pending = pendingFocus.current;
    if (!pending || editorLoading || mutationBusy || (pending.target === "return" && loading)) return;
    const frame = window.requestAnimationFrame(() => {
      if (pendingFocus.current !== pending) return;
      pendingFocus.current = null;
      if (!mounted.current || scopeGeneration.current !== pending.scope || editorRequestId.current !== pending.request) return;
      if (document.activeElement !== document.body && document.activeElement !== pending.origin) return;
      if (pending.target === "title") {
        if (movieEditor.current?.open) {
          movieTitleInput.current?.focus();
          movieTitleInput.current?.scrollIntoView({ block: "center", behavior: "instant" });
        }
      } else if (pending.target === "details-error") {
        if (movieEditor.current?.open) movieDetailsError.current?.querySelector<HTMLButtonElement>("[data-retry-button]")?.focus();
      } else if (pending.target === "error") movieActionAlert.current?.focus();
      else if (pending.target === "return") {
        const returnButton = pending.movieId == null ? null : document.querySelector<HTMLButtonElement>(`[data-admin-movie-edit-id="${pending.movieId}"]`);
        if (returnButton && !returnButton.disabled) returnButton.focus();
        else if (pending.trigger?.isConnected && !pending.trigger.disabled) pending.trigger.focus();
        else movieEditorSummary.current?.focus();
      }
      else if (pending.trigger?.isConnected && !pending.trigger.disabled) pending.trigger.focus();
      else movieEditorSummary.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [lang, page, editingMovieId, editorLoading, editorDetailsFailed, mutationBusy, loading, data, actionError]);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(false);
    setData(null);
    getAdminMovies(page, 6, searchQuery)
      .then(({ data: response }) => {
        if (!current) return;
        setTmdbIds(Object.fromEntries(response.content.filter(movie => movie.tmdbId !== null).map(movie => [movie.id, String(movie.tmdbId)])));
        if (!searchQuery) onTotalChange(response.totalElements);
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
  }, [onTotalChange, page, revision, searchQuery, lang, user?.id, user?.role]);

  useEffect(() => {
    let current = true;
    setQualityLoading(true);
    setQualityError(false);
    getAdminTmdbQuality()
      .then(({ data: report }) => {
        if (!current) return;
        if (!report || ![
          report.totalMovies, report.tmdbLinkedMovies, report.linkedCoveragePercent,
          report.metadataCompletenessPercent, report.missingPoster, report.missingBackdrop,
          report.missingPlot, report.missingRuntime, report.missingTrailer,
          report.missingTmdbRating, report.missingOriginalLanguage,
        ].every(Number.isFinite)) throw new Error("Incomplete TMDB quality report");
        setTmdbQuality(report);
      })
      .catch(() => {
        if (!current) return;
        setTmdbQuality(null);
        setQualityError(true);
      })
      .finally(() => { if (current) setQualityLoading(false); });
    return () => { current = false; };
  }, [qualityRevision, user?.id, user?.role]);

  const reloadFirstPage = () => {
    if (page === 0) setRevision(value => value + 1);
    else setPage(0);
  };

  const refreshAllMovieCount = () => {
    void getAdminMovies(0, 1).then(({ data: response }) => onTotalChange(response.totalElements)).catch(() => {});
  };

  const toggleMoviePublication = async (movie: AdminMovieCatalog) => {
    if (mutationBusy) return;
    setMutationBusy(true);
    setActionError("");
    try {
      const { data: updated } = await updateAdminMovie(movie.id, {
        title: movie.title,
        published: !movie.published,
      });
      setData(current => current ? {
        ...current,
        content: current.content.map(item => item.id === updated.id ? { ...item, ...updated } : item),
      } : current);
    } catch {
      setActionError(t("adminMoviePublicationError"));
    } finally {
      setMutationBusy(false);
    }
  };

  const submitCatalogSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading || mutationBusy) return;
    const nextQuery = searchDraft.trim();
    catalogFocus.current = { page: 0, origin: document.activeElement instanceof HTMLElement ? document.activeElement : null };
    setLoading(true);
    setData(null);
    setPage(0);
    if (nextQuery === searchQuery && page === 0) setRevision(value => value + 1);
    setSearchQuery(nextQuery);
  };

  const clearCatalogSearch = () => {
    if (loading || mutationBusy) return;
    setSearchDraft("");
    if (!searchQuery && page === 0) return;
    catalogFocus.current = { page: 0, origin: document.activeElement instanceof HTMLElement ? document.activeElement : null };
    setLoading(true);
    setData(null);
    setPage(0);
    if (!searchQuery && page === 0) setRevision(value => value + 1);
    setSearchQuery("");
  };

  const resetMovieDraft = () => {
    pendingFocus.current = null;
    editorRequestId.current += 1;
    setEditingMovieId(null);
    setEditorLoading(false);
    setEditorDetailsFailed(false);
    setMovieDraft(emptyMovie);
    setMoviePeople(emptyMovieCredits);
  };

  const editMovie = async (movie: AdminMovie, trigger: HTMLButtonElement, origin: HTMLElement | null = trigger) => {
    const requestId = ++editorRequestId.current;
    const scope = scopeGeneration.current;
    const isCurrent = () => mounted.current && scopeGeneration.current === scope && editorRequestId.current === requestId && editingTrigger.current === trigger && movieEditor.current?.open;
    pendingFocus.current = null;
    editingTrigger.current = trigger;
    if (movieEditor.current) movieEditor.current.open = true;
    setEditingMovieId(movie.id);
    setActionError("");
    setEditorLoading(true);
    setEditorDetailsFailed(false);
    setMoviePeople(emptyMovieCredits);
    setMovieDraft({ ...emptyMovie, title: movie.title, releaseDate: movie.releaseDate ?? "", rating: movie.rating, photoUrl: movie.photoUrl ?? "", published: movie.published });
    try {
      const { data: details } = await getAdminMovieDetails(movie.id);
      if (isCurrent()) {
        const credits: AdminMovieCreditsDraft = {
          actors: (details.actors ?? []).map(actor => ({ ...actor, type: "ACTOR", filmCount: 0, characterName: actor.characterName, castOrder: actor.castOrder ?? null })),
          directors: (details.directors ?? []).map(person => ({ ...person, type: "DIRECTOR", filmCount: 0 })),
          producers: (details.producers ?? []).map(person => ({ ...person, type: "PRODUCER", filmCount: 0 })),
        };
        setMoviePeople(credits);
        setMovieDraft({
          title: details.title,
          published: movie.published,
          imdbId: details.imdbId ?? "",
          originalLanguage: details.originalLanguage === undefined ? undefined : details.originalLanguage ?? "",
          releaseDate: details.releaseDate ?? "",
          ageRating: details.ageRating ?? "",
          rating: movie.rating,
          photoUrl: details.photoUrl ?? "",
          backdropUrl: details.backdropUrl ?? "",
          trailerUrl: details.trailerUrl ?? "",
          durationMinutes: details.durationMinutes,
          shortPlot: details.shortPlot ?? "",
          genreIds: (details.genres ?? []).map(genre => genre.id),
          actorCredits: credits.actors.map(({ id, characterName, castOrder }) => ({ actorId: id, characterName, castOrder })),
          directorIds: credits.directors.map(person => person.id),
          producerIds: credits.producers.map(person => person.id),
        });
        pendingFocus.current = { scope, request: requestId, origin, target: "title", trigger };
      }
    } catch {
      if (isCurrent()) {
        setEditorDetailsFailed(true);
        pendingFocus.current = { scope, request: requestId, origin, target: "details-error", trigger };
      }
    } finally {
      if (isCurrent()) setEditorLoading(false);
    }
  };

  const cancelMovieEditor = () => {
    const origin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const trigger = editingTrigger.current;
    resetMovieDraft();
    if (movieEditor.current) movieEditor.current.open = false;
    editingTrigger.current = null;
    if (editingMovieId === null) {
      movieEditorSummary.current?.focus();
    } else {
      pendingFocus.current = { scope: scopeGeneration.current, request: editorRequestId.current, origin, target: "return", trigger, movieId: editingMovieId };
    }
  };

  const saveMovie = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!movieDraft.title.trim()) {
      movieTitleInput.current?.focus();
      return;
    }
    if (mutationBusy || saveToken.current !== null) return;
    const token = {};
    saveToken.current = token;
    const scope = scopeGeneration.current;
    const request = editorRequestId.current;
    const trigger = editingTrigger.current;
    const origin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const currentScope = () => mounted.current && scopeGeneration.current === scope && saveToken.current === token;
    const currentEditor = () => currentScope() && editorRequestId.current === request && movieEditor.current?.open;
    pendingFocus.current = null;
    setMutationBusy(true);
    setActionError("");
    const wasEditing = editingMovieId !== null;
    try {
      const payload = { ...movieDraft, title: movieDraft.title.trim(), imdbId: movieDraft.imdbId || null,
        originalLanguage: movieDraft.originalLanguage === undefined ? undefined : movieDraft.originalLanguage?.trim().toLowerCase() || null,
        releaseDate: movieDraft.releaseDate || null, ageRating: movieDraft.ageRating || null, photoUrl: movieDraft.photoUrl || null, backdropUrl: movieDraft.backdropUrl || null, trailerUrl: movieDraft.trailerUrl || null };
      if (editingMovieId === null) {
        await createAdminMovie(payload);
        if (!currentScope()) return;
        refreshAllMovieCount();
        reloadFirstPage();
      } else {
        const { data: updated } = await updateAdminMovie(editingMovieId, payload);
        if (!currentScope()) return;
        setData(current => current ? { ...current, content: current.content.map(item => item.id === updated.id ? { ...item, ...updated } : item) } : current);
      }
      if (!currentEditor()) return;
      resetMovieDraft();
      if (movieEditor.current) movieEditor.current.open = false;
      pendingFocus.current = { scope, request: editorRequestId.current, origin, target: "return", trigger: wasEditing ? trigger : null, movieId: wasEditing ? editingMovieId : null };
      editingTrigger.current = null;
      setError(false);
    } catch {
      if (currentEditor()) {
        setActionError(wasEditing ? t("adminMovieSaveError") : t("adminMovieCreateError"));
        pendingFocus.current = { scope, request, origin, target: "error", trigger };
      }
    } finally {
      if (currentScope()) {
        saveToken.current = null;
        setMutationBusy(false);
      }
    }
  };

  const removeMovie = async (movie: AdminMovie) => {
    const actionScope = actionScopeGeneration.current;
    const isCurrent = () => mounted.current && actionScopeGeneration.current === actionScope;
    if (mutationBusy || !isCurrent()) return;
    pendingFocus.current = null;
    const deleteFocusOrigin = deleteTrigger.current?.isConnected
      ? deleteTrigger.current
      : document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setMutationBusy(true);
    setActionError("");
    try {
      await deleteAdminMovie(movie.id);
      if (!isCurrent()) return;
      refreshAllMovieCount();
      const nextPage = data?.content.length === 1 && page > 0 ? page - 1 : page;
      catalogFocus.current = { page: nextPage, origin: document.activeElement instanceof HTMLElement ? document.activeElement : null };
      if (nextPage !== page) setPage(nextPage);
      else {
        setLoading(true);
        setData(null);
        setRevision(value => value + 1);
      }
      if (editingMovieId === movie.id) {
        resetMovieDraft();
        if (movieEditor.current) movieEditor.current.open = false;
        editingTrigger.current = null;
      }
      setError(false);
    } catch {
      if (isCurrent()) {
        setActionError(t("adminMovieDeleteError"));
        pendingFocus.current = {
          scope: scopeGeneration.current,
          request: editorRequestId.current,
          origin: deleteFocusOrigin,
          target: "error",
          trigger: null,
          movieId: editingMovieId,
        };
      }
    } finally {
      if (isCurrent()) setMutationBusy(false);
    }
  };

  const requestMovieDelete = (movie: AdminMovie, trigger: HTMLElement) => {
    if (mutationBusy) return;
    deleteTrigger.current = trigger;
    setPendingDelete(movie);
  };

  const cancelMovieDelete = () => {
    if (deleteDialog.current?.open) deleteDialog.current.close();
    setPendingDelete(null);
    window.requestAnimationFrame(() => {
      if (deleteTrigger.current?.isConnected) deleteTrigger.current.focus();
    });
  };

  const confirmMovieDelete = () => {
    if (!pendingDelete || mutationBusy) return;
    const movie = pendingDelete;
    if (deleteDialog.current?.open) deleteDialog.current.close();
    setPendingDelete(null);
    void removeMovie(movie);
  };

  const syncMovie = async (movie: AdminMovie) => {
    const actionScope = actionScopeGeneration.current;
    const isCurrent = () => mounted.current && actionScopeGeneration.current === actionScope;
    const tmdbId = parseTmdbId(tmdbIds[movie.id] ?? "");
    if (tmdbId === null) {
      if (isCurrent()) {
        setSyncError(true);
        setSyncMessage(t("tmdbIdRequired"));
      }
      return;
    }
    if (syncingMovieId !== null || !isCurrent()) return;
    setSyncingMovieId(movie.id);
    setSyncMessage(null);
    setSyncError(false);
    setActionError("");
    try {
      const { data: response } = await syncAdminMovieTmdb(movie.id, tmdbId);
      if (!isCurrent()) return;
      setSyncMessage(`${t("tmdbSyncDone")}: ${editorialText(response.title, t("untitledFilm"))} · ${response.genresUpdated} ${t("genres")} · ${response.actorsUpdated} ${t("actors")} · ${response.directorsUpdated} ${t("directors")} · ${response.producersUpdated} ${t("producers")}`);
      setRevision(value => value + 1);
      setQualityRevision(value => value + 1);
      setError(false);
    } catch {
      if (isCurrent()) {
        setSyncError(true);
        setSyncMessage(t("tmdbSyncError"));
      }
    } finally {
      if (isCurrent()) setSyncingMovieId(null);
    }
  };

  const searchMovieTmdbCandidates = async (movie: AdminMovie) => {
    const actionScope = actionScopeGeneration.current;
    const isCurrent = () => mounted.current && actionScopeGeneration.current === actionScope;
    setTmdbCandidateMovieId(movie.id);
    setTmdbCandidates([]);
    setTmdbCandidatesError(null);
    setTmdbCandidatesBusy(true);
    try {
      const { data: candidates } = await getAdminMovieTmdbCandidates(movie.id);
      if (isCurrent()) setTmdbCandidates(candidates);
    } catch (cause) {
      if (isCurrent()) setTmdbCandidatesError(isAxiosError(cause) && cause.response?.status === 503 ? "unavailable" : "error");
    } finally {
      if (isCurrent()) setTmdbCandidatesBusy(false);
    }
  };

  const importTmdbIds = async (event: React.FormEvent) => {
    event.preventDefault();
    const actionScope = actionScopeGeneration.current;
    const isCurrent = () => mounted.current && actionScopeGeneration.current === actionScope;
    setTmdbImportError(false);
    const ids = parseTmdbIds(tmdbImportIds);
    if (ids === null || ids.length === 0 || ids.length > 20) {
      setTmdbImportError(true);
      setTmdbImportMessage(t("tmdbImportLimit"));
      return;
    }
    setTmdbImportBusy(true);
    setTmdbImportMessage(null);
    setTmdbImportError(false);
    setActionError("");
    try {
      const { data: response } = await importAdminTmdb(ids);
      if (!isCurrent()) return;
      setTmdbImportMessage(`${t("tmdbImportDone")}: ${response.succeeded}/${response.requested}`);
      reloadFirstPage();
      setQualityRevision(value => value + 1);
      setError(false);
    } catch {
      if (isCurrent()) {
        setTmdbImportError(true);
        setTmdbImportMessage(t("tmdbImportError"));
      }
    } finally {
      if (isCurrent()) setTmdbImportBusy(false);
    }
  };

  const discoverAndImportTmdb = async (event: React.FormEvent) => {
    event.preventDefault();
    const actionScope = actionScopeGeneration.current;
    const isCurrent = () => mounted.current && actionScopeGeneration.current === actionScope;
    setTmdbImportError(false);
    const discoveryPage = Number.parseInt(tmdbDiscoveryDraft.page, 10);
    const limit = Number.parseInt(tmdbDiscoveryDraft.limit, 10);
    if (!Number.isInteger(discoveryPage) || discoveryPage < 1 || discoveryPage > 500 || !Number.isInteger(limit) || limit < 1 || limit > 20) {
      setTmdbImportMessage(t("tmdbDiscoveryInvalid"));
      return;
    }
    const request: TmdbDiscoveryRequest = {
      page: discoveryPage,
      limit,
      ...(tmdbDiscoveryDraft.year ? { year: Number(tmdbDiscoveryDraft.year) } : {}),
      ...(tmdbDiscoveryDraft.genreId ? { genreId: Number(tmdbDiscoveryDraft.genreId) } : {}),
      ...(tmdbDiscoveryDraft.minRating ? { minRating: Number(tmdbDiscoveryDraft.minRating) } : {}),
    };
    setTmdbImportBusy(true);
    setTmdbImportMessage(null);
    setTmdbImportError(false);
    setActionError("");
    try {
      const { data: response } = await discoverAndImportAdminTmdb(request);
      if (!isCurrent()) return;
      setTmdbImportMessage(`${t("tmdbDiscoveryDone")}: ${response.imports.succeeded}/${response.discovered} · ${t("page")} ${response.page}/${response.totalPages}`);
      reloadFirstPage();
      setQualityRevision(value => value + 1);
      setError(false);
    } catch {
      if (isCurrent()) {
        setTmdbImportError(true);
        setTmdbImportMessage(t("tmdbImportError"));
      }
    } finally {
      if (isCurrent()) setTmdbImportBusy(false);
    }
  };

  const prepareTmdbSync = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (tmdbSyncBatchBusy || pendingTmdbSync) return;
    const pairs = parseTmdbSyncPairs(tmdbSyncPairs);
    setTmdbSyncBatchError(false);
    setTmdbSyncBatchFailures([]);
    setTmdbSyncBatchUnconfirmed([]);
    if (!pairs) {
      setTmdbSyncBatchError(true);
      setTmdbSyncBatchMessage(t("tmdbBatchSyncInvalid"));
      return;
    }
    setPendingTmdbSync({ pairs, trigger: (event.nativeEvent as SubmitEvent).submitter });
  };

  const confirmTmdbSync = async () => {
    if (!pendingTmdbSync || tmdbSyncBatchBusy) return;
    const { pairs } = pendingTmdbSync;
    const actionScope = actionScopeGeneration.current;
    const isCurrent = () => mounted.current && actionScopeGeneration.current === actionScope;
    setPendingTmdbSync(null);
    setTmdbSyncBatchBusy(true);
    setTmdbSyncBatchMessage(null);
    setActionError("");
    const completed: TmdbSyncBatchItem[] = [];
    const unconfirmed: Array<{ movieId: number; tmdbId: number }> = [];
    let interrupted = false;
    try {
      for (let offset = 0; offset < pairs.length; offset += 20) {
        if (!isCurrent()) return;
        try {
          const { data: response } = await syncAdminMoviesTmdb(pairs.slice(offset, offset + 20));
          if (!isCurrent()) return;
          completed.push(...response.items);
        } catch {
          interrupted = true;
          unconfirmed.push(...pairs.slice(offset));
          break;
        }
      }
      if (!isCurrent()) return;
      const failed = completed.filter(item => item.status === "FAILED");
      const succeeded = completed.filter(item => item.status === "SYNCED").length;
      setTmdbSyncBatchFailures(failed);
      setTmdbSyncBatchUnconfirmed(unconfirmed);
      setTmdbSyncBatchError(interrupted || failed.length > 0);
      setTmdbSyncBatchMessage(interrupted
        ? `${t("tmdbBatchSyncPartial")}: ${succeeded}/${pairs.length}`
        : `${t("tmdbBatchSyncDone")}: ${succeeded}/${pairs.length}`);
      if (succeeded > 0) {
        setRevision(value => value + 1);
        setQualityRevision(value => value + 1);
        setError(false);
      }
    } finally {
      if (isCurrent()) setTmdbSyncBatchBusy(false);
    }
  };

  const loadVerifiedTmdbPairs = async () => {
    if (tmdbSyncPairs.trim()) return;
    const actionScope = actionScopeGeneration.current;
    const isCurrent = () => mounted.current && actionScopeGeneration.current === actionScope;
    setTmdbSyncPairLoadBusy(true);
    setTmdbSyncBatchError(false);
    setTmdbSyncBatchMessage(null);
    setTmdbSyncBatchFailures([]);
    setTmdbSyncBatchUnconfirmed([]);
    try {
      const response = await fetch(verifiedTmdbCrosswalkUrl, { headers: { Accept: "text/csv" }, cache: "no-store" });
      if (!response.ok) throw new Error("Crosswalk request failed");
      const csv = await response.text();
      const pairs = parseTmdbSyncPairs(csv);
      if (!pairs) throw new Error("Crosswalk is invalid");
      const { data: catalog } = await getAdminMovies(0, 50);
      if (!isCurrent()) return;
      const moviesById = new Map(catalog.content.map(movie => [movie.id, movie]));
      setTmdbSyncPairPreview(pairs.map(pair => ({ ...pair, movie: moviesById.get(pair.movieId) })));
      setTmdbSyncPairs(pairs.map(pair => `${pair.movieId},${pair.tmdbId}`).join("\n"));
      setTmdbSyncBatchMessage(`${pairs.length} ${t("tmdbBatchSyncCsvLoaded")}`);
    } catch {
      if (!isCurrent()) return;
      setTmdbSyncBatchError(true);
      setTmdbSyncBatchMessage(t("tmdbBatchSyncCsvLoadError"));
    } finally {
      if (isCurrent()) setTmdbSyncPairLoadBusy(false);
    }
  };

  const retry = () => {
    catalogFocus.current = { page, origin: document.activeElement instanceof HTMLElement ? document.activeElement : null };
    setLoading(true);
    setData(null);
    setError(false);
    setRevision(value => value + 1);
  };

  const retryQuality = () => {
    qualityFocus.current = { scope: qualityFocusScope, origin: document.activeElement instanceof HTMLElement ? document.activeElement : null };
    setQualityLoading(true);
    setQualityError(false);
    setQualityRevision(value => value + 1);
  };
  const editingMovie = editingMovieId === null ? null : data?.content.find(movie => movie.id === editingMovieId) ?? null;

  return (
      <section ref={catalogSection} className={`${styles.section} ${editingMovieId !== null ? styles.editing : ""}`} aria-label={t("adminMovieDatabase")} aria-busy={loading || qualityLoading || mutationBusy || tmdbImportBusy || tmdbSyncPairLoadBusy || tmdbSyncBatchBusy || syncingMovieId !== null}>

      <div className={styles.sectionHeader}>
        <h2 className={styles.title} ref={catalogTitle} tabIndex={-1}>{editingMovieId !== null ? t("adminMovieEditor") : t("adminMovieDatabase")}</h2>
        <details className={styles.editor} ref={movieEditor} aria-busy={editorLoading}>
          <summary ref={element => { movieEditorSummary.current = element; }} onClick={event => {
            if (editorLoading || saveToken.current !== null) event.preventDefault();
            else if (movieEditor.current?.open) {
              editorRequestId.current += 1;
              pendingFocus.current = null;
            }
          }}>{editingMovieId === null ? t("addMovie") : `${t("editMovie")}: ${editorialText(movieDraft.title, t("untitledFilm"))}`}</summary>
          <div className={styles.editorContent}>
            {editorLoading ? <AdminLoading label={t("loading")} layout="editor" /> : editorDetailsFailed ? <div className={styles.error} ref={movieDetailsError} tabIndex={-1}><RetryNotice className={styles.error} message={t("adminMovieDetailsError")} retryLabel={t("retry")} disabled={editorLoading} busy={editorLoading} onRetry={() => {
              const movie = data?.content.find(item => item.id === editingMovieId);
              const trigger = editingTrigger.current;
              if (movie && trigger) void editMovie(movie, trigger, document.activeElement instanceof HTMLElement ? document.activeElement : null);
            }} /></div> : <form className={styles.movieForm} onSubmit={saveMovie} aria-busy={mutationBusy}><fieldset className={styles.movieFields} disabled={mutationBusy}>
              <div className={styles.editorPoster} aria-hidden="true"><ResilientImage src={movieDraft.photoUrl} alt="" fallback={<span>{editorialText(movieDraft.title, t("untitledFilm"))}</span>} /></div>
              <div className={styles.editorFields}>
                <label className={`${styles.field} ${styles.movieNameField}`}>{t("movieTitle")}<input ref={movieTitleInput} required maxLength={255} value={movieDraft.title} onChange={event => setMovieDraft({ ...movieDraft, title: event.target.value })} /></label>
                <label className={`${styles.field} ${styles.durationField}`}>{editingMovieId !== null ? t("adminMovieDuration") : t("movieDurationMinutes")}<input type="number" min="1" max="1000" value={movieDraft.durationMinutes ?? ""} onChange={event => setMovieDraft({ ...movieDraft, durationMinutes: event.target.value === "" ? null : Number(event.target.value) })} /></label>
                {editingMovieId !== null && <label className={`${styles.field} ${styles.statusField}`}>{t("adminMovieStatus")}<select value={movieDraft.published ? "true" : "false"} onChange={event => setMovieDraft({ ...movieDraft, published: event.target.value === "true" })}><option value="true">{t("moviePublished")}</option><option value="false">{t("adminMovieHidden")}</option></select></label>}
                <label className={`${styles.field} ${styles.languageField}`}>{t("originalLanguage")}<input maxLength={2} pattern="[A-Za-z]{2}" autoCapitalize="none" value={movieDraft.originalLanguage ?? ""} onChange={event => setMovieDraft({ ...movieDraft, originalLanguage: event.target.value })} /></label>
                {editingMovieId === null && <label className={styles.field}>{t("releaseDate")}<input type="date" value={movieDraft.releaseDate ?? ""} onChange={event => setMovieDraft({ ...movieDraft, releaseDate: event.target.value })} /></label>}
              </div>
              {editingMovieId !== null && <div className={styles.posterChange}>
                <div className={styles.field}><span>{t("adminMovieChangePoster")}</span><div className={styles.posterChangeTiles}>
                  <span className={styles.posterThumbnail}><ResilientImage src={movieDraft.photoUrl} alt={t("adminMoviePosterPreview")} fallback={<span>{editorialText(movieDraft.title, t("untitledFilm"))}</span>} /></span>
                  <details className={styles.posterUrlEditor}><summary className={styles.posterUrlAction}><i className="fa-solid fa-camera" aria-hidden="true" /><span>{t("adminMovieChangePosterUrl")}</span></summary><label className={styles.field}>{t("posterUrl")}<input ref={moviePosterUrlInput} type="url" maxLength={255} value={movieDraft.photoUrl ?? ""} onChange={event => setMovieDraft({ ...movieDraft, photoUrl: event.target.value })} /></label></details>
                </div></div>
              </div>}
              {editingMovieId !== null && <label className={`${styles.field} ${styles.releaseDateField}`}>{t("releaseDate")}<input type="date" value={movieDraft.releaseDate ?? ""} onChange={event => setMovieDraft({ ...movieDraft, releaseDate: event.target.value })} /></label>}
              <AdminMovieGenresField compact={editingMovieId !== null} selectedIds={movieDraft.genreIds ?? []} onChange={genreIds => setMovieDraft(current => ({ ...current, genreIds }))} />
              <label className={`${styles.field} ${styles.plotField}`}>{t("description")}<textarea maxLength={10000} rows={5} value={movieDraft.shortPlot ?? ""} onChange={event => setMovieDraft({ ...movieDraft, shortPlot: event.target.value })} /></label>
              <div className={styles.editorCreditsSummary}>
                <div><strong>{t("directors")}</strong><span className={styles.creditValue}>{moviePeople.directors.map(person => person.name).join(" · ") || "—"}</span></div>
                <div><strong>{t("actors")}</strong><div className={styles.creditValue}><span>{moviePeople.actors.map(person => person.name).join(" · ") || "—"}</span><details className={styles.creditsEditor}><summary>{t("adminMovieChangeCredits")}</summary><AdminMovieCreditsField value={moviePeople} onChange={credits => {
                  setMoviePeople(credits);
                  setMovieDraft(current => ({ ...current,
                    actorCredits: credits.actors.map(({ id, characterName, castOrder }) => ({ actorId: id, characterName, castOrder })),
                    directorIds: credits.directors.map(person => person.id),
                    producerIds: credits.producers.map(person => person.id),
                  }));
                }} /></details></div></div>
              </div>
              {editingMovie && <dl className={styles.editorMetadata}>
                <div><dt>{t("adminMovieAverageRating")}</dt><dd>★ {editingMovie.rating?.toFixed(1) ?? "—"}</dd></div>
                <div><dt>{t("adminMovieReviewCount")}</dt><dd>{new Intl.NumberFormat(lang === "uk" ? "uk-UA" : "en-US", { notation: "compact", maximumFractionDigits: 1 }).format(editingMovie.reviewCount)}</dd></div>
                <div><dt>{t("adminMoviePopularityDynamics")}</dt><dd><span aria-hidden="true">—</span><span className="srOnly">{t("adminMoviePopularityUnavailable")}</span></dd></div>
              </dl>}
              <div className={styles.actions}>
                <button type="submit" aria-busy={mutationBusy} disabled={mutationBusy || !movieDraft.title.trim()}>{mutationBusy ? t("saving") : editingMovieId === null ? t("create") : t("save")}</button>
                <button type="button" disabled={mutationBusy} onClick={cancelMovieEditor}>{t("cancel")}</button>
                {editingMovie && <button type="button" className={styles.deleteAction} disabled={mutationBusy} onClick={event => requestMovieDelete(editingMovie, event.currentTarget)}>{t("deleteMovie")}</button>}
              </div>
              <details className={styles.additionalMetadata}><summary>{t("adminMovieAdditionalMetadata")}</summary><div className={styles.additionalMetadataFields}>
                <label className={styles.field}>{t("imdbId")}<input maxLength={20} value={movieDraft.imdbId ?? ""} onChange={event => setMovieDraft({ ...movieDraft, imdbId: event.target.value })} /></label>
                <label className={styles.field}>{t("ageRating")}<input maxLength={10} value={movieDraft.ageRating ?? ""} onChange={event => setMovieDraft({ ...movieDraft, ageRating: event.target.value })} /></label>
                <label className={styles.field}>{t("rating")}<input type="number" min="0" max="10" step="0.1" value={movieDraft.rating ?? ""} onChange={event => setMovieDraft({ ...movieDraft, rating: event.target.value === "" ? null : Number(event.target.value) })} /></label>
                <label className={styles.field}>{t("backdropUrl")}<input type="url" maxLength={255} value={movieDraft.backdropUrl ?? ""} onChange={event => setMovieDraft({ ...movieDraft, backdropUrl: event.target.value })} /></label>
                <label className={styles.field}>{t("trailerUrl")}<input type="url" maxLength={255} value={movieDraft.trailerUrl ?? ""} onChange={event => setMovieDraft({ ...movieDraft, trailerUrl: event.target.value })} /></label>
              </div></details>
            </fieldset></form>}
            {editingMovieId !== null && (editorLoading || editorDetailsFailed) && <div className={styles.actions}><button type="button" onClick={cancelMovieEditor}>{t("cancel")}</button></div>}
          </div>
        </details>
        {editingMovieId === null && <details className={styles.tmdbDisclosure}>
          <summary>{t("tmdbImportTitle")}</summary>
          <div className={styles.tmdbPanel}>
            <h3 className={styles.tmdbTitle} ref={qualityHeading} tabIndex={-1}>{t("tmdbQualityTitle")}</h3>
            {qualityLoading && !tmdbQuality && <p className={styles.feedback} role="status">{t("loading")}</p>}
            {qualityError && <div ref={qualitySection} className={styles.qualityRetryFocus}><RetryNotice className={styles.error} message={t("tmdbQualityError")} retryLabel={t("retry")} disabled={qualityLoading} busy={qualityLoading} onRetry={retryQuality} /></div>}
            {tmdbQuality && <div className={styles.quality}><p>{t("tmdbQualitySummary")}: {tmdbQuality.tmdbLinkedMovies}/{tmdbQuality.totalMovies} · {t("tmdbCoverage")}: {tmdbQuality.linkedCoveragePercent.toFixed(1)}% · {t("tmdbCompleteness")}: {tmdbQuality.metadataCompletenessPercent.toFixed(1)}%</p><ul className={styles.qualityList}><li>{t("tmdbMissingPoster")}: {tmdbQuality.missingPoster}</li><li>{t("tmdbMissingBackdrop")}: {tmdbQuality.missingBackdrop}</li><li>{t("tmdbMissingPlot")}: {tmdbQuality.missingPlot}</li><li>{t("tmdbMissingRuntime")}: {tmdbQuality.missingRuntime}</li><li>{t("tmdbMissingTrailer")}: {tmdbQuality.missingTrailer}</li><li>{t("tmdbMissingRating")}: {tmdbQuality.missingTmdbRating}</li><li>{t("tmdbMissingOriginalLanguage")}: {tmdbQuality.missingOriginalLanguage}</li></ul></div>}
            <form className={styles.batchSyncForm} aria-label={t("tmdbBatchSyncTitle")} onSubmit={prepareTmdbSync} aria-busy={tmdbSyncBatchBusy}>
              <h4>{t("tmdbBatchSyncTitle")}</h4>
              <p>{t("tmdbBatchSyncHint")}</p>
              <div className={styles.batchSyncActions}>
                <button type="button" disabled={tmdbSyncPairLoadBusy || tmdbSyncBatchBusy || tmdbSyncPairs.trim().length > 0} onClick={loadVerifiedTmdbPairs}>{tmdbSyncPairLoadBusy ? t("loading") : t("tmdbBatchSyncLoadCsv")}</button>
                <a className={styles.batchSyncDownload} href={verifiedTmdbCrosswalkUrl} target="_blank" rel="noreferrer">{t("tmdbBatchSyncCsv")}</a>
              </div>
              <label className={styles.batchSyncField}>{t("tmdbBatchSyncPairs")}<textarea aria-label={t("tmdbBatchSyncPairs")} placeholder={t("tmdbBatchSyncPlaceholder")} rows={6} value={tmdbSyncPairs} disabled={tmdbSyncPairLoadBusy} onChange={event => { setTmdbSyncPairs(event.target.value); setTmdbSyncPairPreview(null); }} /></label>
              {tmdbSyncPairPreview && <div className={styles.batchSyncPreview}>
                <h5>{t("tmdbBatchSyncPreview")}</h5>
                <div className={styles.batchSyncPreviewScroll}>
                  <table aria-label={t("tmdbBatchSyncPreview")}>
                    <thead><tr><th scope="col">{t("tmdbBatchSyncRewindMovie")}</th><th scope="col">{t("tmdbId")}</th></tr></thead>
                    <tbody>{tmdbSyncPairPreview.map(pair => <tr key={`${pair.movieId}-${pair.tmdbId}`}>
                      <td>{pair.movie ? `${editorialText(pair.movie.title, t("untitledFilm"))}${pair.movie.releaseDate ? ` (${pair.movie.releaseDate.slice(0, 4)})` : ""}` : `${t("tmdbBatchSyncMovieMissing")} (${pair.movieId})`}</td>
                      <td><a href={`https://www.themoviedb.org/movie/${pair.tmdbId}`} target="_blank" rel="noreferrer">{pair.tmdbId}</a></td>
                    </tr>)}</tbody>
                  </table>
                </div>
              </div>}
              <button type="submit" disabled={tmdbSyncBatchBusy || tmdbImportBusy || mutationBusy || syncingMovieId !== null}>{tmdbSyncBatchBusy ? t("loading") : t("tmdbBatchSyncButton")}</button>
              {tmdbSyncBatchMessage && <p className={tmdbSyncBatchError ? styles.error : styles.status} role={tmdbSyncBatchError ? "alert" : "status"}>{tmdbSyncBatchMessage}</p>}
              {tmdbSyncBatchFailures.length > 0 && <ul className={styles.batchSyncFailures}>{tmdbSyncBatchFailures.map(item => <li key={`${item.movieId}-${item.tmdbId}`}>{item.movieId ?? "—"} → {item.tmdbId}</li>)}</ul>}
              {tmdbSyncBatchUnconfirmed.length > 0 && <div className={styles.batchSyncUnconfirmed}><strong>{t("tmdbBatchSyncUnconfirmed")}</strong><ul>{tmdbSyncBatchUnconfirmed.map(pair => <li key={`${pair.movieId}-${pair.tmdbId}`}>{pair.movieId} → {pair.tmdbId}</li>)}</ul></div>}
            </form>
            <form className={styles.importForm} onSubmit={importTmdbIds}><label className={styles.inlineField}>{t("tmdbIds")}<input aria-label={t("tmdbIds")} placeholder={t("tmdbIdsHint")} value={tmdbImportIds} onChange={event => setTmdbImportIds(event.target.value)} /></label><button type="submit" disabled={tmdbImportBusy}>{tmdbImportBusy ? t("loading") : t("tmdbImport")}</button></form>
            <form className={`${styles.importForm} ${styles.discoveryForm}`} onSubmit={discoverAndImportTmdb}><label className={styles.inlineField}>{t("page")}<input type="number" min="1" max="500" value={tmdbDiscoveryDraft.page} onChange={event => setTmdbDiscoveryDraft({ ...tmdbDiscoveryDraft, page: event.target.value })} /></label><label className={styles.inlineField}>{t("year")}<input type="number" min="1888" max="2100" value={tmdbDiscoveryDraft.year} onChange={event => setTmdbDiscoveryDraft({ ...tmdbDiscoveryDraft, year: event.target.value })} /></label><label className={styles.inlineField}>{t("genre")}<input type="number" min="1" value={tmdbDiscoveryDraft.genreId} onChange={event => setTmdbDiscoveryDraft({ ...tmdbDiscoveryDraft, genreId: event.target.value })} /></label><label className={styles.inlineField}>{t("minRating")}<input type="number" min="0" max="10" step="0.1" value={tmdbDiscoveryDraft.minRating} onChange={event => setTmdbDiscoveryDraft({ ...tmdbDiscoveryDraft, minRating: event.target.value })} /></label><label className={styles.inlineField}>{t("limit")}<input type="number" min="1" max="20" value={tmdbDiscoveryDraft.limit} onChange={event => setTmdbDiscoveryDraft({ ...tmdbDiscoveryDraft, limit: event.target.value })} /></label><button type="submit" disabled={tmdbImportBusy}>{tmdbImportBusy ? t("loading") : t("tmdbDiscoveryImport")}</button></form>
            {tmdbImportMessage && <p className={tmdbImportError ? styles.error : styles.status} role={tmdbImportError ? "alert" : "status"}>{tmdbImportMessage}</p>}
          </div>
        </details>}
      </div>
      {editingMovieId === null && <form className={styles.catalogSearch} role="search" aria-label={t("adminMovieSearch")} onSubmit={submitCatalogSearch}>
        <label className={styles.catalogSearchField}><span className="srOnly">{t("adminMovieSearch")}</span><input maxLength={120} placeholder={t("adminMovieSearch")} value={searchDraft} onChange={event => setSearchDraft(event.target.value)} /></label>
        <button type="submit" aria-label={t("search")} disabled={loading || mutationBusy}><i className="fa-solid fa-magnifying-glass" aria-hidden="true" /><span className="srOnly">{t("search")}</span></button>
        {(searchDraft || searchQuery) && <button type="button" disabled={loading || mutationBusy} onClick={clearCatalogSearch}>{t("clearSearch")}</button>}
      </form>}
      {actionError && <p className={styles.error} role="alert" ref={movieActionAlert} tabIndex={-1}>{actionError}</p>}
      <ConfirmDialog
        open={pendingTmdbSync !== null}
        title={t("tmdbBatchSyncTitle")}
        description={`${t("tmdbBatchSyncConfirm")} (${pendingTmdbSync?.pairs.length ?? 0})`}
        cancelLabel={t("cancel")}
        confirmLabel={t("tmdbBatchSyncButton")}
        trigger={pendingTmdbSync?.trigger ?? null}
        onCancel={() => setPendingTmdbSync(null)}
        onConfirm={() => void confirmTmdbSync()}
      />
      <dialog className={styles.deleteDialog} ref={deleteDialog} role="alertdialog" aria-labelledby="admin-movie-delete-title" aria-describedby="admin-movie-delete-description" onCancel={event => {
        event.preventDefault();
        cancelMovieDelete();
      }}>
        <h3 id="admin-movie-delete-title">{t("deleteMovie")}</h3>
        {pendingDelete && <p id="admin-movie-delete-description">{t("deleteMovieConfirm")} <strong>{editorialText(pendingDelete.title, t("untitledFilm"))}</strong></p>}
        <div className={styles.deleteDialogActions}>
          <button type="button" ref={deleteDialogCancel} disabled={mutationBusy} onClick={cancelMovieDelete}>{t("cancel")}</button>
          <button type="button" className={styles.deleteDialogConfirm} disabled={mutationBusy} aria-busy={mutationBusy} onClick={confirmMovieDelete}>{mutationBusy ? t("loading") : t("deleteMovie")}</button>
        </div>
      </dialog>
      {syncMessage && <p className={syncError ? styles.error : styles.status} role={syncError ? "alert" : "status"}>{syncMessage}</p>}
      {loading && <AdminLoading label={t("loading")} layout="movies" />}
      {error && <RetryNotice className={styles.error} message={t("adminLoadError")} retryLabel={t("retry")} disabled={loading} busy={loading} onRetry={retry} />}
      {editingMovieId === null && data && data.content.length === 0 && <p>{t("noAdminMovies")}</p>}
      {editingMovieId === null && data && <>
        <ul className={styles.movieList} aria-label={t("adminMovieResults")}>{data.content.map(movie => {
          const movieTitle = editorialText(movie.title, t("untitledFilm"));
          return <li className={styles.movieRow} key={movie.id}>
            <div className={styles.posterColumn}>
              <div className={styles.poster}><ResilientImage src={movie.photoUrl} alt="" loading="lazy" fallback={<span>{movieTitle}</span>} /></div>
              <button type="button" data-admin-movie-edit-id={movie.id} disabled={mutationBusy} onClick={event => editMovie(movie, event.currentTarget)}>{t("editMovie")}</button>
            </div>
            <div className={styles.movieCardContent}>
              <div className={styles.movieCardHeading}><h3>{movieTitle}</h3></div>
              <div className={styles.movieMetadata} aria-label={t("adminMovieMetadata")}>
                <span>{movie.releaseDate?.slice(0, 4) || "—"}</span>
                <span>{movie.ageRating || "—"}</span>
                <span>{movie.durationMinutes === null ? "—" : formatMovieDuration(movie.durationMinutes, lang)}</span>
              </div>
              <div className={styles.movieStats} aria-label={t("adminMovieMetadata")}>
                <div className={styles.movieStat}><span>{t("adminMovieUserReviews")}</span><strong>{new Intl.NumberFormat(lang === "uk" ? "uk-UA" : "en-US", { notation: "compact", maximumFractionDigits: 1 }).format(movie.reviewCount)}</strong></div>
                <div className={styles.movieStat}><span>{t("rating")}</span><strong className={styles.movieRating}>★ {movie.rating === null ? "—" : movie.rating.toFixed(1)}</strong></div>
                <div className={styles.movieStat}><span>{t("adminMovieStatus")}</span><strong className={movie.published ? styles.published : styles.unpublished}>{t(movie.published ? "moviePublished" : "movieUnpublished")}</strong></div>
              </div>
              <div className={styles.movieCardActions}>
                <details className={styles.movieActions}>
                  <summary aria-label={`${t("moreActions")} · ${movieTitle}`}>{t("moreActions")}</summary>
                  <div className={styles.movieActionsPanel}>
                    <button type="button" data-admin-movie-publication-id={movie.id} disabled={mutationBusy} onClick={() => void toggleMoviePublication(movie)}>{t("changeMoviePublication")}</button>
                    <button type="button" disabled={mutationBusy} onClick={event => requestMovieDelete(movie, event.currentTarget)}>{t("deleteMovie")}</button>
                    <div className={styles.syncControls}><label className={styles.inlineField}>{t("tmdbId")}<input className={styles.tmdbIdInput} inputMode="numeric" pattern="[0-9]*" aria-label={`${t("tmdbId")} ${movieTitle}`} value={tmdbIds[movie.id] ?? ""} onChange={event => setTmdbIds(current => ({ ...current, [movie.id]: event.target.value }))} /></label><button type="button" disabled={tmdbCandidatesBusy || syncingMovieId !== null} onClick={() => void searchMovieTmdbCandidates(movie)}>{tmdbCandidatesBusy && tmdbCandidateMovieId === movie.id ? t("loading") : t("findTmdbCandidates")}</button><a className={styles.tmdbSearchLink} href={tmdbSearchHref(movie)} target="_blank" rel="noopener noreferrer">{t("searchTmdb")}</a><button type="button" disabled={syncingMovieId !== null} onClick={() => void syncMovie(movie)}>{syncingMovieId === movie.id ? t("loading") : t("syncTmdb")}</button></div>
                    {tmdbCandidateMovieId === movie.id && <section className={styles.tmdbCandidates} aria-label={t("tmdbCandidates") }>
                      <h4>{t("tmdbCandidates")}</h4>
                      <p>{t("tmdbCandidateSearchHint")}</p>
                      {tmdbCandidatesBusy && <p role="status">{t("loading")}</p>}
                      {tmdbCandidatesError && <p className={styles.error} role="alert">{t(tmdbCandidatesError === "unavailable" ? "tmdbIntegrationUnavailable" : "tmdbCandidatesError")}</p>}
                      {!tmdbCandidatesBusy && !tmdbCandidatesError && tmdbCandidates.length === 0 && <p>{t("tmdbCandidatesEmpty")}</p>}
                      {tmdbCandidates.length > 0 && <ul>{tmdbCandidates.map(candidate => <li key={candidate.tmdbId}>
                        <button type="button" className={styles.tmdbCandidate} aria-label={`${t("selectTmdbCandidate")}: ${candidate.title} · ${candidate.releaseDate?.slice(0, 4) ?? "—"} · ${candidate.tmdbId}`} onClick={() => setTmdbIds(current => ({ ...current, [movie.id]: String(candidate.tmdbId) }))}>
                          <strong>{candidate.title}</strong><span>{candidate.releaseDate?.slice(0, 4) ?? "—"} · TMDB {candidate.tmdbId}</span>
                          {candidate.overview && <small>{candidate.overview}</small>}
                        </button>
                      </li>)}</ul>}
                      <p>{t("tmdbCandidateSyncHint")}</p>
                    </section>}
                  </div>
                </details>
              </div>
            </div>
          </li>;
        })}</ul>
        <Pagination className={styles.pagination} page={page} totalPages={data.totalPages} label={t("adminMoviesPagination")} variant="numbers" busy={loading || mutationBusy} statusSuffix={data.totalElements} onPageChange={nextPage => {
          if (loading || mutationBusy) return;
          catalogFocus.current = { page: nextPage, origin: document.activeElement instanceof HTMLElement ? document.activeElement : null };
          setLoading(true);
          setData(null);
          setPage(nextPage);
        }} />
      </>}
    </section>
  );
}
