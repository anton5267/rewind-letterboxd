import { useLayoutEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { importTmdbMovie } from "../api/movies.api";
import { useAuth } from "../context/AuthContext";
import { useLocale } from "../i18n";

export function useTmdbWatchlistImport() {
  const { isAuth, ready, user } = useAuth();
  const { path } = useLocale();
  const { key } = useLocation();
  const navigate = useNavigate();
  const request = useRef<symbol | null>(null);
  const [importingId, setImportingId] = useState<number | null>(null);
  const [importError, setImportError] = useState(false);

  useLayoutEffect(() => {
    setImportingId(null);
    setImportError(false);
    return () => { request.current = null; };
  }, [key, isAuth, user?.id]);

  const addToWatchlist = async (tmdbId: number, catalogSearch: string, replace = false) => {
    if (!isAuth || !ready || request.current) return;
    const token = Symbol();
    // The browser URL can change before the router finishes rendering the next view.
    const requestUrl = window.location.href;
    request.current = token;
    const isCurrent = () => request.current === token && window.location.href === requestUrl;
    setImportingId(tmdbId);
    setImportError(false);
    try {
      const { data } = await importTmdbMovie(tmdbId, { addToWatchlist: true });
      if (isCurrent()) {
        navigate(path(`/films/${data.movieId}`), { replace, state: { catalogSearch } });
      }
    } catch {
      if (isCurrent()) setImportError(true);
    } finally {
      if (request.current === token) {
        request.current = null;
        setImportingId(null);
      }
    }
  };

  return { importingId, importError, addToWatchlist };
}
