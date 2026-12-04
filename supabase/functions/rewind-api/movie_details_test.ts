import { readMovieDetails } from "./repositories/shared/movie_details.ts";

Deno.test("shared movie details loads all sections in one read and preserves visibility and response shape", async () => {
  for (const includeUnpublished of [false, true]) {
    const queries: { text: string; args: unknown[] }[] = [];
    const connection = {
      async queryObject<T>(query: { text: string; args: unknown[] }): Promise<{ rows: T[] }> {
        queries.push(query);
        const rows: unknown[] = [{ id: "51", imdb_id: null, tmdb_id: "550", original_language: "uk", title: "Draft film",
          duration_minutes: "90", release_date: "2025-01-02", age_rating: null, rating: "4.5", short_plot: null,
          photo_url: null, backdrop_url: null, trailer_url: null,
          genres: [{ id: "3", name: "Drama", tmdb_id: "18" }, { id: "4", name: "Unknown", tmdb_id: null }],
          directors: [{ id: "4", name: "Director", photo_url: null }],
          producers: [{ id: "5", name: "Producer", photo_url: null }],
          actors: [{ id: "7", name: "Actor", photo_url: null, character_name: null, cast_order: null }],
          writers: [{ tmdb_id: "18", name: "Writer", photo_url: null }],
          external_ratings: [{ source: "TMDB", rating: "7.5", votes_count: "42", last_updated_at: "2026-01-02T03:04:05.000000Z" }],
          similar_movies: [{ id: "19", title: "Similar film", release_date: null, rating: null, photo_url: null }],
        }];
        return { rows: rows as T[] };
      },
    };
    const result = includeUnpublished
      ? await readMovieDetails(connection, 51, true)
      : await readMovieDetails(connection, 51);
    const [{ text, args }] = queries;
    if (queries.length !== 1 || JSON.stringify(args) !== JSON.stringify([51, includeUnpublished])
      || !text.includes("m.is_published = TRUE OR $2::boolean")
      || !text.includes("related.is_published = TRUE")
      || !text.includes("LOWER(BTRIM(c.department)) = 'writing'")
      || !text.includes("NOT LIKE '%storyboard%'")
      || !text.includes("NOT LIKE '%script supervisor%'")
      || !text.includes("NOT LIKE '%script coordinator%'")
      || result?.id !== 51 || result.originalLanguage !== "uk" || result.tmdbId !== 550 || result.durationMinutes !== 90
      || result.genres[0].id !== 3 || result.genres[0].tmdbId !== 18 || "tmdbId" in result.genres[1]
      || result.directors[0].id !== 4 || result.producers[0].id !== 5
      || result.actors[0].castOrder !== null || result.actors[0].characterName !== null || result.writers[0].tmdbId !== 18
      || result.externalRatings[0].rating !== 7.5 || result.externalRatings[0].votesCount !== 42
      || result.similarMovies[0].id !== 19 || result.similarMovies[0].rating !== null || result.myFlags !== null) {
      throw new Error("Movie details visibility, parameters or existing response shape changed");
    }
  }
});

Deno.test("shared movie details returns null when the scoped query finds no movie", async () => {
  const connection = { async queryObject<T>() { return { rows: [] as T[] }; } };
  if (await readMovieDetails(connection, 404) !== null) throw new Error("Missing movie must remain null");
});
