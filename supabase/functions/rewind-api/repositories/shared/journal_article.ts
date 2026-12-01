import type { JournalArticleResponse, JournalContributorResponse } from "../../contracts/journal.ts";
import { storedJournalMedia } from "../../http/parsers/journal_media.ts";
import { safeId } from "./results.ts";

export interface JournalArticleRow {
  id: string;
  slug: string;
  language: string;
  category: string;
  title: string;
  excerpt: string | null;
  credit_line?: string | null;
  content: string;
  cover_url: string | null;
  audio_url: string | null;
  published_at: string | null;
  author_name?: string | null;
  cover_images?: unknown;
  poster_images?: unknown;
  content_blocks?: unknown;
  contributors?: unknown;
}

function parsedContributors(value: unknown): JournalContributorResponse[] | undefined {
  let rows = value;
  if (typeof rows === "string") {
    try { rows = JSON.parse(rows); } catch { return undefined; }
  }
  if (!Array.isArray(rows)) return undefined;
  const contributors: JournalContributorResponse[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const item = row as Record<string, unknown>;
    const id = typeof item.id === "number" ? item.id : typeof item.id === "string" && /^\d+$/.test(item.id) ? Number(item.id) : NaN;
    if (!Number.isSafeInteger(id) || id <= 0 || typeof item.username !== "string") continue;
    contributors.push({ id, username: item.username,
      displayName: typeof item.displayName === "string" ? item.displayName : null,
      avatarUrl: typeof item.avatarUrl === "string" ? item.avatarUrl : null });
  }
  return contributors;
}

export function toJournalArticle(
  row: JournalArticleRow,
): JournalArticleResponse {
  const contributors = parsedContributors(row.contributors);
  return {
    id: safeId(row.id, "Journal article ID"),
    slug: row.slug,
    language: row.language,
    category: row.category,
    title: row.title,
    excerpt: row.excerpt,
    creditLine: row.credit_line ?? null,
    content: row.content,
    coverUrl: row.cover_url,
    audioUrl: row.audio_url,
    publishedAt: row.published_at,
    authorName: row.author_name ?? null,
    ...(contributors === undefined ? {} : { contributors }),
    ...storedJournalMedia(row),
  };
}
