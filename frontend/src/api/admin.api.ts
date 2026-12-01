import type { MovieDetails } from "./movies.api";
import type { JournalArticle } from "./journal.api";
import api from "./axios";
import type { FeaturedListCategory } from "./lists.api";
import type { Page } from "./types";

export interface AdminDashboard { users: number; activeUsers: number; hqUsers: number; movies: number; reviews: number; hiddenReviews: number }
export interface AdminActivityOverview {
  users: { id: number; username: string; displayName: string | null; email: string; followerCount: number; isActive: boolean }[];
  metrics: { averageWatched: number; averageReviews: number; averageAllLists: number; averageCustomLists: number; averageSessionMinutes: number | null; averageWatchlist: number };
}
export interface AdminUser { id: number; username: string; displayName: string | null; email: string; role: string; avatarUrl: string | null; isActive: boolean; isHq: boolean; createdAt: string | null; followerCount?: number }
export interface AdminUserOverview {
  stats: { watched: number; reviews: number; ratings: number; watchlist: number; favorites: number; comments: number; likesReceived: number; followers: number; customLists: number };
  lastActivityAt: string | null;
  adminHistory: AuditLog[];
}
export interface AuditLog { id: number; adminId: number; action: string; targetType: string; targetId: number | null; metadata: string | null; createdAt: string }
export interface AdminComment { id: number; reviewId: number | null; listId?: number | null; userId: number; username: string; content: string; isHidden: boolean; moderatedReason: string | null; moderatedAt: string | null; createdAt: string; parentLikesCount: number; parentRepliesCount: number; publicationPending?: boolean }
export type AdminArticle = JournalArticle;
export interface NewsletterDeliveryStatus { articleId: number; pending: number; sending: number; sent: number; failed: number; cancelled: number }
export interface AdminReview { id: number; movieId: number; movieTitle: string; userId: number; username: string; content: string; rating: number | null; isHidden: boolean; moderatedReason: string | null; moderatedAt: string | null; createdAt: string; likesCount: number; commentsCount: number; publicationPending?: boolean }
export interface AdminReportedReview extends AdminReview { email: string; reportId: number; reportReason: "SPAM" | "INAPPROPRIATE_CONTENT" | "BULLYING"; reportCreatedAt: string; likesCount: number; commentsCount: number }
export interface AdminReportedComment extends AdminComment { email: string; reportId: number; reportReason: "SPAM" | "INAPPROPRIATE_CONTENT" | "BULLYING"; reportCreatedAt: string; relatedTitle: string | null; parentLikesCount: number; parentRepliesCount: number }
export interface AdminMovie { id: number; tmdbId: number | null; title: string; releaseDate: string | null; rating: number | null; photoUrl: string | null; published: boolean }
export interface AdminMovieCatalog extends AdminMovie { durationMinutes: number | null; ageRating: string | null; reviewCount: number }
export interface AdminTmdbMovieCandidate { tmdbId: number; title: string; releaseDate: string | null; overview: string | null; posterUrl: string | null }
export interface AdminMovieWrite {
  title: string;
  imdbId?: string | null;
  originalLanguage?: string | null;
  genreIds?: number[];
  actorCredits?: { actorId: number; characterName: string | null; castOrder: number | null }[];
  directorIds?: number[];
  producerIds?: number[];
  durationMinutes?: number | null;
  releaseDate?: string | null;
  ageRating?: string | null;
  rating?: number | null;
  shortPlot?: string | null;
  photoUrl?: string | null;
  backdropUrl?: string | null;
  trailerUrl?: string | null;
  published?: boolean;
}
export interface TmdbSyncResponse { movieId: number; tmdbId: number; title: string; genresUpdated: number; actorsUpdated: number; directorsUpdated: number; producersUpdated: number; similarMoviesLinked: number; trailerUpdated: boolean }
export interface TmdbImportItem { movieId: number | null; tmdbId: number; status: "IMPORTED" | "FAILED"; title: string | null; message: string }
export interface TmdbBatchSyncResponse { requested: number; succeeded: number; failed: number; items: TmdbImportItem[] }
export interface TmdbSyncBatchItem { movieId: number | null; tmdbId: number; status: "SYNCED" | "FAILED"; title: string | null; message: string }
export interface TmdbSyncBatchResponse { requested: number; succeeded: number; failed: number; items: TmdbSyncBatchItem[] }
export interface TmdbDiscoveryRequest { page: number; year?: number; genreId?: number; minRating?: number; limit: number; syncSimilar?: boolean }
export interface TmdbDiscoveryImportResponse { page: number; totalPages: number; totalResults: number; discovered: number; imports: TmdbBatchSyncResponse }
export interface TmdbQualityReport { totalMovies: number; tmdbLinkedMovies: number; completeTmdbMovies: number; missingPoster: number; missingBackdrop: number; missingPlot: number; missingRuntime: number; missingTrailer: number; missingTmdbRating: number; missingOriginalLanguage: number; linkedCoveragePercent: number; metadataCompletenessPercent: number }
export interface AdminList { id: number; userId: number; username: string; name: string; description: string | null; listType: string; isPublic: boolean; itemCount: number; createdAt: string; updatedAt: string; featuredPosition: number | null; featuredCategory?: FeaturedListCategory | null; publicationPending?: boolean }
export interface AdminReportedList extends AdminList { email: string; reportId: number; reportReason: "SPAM" | "INAPPROPRIATE_CONTENT" | "BULLYING"; reportCreatedAt: string; likeCount: number }
export interface AdminListDetails extends AdminList {
  email: string; ownerIsActive: boolean; likeCount: number; reportCount: number;
  report: { id: number; reason: AdminReportedList["reportReason"]; createdAt: string } | null;
  films: { id: number; title: string; releaseDate: string | null; rating: number | null; photoUrl: string | null }[];
  history: AuditLog[];
}
export interface AdminConversation { id: number; userOneId: number; userTwoId: number; messageCount: number; createdAt: string; updatedAt: string; lastMessageAt: string | null }
export interface AdminNotification { id: number; recipientId: number; actorId: number | null; type: "FOLLOW" | "REVIEW_LIKED" | "ANNOUNCEMENT"; reviewId: number | null; createdAt: string; readAt: string | null }
export interface AdminNotificationWrite { recipientId: number; type: "FOLLOW" | "REVIEW_LIKED"; actorId?: number | null; relatedUserId?: number | null; reviewId?: number | null }
export interface AdminNotificationFilters { type?: AdminNotification["type"]; read?: boolean; recipientId?: number }
export interface AdminAnnouncementWrite { kind: "FEATURES" | "UPDATES"; idempotencyKey: string; titleUk: string; bodyUk: string; titleEn: string; bodyEn: string }
export interface AdminUserNoticeWrite { reason: "COMPLAINT" | "BLOCKING"; idempotencyKey: string; titleUk: string; bodyUk: string; titleEn: string; bodyEn: string }
export interface AdminModerationQueueItem { type: "REVIEW" | "COMMENT"; id: number; parentId: number | null; movieId: number | null; subject: string; userId: number; username: string; content: string; createdAt: string }
export interface AdminModerationFilters { type?: AdminModerationQueueItem["type"]; query?: string }
export interface AdminSetting { key: string; value: string; updatedBy: number | null; updatedAt: string }
export const getAdminDashboard = () => api.get<AdminDashboard>("/admin/dashboard");
export const getAdminActivityOverview = () => api.get<AdminActivityOverview>("/admin/activity");
export const getAdminUsers = (q = "", page = 0, size = 50) => api.get<Page<AdminUser>>("/admin/users", { params: { size, page, ...(q.trim() ? { q: q.trim() } : {}) } });
export const getAdminUser = (id: number) => api.get<AdminUser>(`/admin/users/${id}`);
export const getAdminUserOverview = (id: number) => api.get<AdminUserOverview>(`/admin/users/${id}/overview`);
export const deleteAdminUser = (id: number) => api.delete<void>(`/admin/users/${id}`);
export const updateAdminUser = (id: number, update: Partial<Pick<AdminUser, "username" | "displayName" | "avatarUrl" | "role">>) => api.patch<AdminUser>(`/admin/users/${id}`, update);
export const setAdminHq = (id: number, hq: boolean) => api.put<AdminUser>(`/admin/users/${id}/hq`, { hq });
export const setAdminUserActive = (id: number, active: boolean) => api.post<void>(`/admin/users/${id}/${active ? "activate" : "deactivate"}`);
export const getAuditLogs = (page = 0) => api.get<Page<AuditLog>>("/admin/audit-logs", { params: { size: 50, page } });
export const getAdminComments = (page = 0, hidden?: boolean, pending?: boolean) => api.get<Page<AdminComment>>("/admin/comments", { params: { size: 50, page, ...(hidden === undefined ? {} : { hidden }), ...(pending === undefined ? {} : { pending }) } });
export const setAdminCommentHidden = (id: number, hidden: boolean, reason = "") => api.post<AdminComment>(`/admin/comments/${id}/${hidden ? "hide" : "unhide"}`, { reason });
export const publishAdminComment = (id: number) => api.post<AdminComment>(`/admin/comments/${id}/publish`);
export const deleteAdminComment = (id: number) => api.delete<void>(`/admin/comments/${id}`);
export const updateAdminCommentContent = (id: number, content: string) => api.patch<AdminComment>(`/admin/comments/${id}`, { content });
export const getAdminCommentHistory = (id: number) => api.get<AuditLog[]>(`/admin/comments/${id}/history`);
export const getAdminArticles = (page = 0) => api.get<Page<AdminArticle>>("/admin/journal/articles", { params: { size: 50, page } });
export type AdminArticleWrite = Omit<AdminArticle, "id" | "publishedAt" | "authorName" | "contributors"> & { published: boolean; contributorIds?: number[] };
export const createAdminArticle = (article: AdminArticleWrite) => api.post<AdminArticle>("/admin/journal/articles", article);
export const updateAdminArticle = (id: number, article: AdminArticleWrite) => api.put<AdminArticle>(`/admin/journal/articles/${id}`, article);
export const queueAdminNewsletter = (articleId: number) => api.post<{ articleId: number; recipients: number }>(`/admin/journal/articles/${articleId}/newsletter`);
export const getAdminNewsletterStatus = (articleId: number) => api.get<NewsletterDeliveryStatus>(`/admin/journal/articles/${articleId}/newsletter`);
export const getAdminReviews = (page = 0, hidden?: boolean, pending?: boolean) => api.get<Page<AdminReview>>("/admin/reviews", { params: { size: 50, page, ...(hidden === undefined ? {} : { hidden }), ...(pending === undefined ? {} : { pending }) } });
export const publishAdminReview = (id: number) => api.post<AdminReview>(`/admin/reviews/${id}/publish`);
export const updateAdminReviewContent = (id: number, content: string) =>
  api.patch<AdminReview>(`/admin/reviews/${id}`, { content });
export const getAdminReviewHistory = (id: number) => api.get<AuditLog[]>(`/admin/reviews/${id}/history`);
export const getAdminReportedReviews = (page = 0) => api.get<Page<AdminReportedReview>>("/admin/reported-reviews", { params: { size: 50, page } });
export const dismissAdminReviewReport = (reportId: number) => api.post<void>(`/admin/reported-reviews/${reportId}/dismiss`);
export const getAdminReportedComments = (page = 0) => api.get<Page<AdminReportedComment>>("/admin/reported-comments", { params: { size: 50, page } });
export const dismissAdminCommentReport = (reportId: number) => api.post<void>(`/admin/reported-comments/${reportId}/dismiss`);
export const getAdminReportedLists = (page = 0) => api.get<Page<AdminReportedList>>("/admin/reported-lists", { params: { size: 50, page } });
export const getAdminListDetails = (id: number, reportId?: number) => api.get<AdminListDetails>(`/admin/lists/${id}`, { params: reportId ? { reportId } : undefined });
export const updateAdminListDetails = (id: number, update: { name?: string; description?: string | null }) => api.patch<AdminListDetails>(`/admin/lists/${id}`, update);
export const addAdminListMovie = (id: number, movieId: number) => api.post<AdminListDetails>(`/admin/lists/${id}/items`, { movieId });
export const dismissAdminListReport = (reportId: number) => api.post<void>(`/admin/reported-lists/${reportId}/dismiss`);
export const setAdminReviewHidden = (id: number, hidden: boolean, reason = "") => api.post<AdminReview>(`/admin/reviews/${id}/${hidden ? "hide" : "unhide"}`, { reason });
export const deleteAdminReview = (id: number) => api.delete<void>(`/admin/reviews/${id}`);
export const getAdminMovies = (page = 0, size = 50, query = "") => api.get<Page<AdminMovieCatalog>>("/admin/movies", { params: { size, page, ...(query ? { q: query } : {}) } });
export const getAdminMovieDetails = (id: number) => api.get<MovieDetails>(`/admin/movies/${id}`);
export const createAdminMovie = (movie: AdminMovieWrite) => api.post<AdminMovie>("/admin/movies", movie);
export const updateAdminMovie = (id: number, movie: Partial<AdminMovieWrite>) => api.put<AdminMovie>(`/admin/movies/${id}`, movie);
export const deleteAdminMovie = (id: number) => api.delete<void>(`/admin/movies/${id}`);
export const syncAdminMovieTmdb = (id: number, tmdbId: number, syncSimilar = true) => api.post<TmdbSyncResponse>(`/admin/movies/${id}/tmdb-sync`, { tmdbId, syncSimilar });
export const syncAdminMoviesTmdb = (movies: Array<{ movieId: number; tmdbId: number }>) => api.post<TmdbSyncBatchResponse>("/admin/movies/tmdb-sync/batch", { movies, syncSimilar: false });
export const getAdminMovieTmdbCandidates = (id: number) => api.get<AdminTmdbMovieCandidate[]>(`/admin/movies/${id}/tmdb-candidates`);
export const importAdminTmdb = (tmdbIds: number[], syncSimilar = true) => api.post<TmdbBatchSyncResponse>("/admin/movies/tmdb-import", { tmdbIds, syncSimilar });
export const discoverAndImportAdminTmdb = (request: TmdbDiscoveryRequest) => api.post<TmdbDiscoveryImportResponse>("/admin/movies/tmdb-import/discover", { ...request, syncSimilar: request.syncSimilar ?? true });
export const getAdminTmdbQuality = () => api.get<TmdbQualityReport>("/admin/movies/tmdb-quality");
export const getAdminLists = (page = 0, pending?: boolean) => api.get<Page<AdminList>>("/admin/lists", { params: { size: 50, page, ...(pending === undefined ? {} : { pending }) } });
export const publishAdminList = (id: number) => api.post<AdminList>(`/admin/lists/${id}/publish`);
export const setAdminListVisibility = (id: number, visible: boolean) => api.put<AdminList>(`/admin/lists/${id}/visibility`, null, { params: { visible } });
export const setAdminListFeatured = (id: number, featured: boolean, category?: FeaturedListCategory) => api.put<AdminList>(`/admin/lists/${id}/featured`, null, { params: { featured, ...(category ? { category } : {}) } });
export const moveAdminListFeatured = (id: number, direction: "up" | "down") =>
  api.put<void>(`/admin/lists/${id}/featured-position`, null, { params: { direction } });
export const deleteAdminList = (id: number) => api.delete<void>(`/admin/lists/${id}`);
export const getAdminConversations = (page = 0) => api.get<Page<AdminConversation>>("/admin/conversations", { params: { size: 50, page } });
export const getAdminNotifications = (filters: AdminNotificationFilters = {}, page = 0) => api.get<Page<AdminNotification>>("/admin/notifications", { params: { size: 50, page, ...filters } });
export const getAdminAnnouncementAudienceCount = () => api.get<{ count: number }>("/admin/announcements/audience-count");
export const sendAdminAnnouncement = (announcement: AdminAnnouncementWrite) => api.post<{ campaignId: number; deliveredCount: number }>("/admin/announcements", announcement);
export const sendAdminUserNotice = (recipientId: number, notice: AdminUserNoticeWrite) => api.post<{ notificationId: number; recipientId: number; createdAt: string }>(`/admin/users/${recipientId}/notice`, notice);
export const createAdminNotification = (notification: AdminNotificationWrite) => api.post<AdminNotification>("/admin/notifications", notification);
export const deleteAdminConversation = (id: number) => api.delete<void>(`/admin/conversations/${id}`);
export const deleteAdminNotification = (id: number) => api.delete<void>(`/admin/notifications/${id}`);
export const setAdminNotificationRead = (id: number, read: boolean) => api.patch<AdminNotification>(`/admin/notifications/${id}/${read ? "read" : "unread"}`);
export const markAdminNotificationsRead = (filters: Omit<AdminNotificationFilters, "read"> = {}) => api.patch<{ updated: number }>("/admin/notifications/read-all", null, { params: filters });
export const deleteAdminNotifications = (filters: AdminNotificationFilters = {}) => api.delete<{ deleted: number }>("/admin/notifications", { params: filters });
export const getAdminModerationQueue = (filters: AdminModerationFilters = {}, page = 0) => api.get<Page<AdminModerationQueueItem>>("/admin/moderation/queue", { params: { size: 50, page, ...filters } });
export const hideAdminModerationItem = (item: Pick<AdminModerationQueueItem, "type" | "id">, reason: string) => api.post<void>(`/admin/moderation/${item.type}/${item.id}/hide`, { reason });
export const bulkHideAdminModeration = (items: Array<Pick<AdminModerationQueueItem, "type" | "id">>, reason: string) => api.post<{ hidden: number }>("/admin/moderation/bulk-hide", { items, reason });
export const getAdminSettings = () => api.get<AdminSetting[]>("/admin/settings");
export const updateAdminSetting = (key: string, value: string) => api.put<AdminSetting>(`/admin/settings/${encodeURIComponent(key)}`, { value });
export const uploadAdminSiteLogo = (file: File) => api.post<AdminSetting>("/admin/site-logo", file, { headers: { "Content-Type": file.type } });
export const restoreAdminSiteLogo = () => api.delete<AdminSetting>("/admin/site-logo");
