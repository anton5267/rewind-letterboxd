import { discoverTmdbMoviePage, discoverTmdbMovies, fetchTmdbMovie, findTmdbMoviesByImdbId, mapTmdbMovie, searchTmdbMovieCandidates, searchTmdbMoviePage, searchTmdbMovies, TmdbError } from "./tmdb.ts";
function assertEquals(actual: unknown, expected: unknown) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(`Expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}
const jsonResponse = (value: unknown): Promise<Response> => Promise.resolve(Response.json(value));
async function assertTmdbError(run: () => Promise<unknown>, message: string) {
  try { await run(); } catch (error) {
    if (error instanceof TmdbError && error.message.includes(message)) return;
    throw error;
  }
  throw new Error(`Expected TMDB error containing ${message}`);
}

Deno.test("TMDB mapper keeps image, credit, trailer, rating, and similar contracts", () => {
  const movie = mapTmdbMovie({
    id: 20, title: "Film", original_language: "JA", release_date: "2024-01-02", runtime: 123, overview: "Plot",
    poster_path: "/poster.jpg", backdrop_path: "/backdrop.jpg", vote_average: 8.2, vote_count: 240,
    external_ids: { imdb_id: "tt20" }, genres: [{ id: 7, name: "Drama" }],
    credits: {
      cast: [{ id: 1, name: "Actor", profile_path: "/actor.jpg", character: "Lead", order: 0 }],
      crew: [
        { id: 2, name: "Director", profile_path: "/director.jpg", department: "Directing", job: "Director" },
        { id: 3, name: "Producer", department: "Production", job: "Executive Producer" },
      ],
    },
    videos: { results: [
      { site: "YouTube", type: "Trailer", key: "teaser", official: false },
      { site: "YouTube", type: "Trailer", key: "official trailer", official: true },
    ] },
    similar: { results: [{ id: 21 }, { id: 20 }, { id: 21 }] },
  });
  assertEquals(movie.tmdbId, 20);
  assertEquals(movie.originalLanguage, "ja");
  assertEquals(movie.posterUrl, "https://image.tmdb.org/t/p/w500/poster.jpg");
  assertEquals(movie.backdropUrl, "https://image.tmdb.org/t/p/original/backdrop.jpg");
  assertEquals(movie.cast[0]?.characterName, "Lead");
  assertEquals(movie.directors.map((x) => x.tmdbId), [2]);
  assertEquals(movie.producers.map((x) => x.tmdbId), [3]);
  assertEquals(movie.crewCredits, [
    { tmdbId: 2, name: "Director", photoUrl: "https://image.tmdb.org/t/p/w185/director.jpg", department: "Directing", job: "Director" },
    { tmdbId: 3, name: "Producer", photoUrl: null, department: "Production", job: "Executive Producer" },
  ]);
  assertEquals(movie.trailerUrl, "https://www.youtube.com/watch?v=official%20trailer");
  assertEquals(movie.similarTmdbIds, [21]);
});

Deno.test("TMDB mapper preserves crew credits beyond 500 entries", () => {
  const crew = Array.from({ length: 501 }, (_, index) => ({
    id: index + 1,
    name: `Crew ${index + 1}`,
    department: "Writing",
    job: `Writer ${index + 1}`,
  }));
  const movie = mapTmdbMovie({ id: 20, title: "Large crew", credits: { crew } });
  assertEquals(movie.crewCredits?.length, 501);
  assertEquals(movie.crewCredits?.at(-1)?.job, "Writer 501");
});

Deno.test("TMDB mapper drops crew entries with invalid person IDs or blank names", () => {
  const movie = mapTmdbMovie({
    id: 20,
    title: "Invalid crew",
    credits: {
      crew: [
        { id: -1, name: "Negative", department: "Writing", job: "Screenplay" },
        { id: 1.5, name: "Fractional", department: "Writing", job: "Screenplay" },
        { id: 9007199254740992, name: "Unsafe", department: "Writing", job: "Screenplay" },
        { id: 21, name: "   ", department: "Writing", job: "Screenplay" },
        { id: 22, name: "Valid Writer", department: "Writing", job: "Screenplay" },
      ],
    },
  });
  assertEquals(movie.crewCredits?.map(({ tmdbId, name }) => ({ tmdbId, name })), [
    { tmdbId: 22, name: "Valid Writer" },
  ]);
});

Deno.test("TMDB movie fetch requires a server key and maps provider errors", async () => {
  await assertTmdbError(() => fetchTmdbMovie(1, undefined, fetch), "disabled");
  await assertTmdbError(() => fetchTmdbMovie(1, "secret", () => Promise.resolve(new Response("", { status: 404 }))), "not found");
  const movie = await fetchTmdbMovie(5, "fixture", (input) => {
    const url = new URL(String(input));
    assertEquals(url.searchParams.get("api_key"), "fixture");
    assertEquals(url.searchParams.get("append_to_response"), "credits,videos,similar,external_ids");
    return jsonResponse({ id: 5, title: "Fetched" });
  });
  assertEquals(movie.title, "Fetched");
});

Deno.test("TMDB detail fetch uses the requested app locale and keeps English as the import default", async () => {
  const languages: (string | null)[] = [];
  const fetcher = (input: RequestInfo | URL) => {
    languages.push(new URL(String(input)).searchParams.get("language"));
    return jsonResponse({
      id: 55, title: languages.at(-1) === "uk-UA" ? "Українська назва" : "English title", overview: "Localized plot",
      videos: { results: [{ site: "YouTube", type: "Trailer", key: "localized-trailer" }] },
    });
  };
  const ukrainian = await fetchTmdbMovie(55, "fixture", fetcher, undefined, "uk");
  const english = await fetchTmdbMovie(55, "fixture", fetcher);
  assertEquals(languages, ["uk-UA", "en-US"]);
  assertEquals(ukrainian.title, "Українська назва");
  assertEquals(ukrainian.overview, "Localized plot");
  assertEquals(english.title, "English title");
});

Deno.test("TMDB Ukrainian details fall back to an English trailer only when needed", async () => {
  const trailer = { site: "YouTube", type: "Trailer", official: true };
  for (const [localizedKey, fallbackStatus, expectedKey] of [
    ["local", 200, "local"],
    [null, 200, "english"],
    [null, 429, null],
  ] as const) {
    const calls: string[] = [];
    const movie = await fetchTmdbMovie(550, "fixture", (input) => {
      const url = new URL(String(input));
      calls.push(`${url.pathname}:${url.searchParams.get("language")}`);
      if (url.pathname.endsWith("/videos")) {
        return fallbackStatus === 200
          ? jsonResponse({ results: [{ ...trailer, key: "english" }] })
          : Promise.resolve(new Response("", { status: fallbackStatus }));
      }
      return jsonResponse({
        id: 550,
        title: "Бійцівський клуб",
        videos: { results: [{ ...trailer, key: localizedKey }] },
      });
    }, undefined, "uk");
    assertEquals(movie.title, "Бійцівський клуб");
    assertEquals(movie.trailerUrl, expectedKey ? `https://www.youtube.com/watch?v=${expectedKey}` : null);
    assertEquals(calls, localizedKey ? ["/3/movie/550:uk-UA"] : ["/3/movie/550:uk-UA", "/3/movie/550/videos:en-US"]);
  }
});

Deno.test("TMDB discovery preserves supported filters and caps unique IDs", async () => {
  const discovery = await discoverTmdbMovies({ page: 2, year: 2020, genreId: 18, minRating: 7.5, limit: 2 }, "fixture", (input) => {
    const url = new URL(String(input));
    assertEquals(url.searchParams.get("page"), "2");
    assertEquals(url.searchParams.get("primary_release_year"), "2020");
    assertEquals(url.searchParams.get("with_genres"), "18");
    assertEquals(url.searchParams.get("vote_average.gte"), "7.5");
    return jsonResponse({ page: 2, total_pages: 8, total_results: 4, results: [{ id: 3 }, { id: 3 }, { id: 4 }, { id: 5 }] });
  });
  assertEquals(discovery, { page: 2, totalPages: 8, totalResults: 4, tmdbIds: [3, 4] });
});

Deno.test("public TMDB discovery returns localized popular candidates with bounded pagination", async () => {
  const result = await discoverTmdbMoviePage({ page: 1, year: 2020, genreId: 18, minRating: 7.5, language: "uk" }, "fixture", (input) => {
    const url = new URL(String(input));
    assertEquals(url.pathname, "/3/discover/movie");
    assertEquals(url.searchParams.get("page"), "1");
    assertEquals(url.searchParams.get("primary_release_year"), "2020");
    assertEquals(url.searchParams.get("with_genres"), "18");
    assertEquals(url.searchParams.get("vote_average.gte"), "7.5");
    assertEquals(url.searchParams.get("language"), "uk-UA");
    assertEquals(url.searchParams.get("include_adult"), "false");
    assertEquals(url.searchParams.get("sort_by"), "popularity.desc");
    assertEquals(url.searchParams.get("api_key"), "fixture");
    return jsonResponse({ page: 2, total_pages: 900, total_results: 18000, results: [
      { id: 3, title: "Popular", release_date: "2020-05-04", overview: "Plot", poster_path: "/popular.jpg", vote_average: 8.2 },
      ...Array.from({ length: 7 }, (_, index) => ({ id: index + 4, title: `Movie ${index}` })),
      { id: 3, title: "Duplicate" },
      { id: -5, title: "Invalid" },
      ...Array.from({ length: 10 }, (_, index) => ({ id: index + 20, title: `More ${index}` })),
    ] });
  });
  assertEquals(result.page, 1);
  assertEquals(result.totalPages, 1250);
  assertEquals(result.totalResults, 10000);
  assertEquals(result.content.length, 8);
  assertEquals(result.content[0], {
    tmdbId: 3, title: "Popular", releaseDate: "2020-05-04", overview: "Plot",
    posterUrl: "https://image.tmdb.org/t/p/w185/popular.jpg", voteAverage: 8.2,
  });
});

function tmdbPageResults(page: number) {
  return Array.from({ length: 20 }, (_, index) => {
    const id = (page - 1) * 20 + index + 1;
    return { id, title: `Movie ${id}`, release_date: "2020-01-01", overview: `Plot ${id}` };
  });
}

Deno.test("TMDB search app page 2 returns the next eight results from provider page 1", async () => {
  const requestedPages: number[] = [];
  const result = await searchTmdbMoviePage("Movie", null, "fixture", (input) => {
    const url = new URL(String(input));
    const page = Number(url.searchParams.get("page"));
    requestedPages.push(page);
    return jsonResponse({ page, total_pages: 500, total_results: 10000, results: tmdbPageResults(page) });
  }, undefined, 2, "en");

  assertEquals(requestedPages, [1]);
  assertEquals(result.page, 2);
  assertEquals(result.totalPages, 1250);
  assertEquals(result.totalResults, 10000);
  assertEquals(result.content.map(movie => movie.tmdbId), [9, 10, 11, 12, 13, 14, 15, 16]);
});

Deno.test("TMDB search app page 3 joins provider pages without skipping results", async () => {
  const requestedPages: number[] = [];
  const result = await searchTmdbMoviePage("Movie", null, "fixture", (input) => {
    const url = new URL(String(input));
    const page = Number(url.searchParams.get("page"));
    requestedPages.push(page);
    return jsonResponse({ page, total_pages: 500, total_results: 10000, results: tmdbPageResults(page) });
  }, undefined, 3, "en");

  assertEquals(requestedPages, [1, 2]);
  assertEquals(result.page, 3);
  assertEquals(result.content.map(movie => movie.tmdbId), [17, 18, 19, 20, 21, 22, 23, 24]);
});

Deno.test("TMDB discovery keeps filters and locale across a provider-page boundary", async () => {
  const requests: { page: number; genre: string | null; year: string | null; rating: string | null; language: string | null; adult: string | null }[] = [];
  const result = await discoverTmdbMoviePage({ page: 3, year: 2020, genreId: 18, minRating: 7.5, language: "uk" }, "fixture", (input) => {
    const url = new URL(String(input));
    const page = Number(url.searchParams.get("page"));
    requests.push({ page, genre: url.searchParams.get("with_genres"), year: url.searchParams.get("primary_release_year"), rating: url.searchParams.get("vote_average.gte"), language: url.searchParams.get("language"), adult: url.searchParams.get("include_adult") });
    return jsonResponse({ page, total_pages: 900, total_results: 18000, results: tmdbPageResults(page) });
  });

  assertEquals(requests, [
    { page: 1, genre: "18", year: "2020", rating: "7.5", language: "uk-UA", adult: "false" },
    { page: 2, genre: "18", year: "2020", rating: "7.5", language: "uk-UA", adult: "false" },
  ]);
  assertEquals(result.page, 3);
  assertEquals(result.totalPages, 1250);
  assertEquals(result.totalResults, 10000);
  assertEquals(result.content.map(movie => movie.tmdbId), [17, 18, 19, 20, 21, 22, 23, 24]);
});

Deno.test("TMDB app pages stop at the last item reachable within provider page 500", async () => {
  let requestedPage = 0;
  const result = await searchTmdbMoviePage("Movie", null, "fixture", (input) => {
    const url = new URL(String(input));
    requestedPage = Number(url.searchParams.get("page"));
    return jsonResponse({ page: requestedPage, total_pages: 900, total_results: 18000, results: tmdbPageResults(requestedPage) });
  }, undefined, 1250, "en");

  assertEquals(requestedPage, 500);
  assertEquals(result.totalPages, 1250);
  assertEquals(result.content.map(movie => movie.tmdbId), [9993, 9994, 9995, 9996, 9997, 9998, 9999, 10000]);
  await assertTmdbError(() => searchTmdbMoviePage("Movie", null, "fixture", fetch, undefined, 1251, "en"), "Invalid movie search page");
});

Deno.test("public TMDB discovery requires the server key and valid filters", async () => {
  await assertTmdbError(() => discoverTmdbMoviePage({ page: 0, year: null, genreId: null, minRating: null, language: "en" }, "fixture"), "Invalid movie discovery");
  await assertTmdbError(() => discoverTmdbMoviePage({ page: 1, year: null, genreId: -1, minRating: null, language: "en" }, "fixture"), "Invalid movie discovery");
  await assertTmdbError(() => discoverTmdbMoviePage({ page: 1, year: null, genreId: null, minRating: 10.1, language: "en" }, "fixture"), "Invalid movie discovery");
  await assertTmdbError(() => discoverTmdbMoviePage({ page: 1, year: null, genreId: null, minRating: null, language: "en" }, undefined), "disabled");
});

Deno.test("TMDB title search returns bounded explicit candidates and applies year", async () => {
  const candidates = await searchTmdbMovies("Alien", 1979, "fixture", (input) => {
    const url = new URL(String(input));
    assertEquals(url.pathname, "/3/search/movie");
    assertEquals(url.searchParams.get("query"), "Alien");
    assertEquals(url.searchParams.get("primary_release_year"), "1979");
    assertEquals(url.searchParams.get("include_adult"), "false");
    assertEquals(url.searchParams.get("api_key"), "fixture");
    return jsonResponse({ results: [
      { id: 1, title: "Alien", release_date: "1979-05-25", overview: "Sci-fi", poster_path: "/alien.jpg" },
      { id: 2, title: "Alien 3", release_date: "1992-05-22" },
      ...Array.from({ length: 10 }, (_, index) => ({ id: index + 3, title: `Candidate ${index}` })),
      { title: "Invalid result" },
    ] });
  });
  assertEquals(candidates.length, 8);
  assertEquals(candidates[0], { tmdbId: 1, title: "Alien", releaseDate: "1979-05-25", overview: "Sci-fi", posterUrl: "https://image.tmdb.org/t/p/w185/alien.jpg" });
});

Deno.test("TMDB title search rejects short queries and requires the server key", async () => {
  await assertTmdbError(() => searchTmdbMovies("x", null, "fixture"), "Invalid movie search");
  await assertTmdbError(() => searchTmdbMovies("Alien", null, undefined), "disabled");
});

Deno.test("TMDB IMDb lookup returns exact movie candidates and validates the external ID", async () => {
  let called = false;
  const candidates = await findTmdbMoviesByImdbId(" tt1234567 ", "fixture", (input) => {
    called = true;
    const url = new URL(String(input));
    assertEquals(url.pathname, "/3/find/tt1234567");
    assertEquals(url.searchParams.get("external_source"), "imdb_id");
    assertEquals(url.searchParams.get("api_key"), "fixture");
    return jsonResponse({ movie_results: [
      { id: 42, title: "Exact Match", release_date: "2025-01-02", overview: "Plot", poster_path: "/poster.jpg" },
      { title: "Invalid result" },
    ] });
  });
  assertEquals(called, true);
  assertEquals(candidates, [{ tmdbId: 42, title: "Exact Match", releaseDate: "2025-01-02", overview: "Plot", posterUrl: "https://image.tmdb.org/t/p/w185/poster.jpg" }]);
  const empty = await findTmdbMoviesByImdbId("tt1234567", "fixture", () => jsonResponse({ movie_results: [] }));
  assertEquals(empty, []);
  await assertTmdbError(() => findTmdbMoviesByImdbId("not-an-imdb-id", "fixture"), "Invalid IMDb ID");
  await assertTmdbError(() => findTmdbMoviesByImdbId("tt1234567", undefined), "disabled");
});

Deno.test("Admin candidate search prefers IMDb matches and falls back to title and year only when unmatched", async () => {
  const calls: string[] = [];
  const exact = await searchTmdbMovieCandidates({ imdbId: "tt1234567", title: "Wrong Local Title", year: 2025 }, "fixture", (input) => {
    const url = new URL(String(input));
    calls.push(url.pathname);
    return jsonResponse(url.pathname.includes("/find/")
      ? { movie_results: [{ id: 17, title: "IMDb Exact", release_date: "2025-02-03" }] }
      : { results: [{ id: 18, title: "Text Search" }] });
  });
  assertEquals(exact.map(({ tmdbId, title }) => ({ tmdbId, title })), [{ tmdbId: 17, title: "IMDb Exact" }]);
  assertEquals(calls, ["/3/find/tt1234567"]);

  calls.length = 0;
  const fallback = await searchTmdbMovieCandidates({ imdbId: "tt1234567", title: "Local Title", year: 2025 }, "fixture", (input) => {
    const url = new URL(String(input));
    calls.push(url.pathname);
    if (url.pathname.includes("/find/")) return jsonResponse({ movie_results: [] });
    assertEquals(url.searchParams.get("query"), "Local Title");
    assertEquals(url.searchParams.get("primary_release_year"), "2025");
    return jsonResponse({ results: [{ id: 18, title: "Text Search" }] });
  });
  assertEquals(fallback.map(({ tmdbId, title }) => ({ tmdbId, title })), [{ tmdbId: 18, title: "Text Search" }]);
  assertEquals(calls, ["/3/find/tt1234567", "/3/search/movie"]);
});
