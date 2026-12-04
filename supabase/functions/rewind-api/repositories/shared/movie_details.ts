import type { MovieDetailsResponse } from "../../contracts/catalog.ts";
import { writingCreditPredicate } from "./writing_credit.ts";

interface MovieDetailsQueryClient {
  queryObject<T>(query: { text: string; args: unknown[] }): Promise<{ rows: T[] }>;
}

interface CreditRow {
  id: string;
  name: string;
  photo_url: string | null;
}

interface MovieCardRow {
  id: string;
  title: string;
  release_date: string | null;
  rating: string | null;
  photo_url: string | null;
}

interface MovieDetailsRow extends MovieCardRow {
  imdb_id: string | null;
  tmdb_id: string | null;
  original_language: string | null;
  duration_minutes: string | null;
  age_rating: string | null;
  short_plot: string | null;
  backdrop_url: string | null;
  trailer_url: string | null;
  genres: { id: string; name: string; tmdb_id?: string | null }[];
  directors: CreditRow[];
  producers: CreditRow[];
  actors: (CreditRow & { character_name: string | null; cast_order: string | null })[];
  writers: { tmdb_id: string; name: string; photo_url: string | null }[];
  external_ratings: { source: string; rating: string; votes_count: string | null; last_updated_at: string }[];
  similar_movies: MovieCardRow[];
}

export async function readMovieDetails(
  connection: MovieDetailsQueryClient,
  id: number,
  includeUnpublished = false,
): Promise<MovieDetailsResponse | null> {
  // Aggregate each one-to-many relation independently so credits and ratings
  // do not multiply one another. Keep IDs as strings until the safe JSON check.
  const { rows: [movie] } = await connection.queryObject<MovieDetailsRow>({
    text: `SELECT m.id::text AS id, m.imdb_id, m.tmdb_id::text AS tmdb_id, m.original_language, m.title,
                  m.duration_minutes::text AS duration_minutes, m.release_date::text AS release_date,
                  m.age_rating, m.rating::text AS rating, m.short_plot, m.photo_url, m.backdrop_url, m.trailer_url,
                  COALESCE((SELECT json_agg(json_build_object('id', g.id::text, 'name', g.name, 'tmdb_id', g.tmdb_id::text) ORDER BY g.name)
                    FROM rewind.movie_genres mg JOIN rewind.genres g ON g.id = mg.genre_id
                    WHERE mg.movie_id = m.id), '[]'::json) AS genres,
                  COALESCE((SELECT json_agg(json_build_object('id', d.id::text, 'name', d.name, 'photo_url', d.photo_url) ORDER BY d.name)
                    FROM rewind.movie_directors md JOIN rewind.directors d ON d.id = md.director_id
                    WHERE md.movie_id = m.id), '[]'::json) AS directors,
                  COALESCE((SELECT json_agg(json_build_object('id', p.id::text, 'name', p.name, 'photo_url', p.photo_url) ORDER BY p.name, p.id)
                    FROM rewind.movie_producers mp JOIN rewind.producers p ON p.id = mp.producer_id
                    WHERE mp.movie_id = m.id), '[]'::json) AS producers,
                  COALESCE((SELECT json_agg(json_build_object('id', a.id::text, 'name', a.name, 'photo_url', a.photo_url,
                                      'character_name', ma.character_name, 'cast_order', ma.cast_order::text)
                                      ORDER BY ma.cast_order NULLS LAST, a.name)
                    FROM rewind.movie_actors ma JOIN rewind.actors a ON a.id = ma.actor_id
                    WHERE ma.movie_id = m.id), '[]'::json) AS actors,
                  COALESCE((SELECT json_agg(json_build_object('tmdb_id', writer.tmdb_person_id::text,
                                      'name', writer.person_name, 'photo_url', writer.photo_url) ORDER BY writer.tmdb_person_id)
                    FROM (
                      SELECT DISTINCT ON (c.tmdb_person_id) c.tmdb_person_id, c.person_name, c.photo_url
                      FROM rewind.movie_crew_credits c
                      WHERE c.movie_id = m.id AND ${writingCreditPredicate("c")}
                      ORDER BY c.tmdb_person_id, c.person_name, c.photo_url NULLS LAST
                    ) writer), '[]'::json) AS writers,
                  COALESCE((SELECT json_agg(json_build_object('source', r.source, 'rating', r.rating::text,
                                      'votes_count', r.votes_count::text, 'last_updated_at',
                                      to_char(r.last_updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')) ORDER BY r.source)
                    FROM rewind.external_ratings r WHERE r.movie_id = m.id), '[]'::json) AS external_ratings,
                  COALESCE((SELECT json_agg(json_build_object('id', related.id::text, 'title', related.title,
                                      'release_date', related.release_date::text, 'rating', related.rating::text,
                                      'photo_url', related.photo_url) ORDER BY related.release_date DESC NULLS LAST, related.id DESC)
                    FROM rewind.similar_movies sm JOIN rewind.movies related
                      ON related.id = sm.similar_movie_id AND related.is_published = TRUE
                    WHERE sm.movie_id = m.id),
                    CASE WHEN m.is_published THEN (
                      SELECT json_agg(json_build_object('id', candidate.id::text, 'title', candidate.title,
                                        'release_date', candidate.release_date::text, 'rating', candidate.rating::text,
                                        'photo_url', candidate.photo_url) ORDER BY candidate.shared_genres DESC,
                                        candidate.release_distance NULLS LAST, candidate.release_date DESC NULLS LAST, candidate.id DESC)
                      FROM (
                        SELECT related.id, related.title, related.release_date, related.rating, related.photo_url,
                               COUNT(*) AS shared_genres, ABS(related.release_date - m.release_date) AS release_distance
                        FROM rewind.movie_genres source_genre
                        JOIN rewind.movie_genres related_genre ON related_genre.genre_id = source_genre.genre_id
                        JOIN rewind.movies related ON related.id = related_genre.movie_id AND related.is_published = TRUE
                        WHERE source_genre.movie_id = m.id AND related.id <> m.id
                        GROUP BY related.id
                        ORDER BY shared_genres DESC, release_distance NULLS LAST, related.release_date DESC NULLS LAST, related.id DESC
                        LIMIT 6
                      ) candidate
                    ) END, '[]'::json) AS similar_movies
           FROM rewind.movies m
           WHERE m.id = $1 AND (m.is_published = TRUE OR $2::boolean)`,
    args: [id, includeUnpublished],
  });
  if (!movie) return null;

  const safeId = (value: string, field: string): number => {
    const numericId = Number(value);
    if (!Number.isSafeInteger(numericId)) throw new Error(`${field} is outside the safe JSON integer range`);
    return numericId;
  };
  const nullableNumber = (value: string | null): number | null => value === null ? null : Number(value);
  const content = (row: MovieCardRow) => ({
    id: safeId(row.id, "Movie ID"),
    title: row.title,
    releaseDate: row.release_date,
    rating: nullableNumber(row.rating),
    photoUrl: row.photo_url,
  });
  return {
    id: safeId(movie.id, "Movie ID"),
    imdbId: movie.imdb_id,
    tmdbId: nullableNumber(movie.tmdb_id),
    originalLanguage: movie.original_language,
    title: movie.title,
    durationMinutes: nullableNumber(movie.duration_minutes),
    releaseDate: movie.release_date,
    ageRating: movie.age_rating,
    rating: nullableNumber(movie.rating),
    shortPlot: movie.short_plot,
    photoUrl: movie.photo_url,
    backdropUrl: movie.backdrop_url,
    trailerUrl: movie.trailer_url,
    genres: movie.genres.map(row => {
      const tmdbId = Number(row.tmdb_id);
      return {
        id: safeId(row.id, "Genre ID"),
        name: row.name,
        ...(Number.isSafeInteger(tmdbId) && tmdbId > 0 ? { tmdbId } : {}),
      };
    }),
    directors: movie.directors.map(row => ({ id: safeId(row.id, "Director ID"), name: row.name, photoUrl: row.photo_url })),
    producers: movie.producers.map(row => ({ id: safeId(row.id, "Producer ID"), name: row.name, photoUrl: row.photo_url })),
    actors: movie.actors.map(row => ({
      id: safeId(row.id, "Actor ID"),
      name: row.name,
      photoUrl: row.photo_url,
      characterName: row.character_name,
      castOrder: nullableNumber(row.cast_order),
    })),
    writers: movie.writers.map(row => ({
      tmdbId: safeId(row.tmdb_id, "TMDB person ID"),
      name: row.name,
      photoUrl: row.photo_url,
    })),
    externalRatings: movie.external_ratings.map(row => ({
      source: row.source,
      rating: Number(row.rating),
      votesCount: nullableNumber(row.votes_count),
      lastUpdatedAt: row.last_updated_at,
    })),
    similarMovies: movie.similar_movies.map(content),
    myFlags: null,
  };
}
