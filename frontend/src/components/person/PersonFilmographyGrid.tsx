import { Link } from "react-router-dom";
import type { PersonFilmography } from "../../api/people.api";
import { editorialText, formatMovieYear, useLocale, type TranslationKey } from "../../i18n";
import ResilientImage from "../ResilientImage";
import { useFilmResultReturn } from "../../hooks/useFilmResultReturn";
import styles from "../../pages/Person.module.css";

const crewJobLabels = new Map<string, TranslationKey>([
  ["director", "personDirectorRole"],
  ["producer", "personProducerRole"],
  ["executive producer", "personExecutiveRole"],
  ["writer", "personWriterRole"],
  ["screenplay", "personScreenplayCredit"],
  ["songs", "personSongsCredit"],
]);

interface Props {
  id: string;
  films: PersonFilmography["films"];
  expanded: boolean;
  filmPath(id: number): string;
  filmState(anchor: string): object;
}

export default function PersonFilmographyGrid(
  { id, films, expanded, filmPath, filmState }: Props,
) {
  const { t, lang } = useLocale();
  const anchorPrefix = `filmography-result-${id}-`;
  const { rememberResult } = useFilmResultReturn(true, anchorPrefix);
  const visibleFilms = expanded ? films : films.slice(0, 12);
  return (
    <div id={id} className={styles.grid}>
      {visibleFilms.map((film) => {
        const anchor = `${anchorPrefix}${film.id}`;
        const title = editorialText(film.title, t("untitledFilm"));
        const crewCredits = film.crewCredits?.map(({ job }) => {
          const label = lang === "uk" ? crewJobLabels.get(job.trim().toLowerCase()) : undefined;
          return label ? t(label) : job;
        }).join(", ");
        const details = [formatMovieYear(film.releaseDate, t("unknownYear")), film.characterName?.trim(), crewCredits];
        const rating = film.rating?.toLocaleString(lang);
        const accessibleDetails = [...details, rating && `${t("rating")}: ${rating}`].filter(Boolean).join(" · ");
        return (
          <article className={styles.filmCard} key={film.id}>
            <Link
              id={anchor}
              to={filmPath(film.id)}
              state={filmState(anchor)}
              onClick={rememberResult({ anchor })}
              aria-label={accessibleDetails ? `${title} — ${accessibleDetails}` : title}
            >
              <ResilientImage
                className={styles.poster}
                src={film.photoUrl}
                alt={`${t("poster")} ${title}`}
                fallback={
                  <div className={styles.posterFallback} aria-hidden="true">
                    {title.slice(0, 1).toUpperCase()}
                  </div>
                }
              />
              <div className={styles.filmInfo}>
                <h3 className={styles.filmTitle}>{title}</h3>
                <p className={styles.filmMeta}>
                  {[...details, rating && `★ ${rating}`].filter(Boolean).join(" · ")}
                </p>
              </div>
            </Link>
          </article>
        );
      })}
    </div>
  );
}
