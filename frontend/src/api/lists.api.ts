import type { AxiosRequestConfig } from "axios";
import type { ProfileReplyPreference } from "./profile.api";
import api from "./axios";
import type { NumberedPage, Page } from "./types";
import type { ReviewReportReason, ReviewReportStatus } from "./reviews.api";

export type FeaturedListCategory = "REWIND_COMMUNITY" | "OTHER_TOP_FILM_LISTS" | "FILMMAKER_RECOMMENDATIONS";

export interface UserList {
  publicationPending?: boolean;
  id: number;
  name: string;
  description: string | null;
  listType: string;
  isPublic: boolean;
  isRanked?: boolean;
  replyPreference?: ProfileReplyPreference | null;
  tags: string[];
}

export type UserListPage = NumberedPage<UserList>;

export interface PublicListLikeStatus {
  liked: boolean;
  likes: number;
}

export interface MoviePreview {
  id: number;
  title: string;
  releaseDate: string | null;
  rating: number | null;
  photoUrl: string | null;
  backdropUrl?: string | null;
}

export interface PublicList {
  id: number;
  name: string;
  description: string | null;
  ownerId: number;
  ownerUsername: string;
  ownerAvatarUrl?: string | null;
  tags: string[];
  likeCount?: number | null;
  itemCount?: number | null;
  previewMovies: MoviePreview[];
  featuredCategory?: FeaturedListCategory | null;
}

export interface PublicListDetails {
  id: number;
  name: string;
  description: string | null;
  ownerId: number;
  ownerUsername: string;
  ownerAvatarUrl: string | null;
  publishedAt: string;
  tags: string[];
  likeCount: number;
  isRanked?: boolean;
  replyPreference?: ProfileReplyPreference | null;
  movies: MoviePreview[];
}

export interface UserListItem {
  id: number;
  position: number | null;
  movie: MoviePreview;
}

export const getUserLists = () => api.get<UserList[]>("/lists/my");
export const getUserListsPage = (page: number) => api.get<UserListPage>("/lists/my/page", { params: { page, size: 12 } });
export const getPublicListFeed = (
  feed: "recent" | "popular" | "recently-liked" | "team" | "featured",
  page: number,
  tag?: string,
  size = 12,
  requestOptions?: Pick<AxiosRequestConfig, "signal" | "timeout">,
) => {
  const endpoint = feed === "popular" ? "/lists/public/popular"
    : feed === "recently-liked" ? "/lists/public/recently-liked"
      : feed === "team" ? "/lists/public/team"
        : feed === "featured" ? "/lists/public/featured" : "/lists/public";
  return api.get<Page<PublicList>>(endpoint, { params: { page, size, ...(feed === "recent" && tag ? { tag } : {}) }, ...requestOptions });
};
export const getPublicList = (listId: string | number) => api.get<PublicListDetails>(`/lists/public/${listId}`);
export const getPublicListLikeStatus = (listId: string | number) => api.get<PublicListLikeStatus>(`/lists/public/${listId}/like-status`);
export const likePublicList = (listId: string | number) => api.post<void>(`/lists/${listId}/likes`);
export const unlikePublicList = (listId: string | number) => api.delete<void>(`/lists/${listId}/likes`);
export const getMyListReport = (listId: string | number) => api.get<ReviewReportStatus>(`/lists/public/${listId}/report`);
export const reportList = (listId: string | number, reason: ReviewReportReason) =>
  api.post<{ id: number; reason: ReviewReportReason; createdAt: string }>(`/lists/public/${listId}/report`, { reason });

export const createList = (name: string, description: string, isPublic: boolean, tags: string[], movieIds: number[], isRanked?: boolean, replyPreference?: ProfileReplyPreference | null) =>
  api.post<UserList>("/lists", { name, description: description || null, isPublic, tags, movieIds, isRanked, ...(replyPreference === undefined ? {} : { replyPreference }) });

export const updateList = (listId: number, name: string, description: string | undefined, isPublic: boolean, tags: string[], isRanked?: boolean, replyPreference?: ProfileReplyPreference | null) =>
  api.patch<UserList>(`/lists/${listId}`, { name, description, isPublic, tags, isRanked, ...(replyPreference === undefined ? {} : { replyPreference }) });

export const deleteList = (listId: number) => api.delete<void>(`/lists/${listId}`);

export const getListItems = (listId: number) => api.get<UserListItem[]>(`/lists/${listId}/items`);

export const addMovieToList = (listId: number, movieId: number) =>
  api.post<void>(`/lists/${listId}/movies`, { movieId });

export const removeMovieFromList = (listId: number, movieId: number) =>
  api.delete<void>(`/lists/${listId}/movies/${movieId}`);

export const reorderListItems = (listId: number, orderedItemIds: number[]) =>
  api.put<void>(`/lists/${listId}/items/reorder`, { orderedItemIds });
