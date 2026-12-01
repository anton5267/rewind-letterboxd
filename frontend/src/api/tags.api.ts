import type { AxiosRequestConfig } from "axios";
import api from "./axios";

export interface PopularTag {
  id: number;
  name: string;
  slug: string;
}

export const getPopularTags = (
  size = 30,
  requestOptions?: Pick<AxiosRequestConfig, "signal" | "timeout">,
) => api.get<PopularTag[]>("/tags/popular", { params: { size }, ...requestOptions });
