import api from "./axios";
import type { Page } from "./types";
import type { JournalMedia } from "./journal-content";
export interface JournalArticle extends JournalMedia { id: number; slug: string; language: string; category: string; title: string; excerpt: string | null; creditLine: string | null; content: string; coverUrl: string | null; audioUrl: string | null; publishedAt: string | null; authorName?: string | null }
export interface JournalContributor { id: number; username: string; displayName: string | null; avatarUrl: string | null }
export interface JournalArticle extends JournalMedia { contributors?: JournalContributor[] }
export type JournalPage = Page<JournalArticle>;
export interface JournalArchiveEntry { year: number; month: number; articleCount: number }
export const getJournal = (language: string, category?: string, archive?: Pick<JournalArchiveEntry, "year" | "month">, page = 0) => api.get<JournalPage>("/journal/articles", { params: { language, page, size: 20, ...(category ? { category } : {}), ...(archive ? { year: archive.year, month: archive.month } : {}) } });
export const getJournalArchive = (language: string) => api.get<JournalArchiveEntry[]>("/journal/articles/archive", { params: { language } });
export const getJournalArticle = (language: string, slug: string) => api.get<JournalArticle>(`/journal/articles/${encodeURIComponent(slug)}`, { params: { language } });
