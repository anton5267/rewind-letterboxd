import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { discoverTmdbMovies, type TmdbMovieCandidate } from "../api/movies.api";
import { useFilmResultReturn } from "../hooks/useFilmResultReturn";
import ResilientImage from "./ResilientImage";
import RetryNotice from "./RetryNotice";
import { formatMovieYear, useLocale } from "../i18n";
import styles from "./TmdbFeaturedFallback.module.css";

export default function TmdbFeaturedFallback({ discoveryReturn }: {
  discoveryReturn: { publicListsSearch: string; publicListsHash: string; publicListsSearchOrigin: string };
}) {
  const { path, t, lang } = useLocale();
  const [movies, setMovies] = useState<TmdbMovieCandidate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [responseLanguage, setResponseLanguage] = useState<"uk" | "en" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const sectionRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const retryFocusPending = useRef(false);

  useEffect(() => {
    let current = true;
    setMovies([]);
    setLoading(true);
    setError(false);
    setResponseLanguage(null);

    discoverTmdbMovies({ page: 1, language: lang })
      .then(({ data }) => { if (current) { setMovies(data.content.slice(0, 20)); setResponseLanguage(lang); } })
      .catch(() => { if (current) { setError(true); setResponseLanguage(lang); } })
      .finally(() => { if (current) setLoading(false); });

    return () => { current = false; };
  }, [lang, attempt]);

  const isCurrentResponse = responseLanguage === lang;
  const isLoading = loading || !isCurrentResponse;
  const hasError = error && isCurrentResponse;
  const { resultLink } = useFilmResultReturn(!isLoading && !hasError, "tmdb-featured-");

  useEffect(() => {
    if (isLoading || !retryFocusPending.current) return;
    const frame = window.requestAnimationFrame(() => {
      retryFocusPending.current = false;
      if (hasError) sectionRef.current?.querySelector<HTMLButtonElement>("[data-retry-button]")?.focus();
      else titleRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [hasError, isLoading]);

  return <section ref={sectionRef} className={styles.section} aria-labelledby="tmdb-featured-fallback-title" aria-busy={isLoading}>
    <div className={styles.heading}>
      <div>
        <p className={styles.eyebrow}>TMDB</p>
        <h2 ref={titleRef} id="tmdb-featured-fallback-title" tabIndex={-1}>{t("tmdbFeaturedFallbackTitle")}</h2>
        <p className={styles.intro}>{t("tmdbFeaturedFallbackIntro")}</p>
      </div>
      <Link className={styles.explore} to={path("/films")}>{t("tmdbDiscoverOpen")}</Link>
    </div>

    {isLoading && <div className={styles.grid} role="status" aria-label={t("loading")}>
      {Array.from({ length: 10 }, (_, index) => <div className={styles.skeleton} key={index} />)}
    </div>}
    {hasError && <RetryNotice className={styles.error} message={t("tmdbDiscoverError")} retryLabel={t("retry")} onRetry={() => {
      retryFocusPending.current = true;
      setAttempt(value => value + 1);
    }} />}
    {!isLoading && !hasError && movies.length === 0 && <p className={styles.empty} role="status">{t("tmdbFeaturedFallbackEmpty")}</p>}
    {!isLoading && !hasError && movies.length > 0 && <ul className={styles.grid}>
      {movies.map(movie => {
        const title = movie.title.trim() || t("untitledFilm");
        // Use the static catalogue URL so reloads preserve the collection return state.
        const previewHref = `${path("/films/")}?tmdb=${movie.tmdbId}`;
        const detailLink = (control: "poster" | "title" | "preview") => {
          const anchor = `tmdb-featured-${control}-${movie.tmdbId}`;
          return { id: anchor, to: previewHref, ...resultLink({ anchor }, discoveryReturn) };
        };
        return <li className={styles.movie} key={movie.tmdbId}>
          <Link className={styles.posterLink} {...detailLink("poster")} aria-label={`${title} · TMDB`}>
            <ResilientImage className={styles.poster} src={movie.posterUrl} alt="" fallback={<span className={styles.posterFallback} aria-hidden="true">{title.slice(0, 1)}</span>} />
          </Link>
          <h3><Link {...detailLink("title")}>{title}</Link></h3>
          <p className={styles.meta}>{formatMovieYear(movie.releaseDate, t("unknownYear"))}{movie.voteAverage != null && movie.voteAverage > 0 ? ` · ★ ${movie.voteAverage.toFixed(1)}` : ""}</p>
          <Link className={styles.searchLink} {...detailLink("preview")}>{t("tmdbFeaturedSearchFilm")}</Link>
        </li>;
      })}
    </ul>}
    <p className={styles.attribution}>{t("tmdbAttribution")}</p>
  </section>;
}
