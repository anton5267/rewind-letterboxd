export type SitePolicyErrorKey = "sitePolicyContentLimitError" | "sitePolicyReviewQuotaError" | "sitePolicyListQuotaError";

const policyErrors: Record<string, SitePolicyErrorKey> = {
  content_character_limit_exceeded: "sitePolicyContentLimitError",
  monthly_review_limit_reached: "sitePolicyReviewQuotaError",
  monthly_list_limit_reached: "sitePolicyListQuotaError",
};

export function getSitePolicyErrorKey(error: unknown): SitePolicyErrorKey | null {
  if (!error || typeof error !== "object") return null;
  const response = (error as { response?: { data?: { message?: unknown } } }).response;
  const message = response?.data?.message;
  return typeof message === "string" ? policyErrors[message] ?? null : null;
}
