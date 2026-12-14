import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { getPersonFilmography, type FilmographyType, type PersonFilmography } from "../api/people.api";
import { getMovieDetails } from "../api/movies.api";
import ResilientImage from "../components/ResilientImage";
import RetryButton from "../components/RetryButton";
import RetryNotice from "../components/RetryNotice";
import PersonFilmographyFilters from "../components/person/PersonFilmographyFilters";
import PersonFilmographyGrid from "../components/person/PersonFilmographyGrid";
import PersonLoading from "../components/person/PersonLoading";
import RelatedPersonFilmography from "../components/person/RelatedPersonFilmography";
import PersonBiography from "../components/person/PersonBiography";
import { useFilmographyFilters } from "../components/person/useFilmographyFilters";
import { getGenres, type Genre } from "../api/search.api";
import { editorialText, useLocale } from "../i18n";
import styles from "./Person.module.css";
import filterIcon from "../assets/figma/home-person/person-filter.png";
import { setPublicCatalogMetadata } from "../utils/publicCatalogSeo";
import { getFilmDecade } from "../utils/filmDecade";
import { readFilmResultOrigin } from "../hooks/useFilmResultReturn";

const publicCatalogOnly = import.meta.env.VITE_PUBLIC_CATALOG_ONLY === "true";

export default function Person() {
  const { type, id } = useParams();
  const location = useLocation();
  const { path, t, lang } = useLocale();
  const sourceFilmId = location.state?.personFromFilmId;
  const fromFilm = typeof sourceFilmId === "number" && Number.isSafeInteger(sourceFilmId) && sourceFilmId > 0;
  const sourceFilmSearch = typeof location.state?.personFromFilmSearch === "string" ? location.state.personFromFilmSearch : "";
  const sourceFilmHash = typeof location.state?.personFromFilmHash === "string" ? location.state.personFromFilmHash : "";
  const globalSearch = typeof location.state?.globalSearch === "string" ? new URLSearchParams(location.state.globalSearch).toString() : "";
  const backPath = fromFilm
    ? { pathname: path(`/films/${sourceFilmId}`), search: sourceFilmSearch, hash: sourceFilmHash }
    : globalSearch ? `${path("/search")}?${globalSearch}`
    : publicCatalogOnly ? `/${lang}/home/` : path("/search");
  const filmSource = {
    catalogSearch: location.state?.catalogSearch, globalSearch,
    filmography: location.state?.filmography, similarFilmSource: location.state?.similarFilmSource,
    publicListSource: location.state?.publicListSource, filmResultOrigin: location.state?.filmResultOrigin,
  };
  const creditOrigin = readFilmResultOrigin(location.state?.personFromFilmCredit);
  const searchOrigin = readFilmResultOrigin(location.state?.filmResultOrigin);
  const backState = fromFilm ? { ...filmSource, restoreFilmResult: creditOrigin }
    : globalSearch && searchOrigin?.anchor === `global-search-person-${type}-${id}` ? { restoreFilmResult: searchOrigin }
    : undefined;
  const desktopBack = (fromFilm || globalSearch) ? <Link className={styles.desktopBack} to={backPath} state={backState}>
    <span aria-hidden="true">←</span> {t(fromFilm ? "personBackToFilm" : "personBackToSearch")}
  </Link> : null;
  const filmPath = (filmId: number) => publicCatalogOnly ? `/${lang}/films/${filmId}/` : path(`/films/${filmId}`);
  const personId = Number(id);
  const validPersonId = Number.isSafeInteger(personId) && personId > 0;
  const validPersonType = type === "actor" || type === "director" || type === "producer" || type === "writer";
  const filmState = (anchor: string) => ({
    filmography: {
      type, id: personId, search: location.search, hash: location.hash,
      source: {
        personFromFilmId: sourceFilmId, personFromFilmSearch: sourceFilmSearch, personFromFilmHash: sourceFilmHash,
        personFromFilmCredit: creditOrigin,
        ...filmSource,
        restoreFilmResult: { anchor },
      },
    },
  });
  const [person, setPerson] = useState<PersonFilmography | null>(null);
  const [backdropRequest, setBackdropRequest] = useState<{ personKey: string; movieId: number | null }>({ personKey: "", movieId: null });
  const [personBackdrop, setPersonBackdrop] = useState<{ personKey: string; url: string | null }>({ personKey: "", url: null });
  const { sort, genreId, decade, expanded: allFilms, setSort, setGenreId, setDecade, toggleExpanded, reset } = useFilmographyFilters();
  const [genres, setGenres] = useState<Genre[]>([]);
  const [genresLoading, setGenresLoading] = useState(true);
  const [genreError, setGenreError] = useState(false);
  const [genreRetry, setGenreRetry] = useState(0);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterButton = useRef<HTMLButtonElement>(null);
  const personHeadingRef = useRef<HTMLHeadingElement>(null);
  const filmographyHeadingRef = useRef<HTMLHeadingElement>(null);
  const focusPersonAfterRetry = useRef<{ origin: Element | null } | null>(null);
  const focusGenresAfterRetry = useRef<{ origin: Element | null } | null>(null);

  useLayoutEffect(() => {
    if (!filtersOpen) return;
    const controls = document.getElementById("person-filters");
    if (!controls) return;
    controls.querySelector("select")?.focus({ preventScroll: true });
    const bounds = controls.getBoundingClientRect();
    if (bounds.top < 0 || bounds.bottom > window.innerHeight) {
      controls.scrollIntoView({ block: "start", behavior: "instant" });
    }
  }, [filtersOpen]);

  useEffect(() => {
    focusPersonAfterRetry.current = null;
    focusGenresAfterRetry.current = null;
  }, [type, personId, lang, sort, genreId, decade]);

  useEffect(() => {
    const pending = focusPersonAfterRetry.current;
    if (!pending || loading) return;
    const frame = window.requestAnimationFrame(() => {
      if (focusPersonAfterRetry.current !== pending) return;
      focusPersonAfterRetry.current = null;
      if (document.activeElement !== document.body && document.activeElement !== pending.origin) return;
      if (error) {
        document.querySelector<HTMLButtonElement>("#person-filmography-error [data-retry-button]")?.focus();
        return;
      }
      personHeadingRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [loading, error, person]);

  useEffect(() => {
    const pending = focusGenresAfterRetry.current;
    if (!pending || genresLoading) return;
    const frame = window.requestAnimationFrame(() => {
      if (focusGenresAfterRetry.current !== pending) return;
      focusGenresAfterRetry.current = null;
      if (document.activeElement !== document.body && document.activeElement !== pending.origin) return;
      if (genreError) {
        document.querySelector<HTMLButtonElement>("#person-genres-error [data-retry-button]")?.focus();
        return;
      }
      filmographyHeadingRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [genresLoading, genreError, genres]);

  const retryPerson = () => {
    focusPersonAfterRetry.current = { origin: document.activeElement };
    setAttempt(value => value + 1);
  };
  const retryGenres = () => {
    focusGenresAfterRetry.current = { origin: document.activeElement };
    setGenreRetry(value => value + 1);
  };
  useEffect(() => {
    let current = true;
    if (!validPersonType || !validPersonId) {
      setGenres([]);
      setGenresLoading(false);
      setGenreError(false);
      return () => { current = false; };
    }
    setGenresLoading(true);
    setGenreError(false);
    getGenres()
      .then(({ data }) => { if (current) setGenres(data); })
      .catch(() => { if (current) { setGenres([]); setGenreError(true); } })
      .finally(() => { if (current) setGenresLoading(false); });
    return () => { current = false; };
  }, [lang, genreRetry, validPersonId, validPersonType]);
  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(false);
    if (!validPersonType || !validPersonId) {
      setPerson(null);
      setError(true);
      setLoading(false);
      return;
    }
    getPersonFilmography(type as FilmographyType, personId, sort, genreId, lang)
      .then(({ data }) => { if (current) setPerson(data); })
      .catch(() => { if (current) setError(true); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [type, personId, validPersonId, validPersonType, sort, genreId, lang, attempt]);
  const personMatchesRoute = person !== null
    && person.id === personId
    && person.type.toLowerCase() === type;
  const personKey = `${type}:${personId}`;
  const personFilmId = personMatchesRoute ? person.films[0]?.id ?? null : null;
  useEffect(() => {
    if (!personMatchesRoute) return;
    setBackdropRequest(current => {
      if (current.personKey === personKey && (current.movieId !== null || personFilmId === null)) return current;
      return { personKey, movieId: personFilmId };
    });
  }, [personFilmId, personKey, personMatchesRoute]);
  useEffect(() => {
    if (backdropRequest.personKey !== personKey || backdropRequest.movieId === null) return;
    let current = true;
    setPersonBackdrop({ personKey, url: null });
    getMovieDetails(backdropRequest.movieId)
      .then(({ data }) => { if (current) setPersonBackdrop({ personKey, url: data.backdropUrl }); })
      .catch(() => { if (current) setPersonBackdrop({ personKey, url: null }); });
    return () => { current = false; };
  }, [backdropRequest, personKey]);
  const personBackdropUrl = personBackdrop.personKey === personKey ? personBackdrop.url : null;
  const personName = person && personMatchesRoute ? editorialText(person.name, t("unknownPerson")) : t("filmography");
  useEffect(() => {
    if (!publicCatalogOnly) return;
    const role = type === "director"
      ? (lang === "uk" ? "режисера" : "director")
      : type === "producer"
      ? (lang === "uk" ? "продюсера" : "producer")
      : type === "writer"
      ? (lang === "uk" ? "сценариста" : "writer")
      : (lang === "uk" ? "актора" : "actor");
    setPublicCatalogMetadata({
      language: lang,
      title: personName,
      description: lang === "uk"
        ? `Фільмографія ${role} ${personName} у публічному каталозі REWIND.`
        : `${personName}'s ${role} filmography in the public REWIND catalogue.`,
      imageUrl: person && personMatchesRoute ? person.photoUrl : null,
    });
  }, [lang, location.pathname, person?.photoUrl, personMatchesRoute, personName, type]);
  if (!person || !personMatchesRoute) return <main className={`${styles.page} ${error ? styles.statePage : ""} ${type === "director" ? styles.directorPage : ""}`} aria-labelledby="person-title" aria-busy={loading && !error}>
    {desktopBack}
    <div className={styles.stateBack}><Link className={styles.mobileBack} to={backPath} state={backState} aria-label={t(fromFilm ? "back" : "search")}><img src="/images/help-icon-back.png" alt="" /></Link></div>
    <h1 id="person-title" className={error ? styles.stateTitle : "srOnly"} ref={personHeadingRef} tabIndex={-1}>{t("filmography")}</h1>
    {error ? <p id="person-filmography-error" className={styles.error} role="alert">{!validPersonType || !validPersonId ? t("invalidPersonId") : t("loadPersonError")} {validPersonType && validPersonId && <RetryButton label={t("retry")} busy={loading} onClick={retryPerson} />}</p> : <PersonLoading identity />}
  </main>;

  const relatedPeople = person.relatedPeople ?? [];
  const roleLabels = { ACTOR: t("personActorRole"), DIRECTOR: t("personDirectorRole"), PRODUCER: t("personProducerRole"), WRITER: t("personWriterRole") };
  const sectionTitles = { ACTOR: t("filmsStarring"), DIRECTOR: t("filmsDirected"), PRODUCER: t("filmsProduced"), WRITER: t("filmsWritten") };
  const personRoleOrder: PersonFilmography["type"][] = person.type === "DIRECTOR"
    ? ["WRITER", "PRODUCER", "DIRECTOR", "ACTOR"]
    : ["ACTOR", "DIRECTOR", "PRODUCER", "WRITER"];
  const hasProducerCredit = person.careerJobs?.some(job => job.trim().toLowerCase() === "producer") ?? false;
  const personRoles = new Set<PersonFilmography["type"]>([
    person.type,
    ...relatedPeople.map(related => related.type),
    ...(hasProducerCredit ? ["PRODUCER" as const] : []),
  ]);
  const hasExecutiveProducerCredit = person.careerJobs?.some(job => job.trim().toLowerCase() === "executive producer") ?? false;
  const personTypeLabel = [
    ...personRoleOrder.filter(role => personRoles.has(role)).map(role => roleLabels[role]),
    ...(hasExecutiveProducerCredit ? [t("personExecutiveRole")] : []),
  ].join(" | ");
  const filmSectionTitle = sectionTitles[person.type];
  const relatedSectionIds = relatedPeople.map(related => `person-${related.type.toLowerCase()}-${related.id}`);
  const films = decade === ""
    ? person.films
    : person.films.filter(film => getFilmDecade(film.releaseDate) === Number(decade));
  const compactDirectorFilmography = type === "director" && !loading && !error && films.length > 0 && films.length <= 12;

  return <main className={`${styles.page} ${type === "director" ? styles.directorPage : ""}`} aria-labelledby="person-title" aria-busy={loading || genresLoading} onKeyDown={event => {
    if (event.key !== "Escape" || !filtersOpen) return;
    event.preventDefault();
    setFiltersOpen(false);
    filterButton.current?.focus({ preventScroll: true });
    filterButton.current?.scrollIntoView({ block: "center", behavior: "instant" });
  }}>
    <section className={`${styles.hero} ${person.biography?.trim() ? styles.heroWithBiography : ""}`}>
      {personBackdropUrl ? <ResilientImage className={styles.heroBackdrop} src={personBackdropUrl} alt="" aria-hidden="true" loading="eager" fallback={null} /> : null}
      {desktopBack}
      <div className={styles.mobileToolbar}>
        <Link className={styles.mobileBack} to={backPath} state={backState} aria-label={t(fromFilm ? "back" : "search")}><img src="/images/help-icon-back.png" alt="" /></Link>
        <span>{t("filmography")}</span>
        <button ref={filterButton} className={styles.mobileSearch} type="button" aria-label={t("filters")} aria-expanded={filtersOpen} aria-controls={["person-filters", ...relatedSectionIds.map(id => `${id}-filters`)].join(" ")} onClick={event => {
          event.currentTarget.focus({ preventScroll: true });
          setFiltersOpen(value => !value);
        }}><img src={filterIcon} alt="" /></button>
      </div>
      <div className={styles.heroIdentity}>
        <ResilientImage className={styles.avatar} src={person.photoUrl} alt={personName} fallback={<div className={styles.avatarFallback} aria-hidden="true">{personName.slice(0, 1).toUpperCase()}</div>} />
        <div className={styles.heroCopy}>
          <p className={styles.eyebrow} data-testid="person-role-summary">{personTypeLabel}</p>
          <h1 id="person-title" ref={personHeadingRef} tabIndex={-1}>{personName}</h1>
          <p className={styles.heroMeta}>{t("filmography")}</p>
        </div>
        <PersonBiography key={`${person.type}:${person.id}:${lang}`} text={person.biography} language={person.biographyLanguage} />
      </div>
    </section>

    <section className={`${styles.content} ${compactDirectorFilmography ? styles.compactFilmography : ""}`} aria-labelledby="filmography-title" aria-busy={loading || genresLoading}>
      {error && <RetryNotice id="person-filmography-error" className={styles.error} message={t("loadPersonError")} retryLabel={t("retry")} onRetry={retryPerson} />}
      {genreError && <RetryNotice id="person-genres-error" className={styles.error} message={t("loadGenresError")} retryLabel={t("retry")} onRetry={retryGenres} />}
      <div className={styles.filmographyHeader}>
      <div className={styles.sectionHeading}><h2 id="filmography-title" ref={filmographyHeadingRef} tabIndex={-1}>{filmSectionTitle}</h2></div>
      <PersonFilmographyFilters films={person.films} genres={genres} genresUnavailable={genresLoading || genreError}
        open={filtersOpen} sort={sort} genreId={genreId} decade={decade}
        onSortChange={setSort} onGenreChange={setGenreId} onDecadeChange={setDecade} />
      </div>
      {loading ? <PersonLoading /> : !error && (films.length === 0 ? <div className={styles.empty}><p>{t("noFilms")}</p>{(genreId || decade) && <button type="button" onClick={() => { reset(); filmographyHeadingRef.current?.focus(); }}>{t("personResetFilters")}</button>}</div> : <PersonFilmographyGrid id="person-films" films={films} expanded={allFilms} filmPath={filmPath} filmState={filmState} />)}
      {!loading && !error && films.length > 12 && <button type="button" className={styles.expandFilms} aria-expanded={allFilms} aria-controls="person-films" onClick={() => { toggleExpanded(); if (allFilms) filmographyHeadingRef.current?.focus(); }}>{t(allFilms ? "personShowFewerFilms" : "personShowAllFilms")}</button>}
    </section>
    {relatedPeople.map((related, index) => <RelatedPersonFilmography key={relatedSectionIds[index]} id={relatedSectionIds[index]} person={related}
      title={sectionTitles[related.type]} genres={genres} genresUnavailable={genresLoading || genreError} filtersOpen={filtersOpen} filmPath={filmPath} filmState={filmState} />)}
  </main>;
}
