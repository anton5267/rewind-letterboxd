import type { ReviewReport, ReviewReportStatus } from "./reviews.api";

function validReason(reason: unknown) {
  return reason === "SPAM" || reason === "INAPPROPRIATE_CONTENT" || reason === "BULLYING";
}

export function readReportStatus(data: ReviewReportStatus) {
  if (typeof data?.reported !== "boolean" || (!data.reported && data.report != null)) {
    throw new Error("Missing or inconsistent report status");
  }
  const reason = data.report?.reason;
  return { reported: data.reported, reason: validReason(reason) ? reason : null };
}

export function readReportReceipt(data: ReviewReport) {
  if (!Number.isSafeInteger(data?.id) || data.id <= 0 || !validReason(data.reason)) {
    throw new Error("Missing report receipt");
  }
  return data;
}
