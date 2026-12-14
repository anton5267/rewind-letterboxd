import { isAxiosError } from "axios";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { getTmdbMoviePreview, type TmdbMoviePreview as TmdbMoviePreviewData } from "../api/movies.api";
import ResilientImage from "../components/ResilientImage";
import RetryButton from "../components/RetryButton";
import { useAuth } from "../context/AuthContext";
import { readFilmResultOrigin } from "../hooks/useFilmResultReturn";
import { useTmdbWatchlistImport } from "../hooks/useTmdbWatchlistImport";
import { formatMovieDuration, formatMovieYear, localizeGenreName, useLocale } from "../i18n";
import { imdbRatingsUrl, safeHttpUrl } from "../utils/externalUrl";
import { shareLink } from "../utils/shareLink";
import { getTmdbPreviewBackdrop } from "../utils/tmdbResponsiveImage";
import styles from "./TmdbMoviePreview.module.css";

const initialCastSize = 12;

function PersonCredit({ id, children }: { id: number; children: ReactNode }) {
  const { lang, t } = useLocale();
  // Provider IDs do not identify people in the local REWIND catalogue.
  if (!Number.isSafeInteger(id) || id <= 0) return <>{children}</>;
  return <a className={styles.personLink} tabIndex={0} target="_blank" rel="noopener noreferrer"
    href={`https://www.themoviedb.org/person/${id}?language=${lang === "uk" ? "uk-UA" : "en-US"}`}>
    {children}<span className="srOnly"> · {t("tmdbFilmographyLink")}</span>
  </a>;
}

function CrewCredits({ people }: { people: TmdbMoviePreviewData["directors"] }) {
  return <dd><ul className={styles.crewNames}>{people.map(person =>
    <li key={person.tmdbId}><PersonCredit id={person.tmdbId}>{person.name}</PersonCredit></li>
  )}</ul></dd>;
}

export default function TmdbMoviePreview() {
  const { tmdbId: pathTmdbId } = useParams();
  const [searchParams] = useSearchParams();
  const rawId = pathTmdbId ?? searchParams.get("tmdb");
  const tmdbId = Number(rawId);
  const validId = Number.isSafeInteger(tmdbId) && tmdbId > 0;
  const { lang, path, t } = useLocale();
  const catalogParams = new URLSearchParams(searchParams);
  catalogParams.delete("tmdb");
  const catalogQuery = catalogParams.toString();
  const catalogPath = `${path("/films")}${catalogQuery ? `?${catalogQuery}` : ""}`;
  const { isAuth, ready } = useAuth();
  const location = useLocation();
  const { state } = location;
  const fromDiscovery = typeof state?.publicListsSearch === "string";
  const catalogSection = (catalogParams.get("q")?.trim().length ?? 0) >= 2 ? "search" : "discovery";
  const filmResultOrigin = readFilmResultOrigin(state?.filmResultOrigin)
    ?? (validId && !fromDiscovery ? { anchor: `tmdb-catalog-${catalogSection}-title-${tmdbId}` } : undefined);
  const backTarget = fromDiscovery ? {
    pathname: path("/lists/discover"),
    search: new URLSearchParams(state.publicListsSearch).toString(),
    hash: typeof state.publicListsHash === "string" ? state.publicListsHash : "",
  } : catalogPath;
  const backState = fromDiscovery
    ? {
      globalSearch: typeof state.publicListsSearchOrigin === "string" ? state.publicListsSearchOrigin : undefined,
      restoreFilmResult: filmResultOrigin,
    }
    : filmResultOrigin ? { restoreFilmResult: filmResultOrigin } : undefined;
  const backLabel = t(fromDiscovery ? "discoverLists" : "backToFilms");
  const [movie, setMovie] = useState<TmdbMoviePreviewData | null>(null);
  const [allCast, setAllCast] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ missing: boolean; rewindMovieId: number | null } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [shareFeedback, setShareFeedback] = useState<{ routeKey: string; result: "copied" | "failed" }>();
  const shareInProgress = useRef(false);
  const retryFocus = useRef<{ origin: Element | null; locationKey: string } | null>(null);
  const errorCard = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const { importingId, failedId, addToWatchlist } = useTmdbWatchlistImport();
  const importing = importingId !== null;

  useEffect(() => {
    let current = true;
    setMovie(null);
    setAllCast(false);
    setLoading(true);
    setError(null);
    if (!validId) {
      setError({ missing: false, rewindMovieId: null });
      setLoading(false);
      return () => { current = false; };
    }
    getTmdbMoviePreview(tmdbId, lang)
      .then(({ data }) => { if (current) setMovie(data); })
      .catch((cause: unknown) => {
        if (!current) return;
        const response = isAxiosError<{ message?: unknown; rewindMovieId?: unknown }>(cause) ? cause.response : undefined;
        const id = response?.status === 404 ? response.data?.rewindMovieId : null;
        setError({
          missing: response?.status === 404 && response.data?.message === "TMDB movie not found",
          rewindMovieId: typeof id === "number" && Number.isSafeInteger(id) && id > 0 ? id : null,
        });
      })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [tmdbId, validId, lang, attempt]);

  useEffect(() => {
    const pending = retryFocus.current;
    if (!pending || loading) return;
    const frame = window.requestAnimationFrame(() => {
      if (retryFocus.current !== pending) return;
      retryFocus.current = null;
      if (pending.locationKey !== location.key) return;
      const active = document.activeElement;
      if (active !== document.body && active !== pending.origin) return;
      const target = error || !movie
        ? errorCard.current?.querySelector<HTMLElement>(error?.rewindMovieId ? "[data-rewind-film-link]" : "[data-retry-button]")
        : titleRef.current;
      target?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [loading, error, movie, location.key]);

  const retryPreview = () => {
    retryFocus.current = { origin: document.activeElement, locationKey: location.key };
    setLoading(true);
    setAttempt(value => value + 1);
  };

  if (loading) return <main className={styles.state} aria-label={t("tmdbPreviewLabel")} aria-busy="true"><p role="status">{t("loading")}</p></main>;
  if (error || !movie) return <main className={styles.state} aria-labelledby="tmdb-preview-error"><div ref={errorCard} className={styles.stateCard} role="alert">
    <h1 id="tmdb-preview-error">{t(error?.missing ? "tmdbPreviewMissing" : "tmdbPreviewError")}</h1>
    {error?.rewindMovieId && <Link className={styles.primary} data-rewind-film-link to={path(`/films/${error.rewindMovieId}`)} state={{ catalogSearch: catalogQuery }}>{t("tmdbOpenInRewind")}</Link>}
    {validId && <RetryButton label={t("retry")} onClick={retryPreview} />}
    <Link to={backTarget} state={backState}>{backLabel}</Link>
  </div></main>;

  const title = movie.title.trim() || t("untitledFilm");
  const backdrop = safeHttpUrl(movie.backdropUrl);
  const poster = safeHttpUrl(movie.posterUrl);
  const trailer = safeHttpUrl(movie.trailerUrl);
  const imdbUrl = imdbRatingsUrl(movie.imdbId);
  const returnTo = `${location.pathname}${location.search}${location.hash}`;
  const sharePreview = async () => {
    if (shareInProgress.current) return;
    shareInProgress.current = true;
    setShareFeedback(undefined);
    try {
      const { hostname, origin, pathname } = window.location;
      const cloudflareHost = "rewind-site-preview.pages.dev";
      const mirror = hostname === "anton5267.github.io" && pathname.startsWith("/rewind-letterboxd/");
      const preview = hostname.endsWith(`.${cloudflareHost}`);
      const base = mirror || preview ? `https://${cloudflareHost}/` : new URL(import.meta.env.BASE_URL, origin);
      const url = new URL(`${lang}/films/tmdb/${movie.tmdbId}/`, base).href;
      const result = await shareLink(title, url);
      if (result === "copied" || result === "failed") setShareFeedback({ routeKey: location.key, result });
    } finally {
      shareInProgress.current = false;
    }
  };

  return <main className={styles.page} aria-labelledby="tmdb-preview-title" data-document-description={movie.overview?.trim() || `${title} · ${t("tmdbPreviewLabel")}`}>
    <div className={styles.shell}>
      <Link className={styles.back} to={backTarget} state={backState}>← {backLabel}</Link>
      <article className={styles.hero}>
        {backdrop && <div className={styles.backdrop} style={{
          "--backdrop-desktop": `url("${getTmdbPreviewBackdrop(backdrop, 1280)}")`,
          "--backdrop-mobile": `url("${getTmdbPreviewBackdrop(backdrop, 780)}")`,
        } as CSSProperties} aria-hidden="true" />}
        <div className={styles.content}>
          <div className={styles.posterWrap}>
            <ResilientImage className={styles.poster} src={poster} alt={`${t("poster")}: ${title}`} fallback={<span className={styles.posterFallback}>{title.slice(0, 1)}</span>} />
          </div>
          <div className={styles.details}>
            <div className={styles.summary}>
              <p className={styles.eyebrow}>TMDB · {t("tmdbPreviewLabel")}</p>
              <h1 id="tmdb-preview-title" ref={titleRef} tabIndex={-1}>{title}</h1>
              <p className={styles.meta}>{formatMovieYear(movie.releaseDate, t("unknownYear"))}{movie.runtime ? ` · ${formatMovieDuration(movie.runtime, lang)}` : ""}{movie.voteAverage && movie.voteAverage > 0 ? ` · ★ ${movie.voteAverage.toFixed(1)}` : ""}</p>
            </div>
            {movie.genres.length > 0 && <ul className={styles.genres}>{movie.genres.map(genre => <li key={genre.tmdbId}>{localizeGenreName(genre.name, lang)}</li>)}</ul>}
            {movie.overview?.trim() && <p className={styles.overview}>{movie.overview}</p>}
            <div className={styles.actions}>
              {isAuth
                ? <button className={styles.primary} type="button" disabled={!ready} aria-disabled={importing} aria-busy={importing} onClick={() => void addToWatchlist(movie.tmdbId, catalogQuery, { replace: true, filmResultOrigin })}>{importing ? t("loading") : t("tmdbAddToWatchlist")}</button>
                : <Link className={styles.primary} to={path("/login")} state={{ returnTo, cancelTo: returnTo }}>{t("loginToAddFilm")}</Link>}
              {trailer && <a className={styles.secondary} href={trailer} target="_blank" rel="noreferrer">{t("watchTrailer")}</a>}
              <button className={styles.secondary} type="button" onClick={() => void sharePreview()}>{t("share")}</button>
              <a className={styles.secondary} href={`https://www.themoviedb.org/movie/${movie.tmdbId}`} target="_blank" rel="noreferrer">TMDB ↗</a>
            </div>
            <div role="status">{shareFeedback?.routeKey === location.key && <p className={shareFeedback.result === "failed" ? styles.error : styles.muted}>{t(shareFeedback.result === "copied" ? "linkCopied" : "shareFailed")}</p>}</div>
            {failedId === movie.tmdbId && <p className={styles.error} role="alert">{t("tmdbImportMovieError")}</p>}
          </div>
        </div>
      </article>

      <div className={styles.lower}>
        <section aria-labelledby="tmdb-cast-title" className={styles.castSection}>
          <div className={styles.castHeading}>
            <h2 id="tmdb-cast-title">{t("tmdbPreviewCast")}</h2>
            {movie.cast.length > initialCastSize && <button type="button" className={styles.secondary}
              aria-expanded={allCast} aria-controls="tmdb-cast-list" onClick={() => setAllCast(value => !value)}>
              {allCast ? t("tmdbCollapseCast") : `${t("tmdbShowCast")} (${movie.cast.length})`}
            </button>}
          </div>
          {movie.cast.some(person => Number.isSafeInteger(person.tmdbId) && person.tmdbId > 0) &&
            <p className={styles.castHint}>{t("tmdbCastHint")} <span aria-hidden="true">↗</span></p>}
          {movie.cast.length > 0 ? <ul id="tmdb-cast-list" className={styles.cast}>{(allCast ? movie.cast : movie.cast.slice(0, initialCastSize)).map(person => <li key={`${person.tmdbId}-${person.castOrder}`}>
            <PersonCredit id={person.tmdbId}>
              <ResilientImage className={styles.castPhoto} src={safeHttpUrl(person.photoUrl)} alt="" loading="lazy" fallback={<span className={styles.castFallback} aria-hidden="true">{person.name.slice(0, 1)}</span>} />
              <span className={styles.personName}>{person.name}</span>
              {person.characterName && <span className={styles.character}>{person.characterName}</span>}
            </PersonCredit>
          </li>)}</ul> : <p className={styles.muted}>{t("tmdbPreviewNoCast")}</p>}
        </section>
        <aside className={styles.credits}>
          <h2>{t("tmdbPreviewCredits")}</h2>
          <dl>{movie.directors.length > 0 && <><dt>{t("directors")}</dt><CrewCredits people={movie.directors} /></>}
            {movie.producers.length > 0 && <><dt>{t("producers")}</dt><CrewCredits people={movie.producers} /></>}
            <dt>{t("tmdbPreviewOriginalLanguage")}</dt><dd>{movie.originalLanguage?.toUpperCase() || "—"}</dd>
            <dt>{t("tmdbPreviewVotes")}</dt><dd>{movie.voteCount?.toLocaleString(lang === "uk" ? "uk-UA" : "en-US") ?? "—"}</dd>
          </dl>
          {imdbUrl && <a className={styles.secondary} href={imdbUrl} target="_blank" rel="noopener noreferrer">
            {t("ratingsOnImdb")} <span aria-hidden="true">↗</span>
          </a>}
          <p className={styles.attribution}>{t("tmdbAttribution")}</p>
        </aside>
      </div>
    </div>
  </main>;
}
