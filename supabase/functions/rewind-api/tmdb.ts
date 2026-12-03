export interface TmdbPerson { tmdbId: number; name: string; photoUrl: string | null }
export interface TmdbCast extends TmdbPerson { characterName: string | null; castOrder: number | null }
export interface TmdbCrewCredit extends TmdbPerson { department: string; job: string }
export interface TmdbGenre { tmdbId: number; name: string }
export interface TmdbMovieCandidate {
  tmdbId: number; title: string; releaseDate: string | null; overview: string | null; posterUrl: string | null; voteAverage?: number | null;
}
export interface TmdbMovieCandidatePage {
  content: TmdbMovieCandidate[];
  page: number;
  totalPages: number;
  totalResults: number;
}
export interface TmdbMovie {
  tmdbId: number; imdbId: string | null; originalLanguage: string | null; title: string; runtime: number | null; releaseDate: string | null;
  overview: string | null; posterUrl: string | null; backdropUrl: string | null; trailerUrl: string | null;
  voteAverage: number | null; voteCount: number | null; genres: TmdbGenre[]; cast: TmdbCast[];
  directors: TmdbPerson[]; producers: TmdbPerson[]; similarTmdbIds: number[];
  crewCredits?: TmdbCrewCredit[];
}
export class TmdbError extends Error {
  constructor(readonly status: number, message: string, readonly providerStatus: number | null = null) { super(message); }
}

const API_URL = "https://api.themoviedb.org/3";
const IMAGE_URL = "https://image.tmdb.org/t/p/";
const TMDB_PROVIDER_PAGE_SIZE = 20;
const REWIND_CATALOG_PAGE_SIZE = 8;
const TMDB_MAX_PROVIDER_PAGE = 500;
const REWIND_MAX_CATALOG_PAGE = TMDB_MAX_PROVIDER_PAGE * TMDB_PROVIDER_PAGE_SIZE / REWIND_CATALOG_PAGE_SIZE;
const text = (v: unknown): string | null => typeof v === "string" ? v : null;
const number = (v: unknown): number | null => typeof v === "number" && Number.isFinite(v) ? v : null;
const records = (v: unknown): Record<string, unknown>[] => Array.isArray(v)
  ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === "object") : [];
function image(path: unknown, size: string): string | null {
  const value = text(path);
  return value && value.startsWith("/") ? `${IMAGE_URL}${size}${value}` : null;
}
function person(value: Record<string, unknown>): TmdbPerson | null {
  const tmdbId = number(value.id), name = text(value.name)?.trim();
  return tmdbId !== null && Number.isSafeInteger(tmdbId) && tmdbId > 0 && name
    ? { tmdbId, name, photoUrl: image(value.profile_path, "w185") }
    : null;
}

export function mapTmdbMovie(value: unknown, requestedId?: number): TmdbMovie {
  if (!value || typeof value !== "object") throw new TmdbError(502, "TMDB returned an empty movie");
  const body = value as Record<string, unknown>;
  const tmdbId = number(body.id) ?? requestedId;
  const title = text(body.title)?.trim();
  if (!tmdbId || !title) throw new TmdbError(502, "TMDB returned an invalid movie");
  const credits = (body.credits && typeof body.credits === "object" ? body.credits : {}) as Record<string, unknown>;
  const genres = records(body.genres).flatMap((g) => {
    const id = number(g.id), name = text(g.name)?.trim();
    return id && name ? [{ tmdbId: id, name }] : [];
  });
  const cast = records(credits.cast).flatMap((entry) => {
    const p = person(entry);
    return p ? [{ ...p, characterName: text(entry.character)?.slice(0, 150) ?? null, castOrder: number(entry.order) }]: [];
  }).slice(0, 20);
  const directorMap = new Map<number, TmdbPerson>(), producerMap = new Map<number, TmdbPerson>();
  const crewCreditMap = new Map<string, TmdbCrewCredit>();
  for (const entry of records(credits.crew)) {
    const p = person(entry); if (!p) continue;
    const rawJob = text(entry.job)?.trim();
    const rawDepartment = text(entry.department)?.trim();
    const job = (rawJob ?? "").toLowerCase();
    if (rawJob) {
      const credit: TmdbCrewCredit = {
        ...p,
        department: rawDepartment ?? "",
        job: rawJob,
      };
      const key = `${p.tmdbId}:${credit.department.toLowerCase()}:${credit.job.toLowerCase()}`;
      if (!crewCreditMap.has(key)) crewCreditMap.set(key, credit);
    }
    if (job === "director") directorMap.set(p.tmdbId, p);
    if (job.includes("producer") && !producerMap.has(p.tmdbId)) producerMap.set(p.tmdbId, p);
  }
  const videos = (body.videos && typeof body.videos === "object" ? body.videos : {}) as Record<string, unknown>;
  const trailerUrl = selectTrailerUrl(videos.results);
  const similar = (body.similar && typeof body.similar === "object" ? body.similar : {}) as Record<string, unknown>;
  const similarTmdbIds = [...new Set(records(similar.results).map((x) => number(x.id)).filter((x): x is number => !!x && x !== tmdbId))].slice(0, 20);
  const external = (body.external_ids && typeof body.external_ids === "object" ? body.external_ids : {}) as Record<string, unknown>;
  return {
    tmdbId, imdbId: text(external.imdb_id), originalLanguage: text(body.original_language)?.trim().toLowerCase().match(/^[a-z]{2}$/)?.[0] ?? null,
    title, runtime: number(body.runtime),
    releaseDate: text(body.release_date), overview: text(body.overview), posterUrl: image(body.poster_path, "w500"),
    backdropUrl: image(body.backdrop_path, "original"), trailerUrl, voteAverage: number(body.vote_average),
    voteCount: number(body.vote_count), genres, cast, directors: [...directorMap.values()], producers: [...producerMap.values()],
    crewCredits: [...crewCreditMap.values()], similarTmdbIds,
  };
}

function selectTrailerUrl(results: unknown): string | null {
  let trailerUrl: string | null = null;
  for (const video of records(results)) {
    if (text(video.site)?.toLowerCase() !== "youtube" || text(video.type)?.toLowerCase() !== "trailer") continue;
    const key = text(video.key)?.trim();
    if (!key) continue;
    trailerUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(key)}`;
    if (video.official === true) break;
  }
  return trailerUrl;
}

export async function apiGet(path: string, params: Record<string, string>, apiKey: string, fetcher: typeof fetch, baseUrl = API_URL): Promise<Record<string, unknown>> {
  const url = new URL(`${baseUrl.replace(/\/$/, "")}${path}`);
  url.searchParams.set("api_key", apiKey);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  let response: Response;
  try { response = await fetcher(url, { headers: { Accept: "application/json" } }); }
  catch { throw new TmdbError(502, "TMDB request failed"); }
  if (response.status === 404) throw new TmdbError(404, "TMDB movie not found", response.status);
  if (response.status === 429) throw new TmdbError(429, "TMDB rate limit reached", response.status);
  if (!response.ok) throw new TmdbError(502, "TMDB request failed", response.status);
  try {
    const body: unknown = await response.json();
    if (!body || typeof body !== "object") throw new Error();
    return body as Record<string, unknown>;
  } catch { throw new TmdbError(502, "TMDB returned invalid data"); }
}

export async function fetchTmdbMovie(
  id: number,
  apiKey: string | undefined,
  fetcher: typeof fetch = fetch,
  baseUrl = API_URL,
  language: "uk" | "en" = "en",
): Promise<TmdbMovie> {
  if (!apiKey?.trim()) throw new TmdbError(503, "TMDB integration is disabled");
  const body = await apiGet(`/movie/${id}`, { language: language === "uk" ? "uk-UA" : "en-US", append_to_response: "credits,videos,similar,external_ids" }, apiKey, fetcher, baseUrl);
  const movie = mapTmdbMovie(body, id);
  if (language === "uk" && movie.trailerUrl === null) {
    try {
      const videos = await apiGet(`/movie/${id}/videos`, { language: "en-US" }, apiKey, fetcher, baseUrl);
      movie.trailerUrl = selectTrailerUrl(videos.results);
    } catch (error) {
      if (!(error instanceof TmdbError)) throw error;
      // An unavailable trailer must not prevent the localized film from loading.
    }
  }
  return movie;
}
export async function searchTmdbMoviePage(
  query: string,
  year: number | null,
  apiKey: string | undefined,
  fetcher: typeof fetch = fetch,
  baseUrl = API_URL,
  page = 1,
  language: "uk" | "en" = "en",
): Promise<TmdbMovieCandidatePage> {
  const normalized = query.trim();
  if (normalized.length < 2 || normalized.length > 120) throw new TmdbError(400, "Invalid movie search");
  if (!Number.isInteger(page) || page < 1 || page > REWIND_MAX_CATALOG_PAGE) throw new TmdbError(400, "Invalid movie search page");
  if (!apiKey?.trim()) throw new TmdbError(503, "TMDB integration is disabled");
  const params: Record<string, string> = { language: language === "uk" ? "uk-UA" : "en-US", query: normalized, include_adult: "false" };
  if (year !== null) params.primary_release_year = String(year);
  const result = await fetchTmdbCandidateWindow("/search/movie", params, page, apiKey, fetcher, baseUrl);
  const seen = new Set<number>();
  const content = result.entries.flatMap((entry) => {
    const tmdbId = number(entry.id), title = text(entry.title)?.trim();
    if (!tmdbId || !title || seen.has(tmdbId)) return [];
    seen.add(tmdbId);
    return [{ tmdbId, title, releaseDate: text(entry.release_date), overview: text(entry.overview), posterUrl: image(entry.poster_path, "w185") }];
  }).slice(0, REWIND_CATALOG_PAGE_SIZE);
  return {
    content,
    page,
    totalPages: result.totalPages,
    totalResults: result.totalResults,
  };
}
export async function searchTmdbMovies(query: string, year: number | null, apiKey: string | undefined, fetcher: typeof fetch = fetch, baseUrl = API_URL): Promise<TmdbMovieCandidate[]> {
  return (await searchTmdbMoviePage(query, year, apiKey, fetcher, baseUrl)).content;
}

export async function discoverTmdbMoviePage(
  input: { page: number; year: number | null; genreId: number | null; minRating: number | null; language: "uk" | "en" },
  apiKey: string | undefined,
  fetcher: typeof fetch = fetch,
  baseUrl = API_URL,
): Promise<TmdbMovieCandidatePage> {
  const validPage = Number.isInteger(input.page) && input.page >= 1 && input.page <= REWIND_MAX_CATALOG_PAGE;
  const validYear = input.year === null || (Number.isInteger(input.year) && input.year >= 1888 && input.year <= 2100);
  const validGenre = input.genreId === null || (Number.isSafeInteger(input.genreId) && input.genreId > 0);
  const validRating = input.minRating === null || (Number.isFinite(input.minRating) && input.minRating >= 0 && input.minRating <= 10);
  if (!validPage || !validYear || !validGenre || !validRating || (input.language !== "uk" && input.language !== "en")) {
    throw new TmdbError(400, "Invalid movie discovery");
  }
  if (!apiKey?.trim()) throw new TmdbError(503, "TMDB integration is disabled");
  const params: Record<string, string> = {
    language: input.language === "uk" ? "uk-UA" : "en-US",
    sort_by: "popularity.desc",
    include_adult: "false",
  };
  if (input.year !== null) params.primary_release_year = String(input.year);
  if (input.genreId !== null) params.with_genres = String(input.genreId);
  if (input.minRating !== null) params["vote_average.gte"] = String(input.minRating);
  const result = await fetchTmdbCandidateWindow("/discover/movie", params, input.page, apiKey, fetcher, baseUrl);
  const seen = new Set<number>();
  const content = result.entries.flatMap((entry) => {
    const tmdbId = number(entry.id), title = text(entry.title)?.trim();
    if (!tmdbId || !Number.isSafeInteger(tmdbId) || tmdbId < 1 || !title || seen.has(tmdbId)) return [];
    seen.add(tmdbId);
    return [{
      tmdbId, title, releaseDate: text(entry.release_date), overview: text(entry.overview),
      posterUrl: image(entry.poster_path, "w185"), voteAverage: number(entry.vote_average),
    }];
  }).slice(0, REWIND_CATALOG_PAGE_SIZE);
  return {
    content,
    page: input.page,
    totalPages: result.totalPages,
    totalResults: result.totalResults,
  };
}

async function fetchTmdbCandidateWindow(
  path: string,
  baseParams: Record<string, string>,
  appPage: number,
  apiKey: string,
  fetcher: typeof fetch,
  baseUrl: string,
): Promise<{ entries: Record<string, unknown>[]; totalPages: number; totalResults: number }> {
  const start = (appPage - 1) * REWIND_CATALOG_PAGE_SIZE;
  const providerPage = Math.floor(start / TMDB_PROVIDER_PAGE_SIZE) + 1;
  const providerOffset = start % TMDB_PROVIDER_PAGE_SIZE;
  const params = (page: number) => ({ ...baseParams, page: String(page) });
  const first = await apiGet(path, params(providerPage), apiKey, fetcher, baseUrl);
  if (!Array.isArray(first.results)) throw new TmdbError(502, "TMDB returned invalid movie results");
  const providerPages = Math.max(1, Math.min(number(first.total_pages) ?? providerPage, TMDB_MAX_PROVIDER_PAGE));
  const entries = records(first.results).slice(providerOffset, providerOffset + REWIND_CATALOG_PAGE_SIZE);
  if (records(first.results).length === TMDB_PROVIDER_PAGE_SIZE && entries.length < REWIND_CATALOG_PAGE_SIZE && providerOffset + REWIND_CATALOG_PAGE_SIZE > records(first.results).length
    && providerPage < providerPages) {
    const next = await apiGet(path, params(providerPage + 1), apiKey, fetcher, baseUrl);
    if (!Array.isArray(next.results)) throw new TmdbError(502, "TMDB returned invalid movie results");
    const needed = REWIND_CATALOG_PAGE_SIZE - entries.length;
    entries.push(...records(next.results).slice(0, needed));
  }
  const providerResults = Math.max(0, number(first.total_results) ?? providerPages * TMDB_PROVIDER_PAGE_SIZE);
  const reachableResults = Math.min(providerResults, providerPages * TMDB_PROVIDER_PAGE_SIZE);
  return {
    entries,
    totalPages: Math.max(1, Math.min(Math.ceil(reachableResults / REWIND_CATALOG_PAGE_SIZE), REWIND_MAX_CATALOG_PAGE)),
    totalResults: reachableResults,
  };
}

export async function findTmdbMoviesByImdbId(imdbId: string, apiKey: string | undefined, fetcher: typeof fetch = fetch, baseUrl = API_URL): Promise<TmdbMovieCandidate[]> {
  const normalized = imdbId.trim();
  if (!/^tt\d{5,12}$/.test(normalized)) throw new TmdbError(400, "Invalid IMDb ID");
  if (!apiKey?.trim()) throw new TmdbError(503, "TMDB integration is disabled");
  const body = await apiGet(`/find/${normalized}`, { external_source: "imdb_id", language: "en-US" }, apiKey, fetcher, baseUrl);
  if (!Array.isArray(body.movie_results)) throw new TmdbError(502, "TMDB returned invalid find results");
  return records(body.movie_results).flatMap((entry) => {
    const tmdbId = number(entry.id), title = text(entry.title)?.trim();
    if (!tmdbId || !title) return [];
    return [{ tmdbId, title, releaseDate: text(entry.release_date), overview: text(entry.overview), posterUrl: image(entry.poster_path, "w185") }];
  }).slice(0, 8);
}
export async function searchTmdbMovieCandidates(input: { imdbId: string | null; title: string; year: number | null }, apiKey: string | undefined, fetcher: typeof fetch = fetch, baseUrl = API_URL): Promise<TmdbMovieCandidate[]> {
  const imdbId = input.imdbId?.trim() ?? "";
  if (/^tt\d{5,12}$/.test(imdbId)) {
    const exactMatches = await findTmdbMoviesByImdbId(imdbId, apiKey, fetcher, baseUrl);
    if (exactMatches.length > 0) return exactMatches;
  }
  return await searchTmdbMovies(input.title, input.year, apiKey, fetcher, baseUrl);
}
export interface TmdbDiscovery { page: number; totalPages: number; totalResults: number; tmdbIds: number[] }
export async function discoverTmdbMovies(input: { page: number; year: number | null; genreId: number | null; minRating: number | null; limit: number }, apiKey: string | undefined, fetcher: typeof fetch = fetch, baseUrl = API_URL): Promise<TmdbDiscovery> {
  if (!apiKey?.trim()) throw new TmdbError(503, "TMDB integration is disabled");
  const params: Record<string, string> = { language: "en-US", page: String(input.page), sort_by: "popularity.desc", include_adult: "false" };
  if (input.year !== null) params.primary_release_year = String(input.year);
  if (input.genreId !== null) params.with_genres = String(input.genreId);
  if (input.minRating !== null) params["vote_average.gte"] = String(input.minRating);
  const body = await apiGet("/discover/movie", params, apiKey, fetcher, baseUrl);
  if (!Array.isArray(body.results)) throw new TmdbError(502, "TMDB returned an empty discovery page");
  const tmdbIds = [...new Set(records(body.results).map((x) => number(x.id)).filter((x): x is number => !!x))].slice(0, input.limit);
  return { page: input.page, totalPages: number(body.total_pages) ?? input.page, totalResults: number(body.total_results) ?? tmdbIds.length, tmdbIds };
}
