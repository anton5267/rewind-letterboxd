import { expect, type Page } from "@playwright/test";
import type { MovieDetails } from "../../../src/api/movies.api";
import { appApiPath, installHostedAuthFixture, seedHostedAuthSession } from "./hosted-auth";

// These controlled API responses test UI validation and focus, never TMDB or a database.
export async function adminMovieFixture(page: Page, options: { published?: boolean; candidateStatus?: number; details?: Partial<MovieDetails>; hostedBaseURL?: string; lang?: "uk" | "en"; incompleteQualityOnce?: boolean } = {}) {
  let incompleteQuality = options.incompleteQualityOnce;
  const configuredBaseURL = process.env.E2E_BASE_URL;
  const hostedBaseURL = options.hostedBaseURL ?? (configuredBaseURL?.startsWith("https:") ? configuredBaseURL : undefined);
  if (hostedBaseURL) {
    await installHostedAuthFixture(page.context());
    await seedHostedAuthSession(page.context());
  }
  const movie = { id: 940001, tmdbId: null, title: "Strict ID film", releaseDate: "2026-10-01", rating: 4, photoUrl: null, durationMinutes: 123, ageRating: "12+", reviewCount: 0, published: options.published ?? true };
  const emptyPage = { content: [], totalPages: 0, totalElements: 0 };
  const writes: { path: string; data: unknown }[] = [];
  const candidateSearches: string[] = [];
  let batchSyncRequestCount = 0;
  let failedBatchSyncRequest: number | null = null;
  await page.route(/\/api\//, route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = appApiPath(url.pathname);
    if (!path) return route.fallback();
    if (request.method() !== "GET") {
      writes.push({ path, data: request.postDataJSON() });
      if (path === `/api/admin/movies/${movie.id}` && request.method() === "PUT") {
        const body = request.postDataJSON();
        Object.assign(movie, body);
        return route.fulfill({ json: movie });
      }
      if (path === `/api/admin/movies/${movie.id}/tmdb-sync`) return route.fulfill({ json: { movieId: movie.id, tmdbId: request.postDataJSON().tmdbId, title: movie.title, genresUpdated: 0, actorsUpdated: 0, directorsUpdated: 0, producersUpdated: 0, similarMoviesLinked: 0, trailerUpdated: false } });
      if (path === "/api/admin/movies/tmdb-import") return route.fulfill({ json: { requested: request.postDataJSON().tmdbIds.length, succeeded: 0, failed: 0, items: [] } });
      if (path === "/api/admin/movies/tmdb-sync/batch") {
        batchSyncRequestCount += 1;
        if (batchSyncRequestCount === failedBatchSyncRequest) return route.abort();
        const body = request.postDataJSON();
        return route.fulfill({ json: { requested: body.movies.length, succeeded: body.movies.length, failed: 0, items: body.movies.map((pair: { movieId: number; tmdbId: number }) => ({ ...pair, status: "SYNCED", title: movie.title, message: "Movie metadata synchronized" })) } });
      }
      return route.abort();
    }
    if (path === "/api/users/me") return route.fulfill({ json: { id: 940100, username: "movie-controls-admin", role: "ADMIN" } });
    if (path === "/api/auth/csrf") return route.fulfill({ json: { token: "controlled-csrf" } });
    if (path.endsWith("/unread-count")) return route.fulfill({ json: { count: 0 } });
    if (path === "/api/admin/dashboard") return route.fulfill({ json: { users: 0, activeUsers: 0, hqUsers: 0, movies: 1, reviews: 0, hiddenReviews: 0 } });
    if (path === "/api/admin/settings") return route.fulfill({ json: [] });
    if (path === "/api/admin/movies/tmdb-quality" && incompleteQuality) {
      incompleteQuality = false;
      return route.fulfill({ json: { totalMovies: 1 } });
    }
    if (path === "/api/admin/movies/tmdb-quality") return route.fulfill({ json: { totalMovies: 1, tmdbLinkedMovies: 0, completeTmdbMovies: 0, missingPoster: 1, missingBackdrop: 1, missingPlot: 1, missingRuntime: 1, missingTrailer: 1, missingTmdbRating: 1, missingOriginalLanguage: 1, linkedCoveragePercent: 0, metadataCompletenessPercent: 0 } });
    if (path === "/api/genres") return route.fulfill({ json: [{ id: 7, name: "Drama" }, { id: 8, name: "Comedy" }] });
    if (path === "/api/people/search") {
      const type = url.searchParams.get("type");
      const person = type === "actor" ? { id: 31, name: "Test Actor", type: "ACTOR" }
        : type === "director" ? { id: 32, name: "Test Director", type: "DIRECTOR" }
        : { id: 33, name: "Test Producer", type: "PRODUCER" };
      return route.fulfill({ json: { content: [{ ...person, photoUrl: null, filmCount: 0 }], totalPages: 1, totalElements: 1, number: 0 } });
    }
    if (path === `/api/admin/movies/${movie.id}/tmdb-candidates`) {
      candidateSearches.push(path);
      if (options.candidateStatus) return route.fulfill({ status: options.candidateStatus, json: { message: "TMDB integration is disabled" } });
      return route.fulfill({ json: [
        { tmdbId: 672, title: "Strict ID film", releaseDate: "2026-10-01", overview: "Exact title and year match", posterUrl: null },
        { tmdbId: 673, title: "Strict ID Film: Revisited", releaseDate: "2025-10-01", overview: null, posterUrl: null },
      ] });
    }
    if (path === "/api/admin/movies") return route.fulfill({ json: { content: [movie], totalPages: 1, totalElements: 1 } });
    if (path === `/api/admin/movies/${movie.id}`) return route.fulfill({ json: { ...movie, originalLanguage: "ja", genres: [{ id: 7, name: "Drama" }], directors: [], actors: [], producers: [], shortPlot: null, backdropUrl: null, trailerUrl: null, durationMinutes: null, ageRating: null, ...options.details } });
    return route.fulfill({ json: emptyPage });
  });
  const lang = options.lang ?? "en";
  const route = `${lang}/admin/?view=movies`;
  await page.goto(hostedBaseURL ? new URL(route, `${hostedBaseURL.replace(/\/+$/, "")}/`).href : `/${route}`);
  const movies = page.getByRole("region", { name: lang === "uk" ? "База фільмів" : "Film database", exact: true });
  await expect(movies).toHaveAttribute("aria-busy", "false");
  const card = movies.getByRole("listitem").filter({ hasText: movie.title });
  await expect(card).toBeVisible();
  if (lang === "en") {
    const metadata = card.getByLabel("Film details", { exact: true }).first();
    await expect(metadata).toContainText("2026");
    await expect(metadata).toContainText("12+");
    await expect(metadata).toContainText("2h 3m");
    await expect(card.getByText("User Reviews", { exact: true }).locator("..")).toContainText("0");
    await expect(card).toContainText(movie.published ? "Published" : "Unpublished");
  }
  return { movie, movies, writes, candidateSearches, failBatchSyncRequest: (number: number) => { failedBatchSyncRequest = number; } };
}
