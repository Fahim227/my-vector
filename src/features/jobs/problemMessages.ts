import type { BannerModel } from "@/ui";
import type { ApiProblem } from "@/lib/api/problem";

export type { BannerModel };

export interface BannerContext {
  retry?: () => void;
  switchToFlat?: () => void;
}

const AI_BUDGET_TITLE = "Today's AI sketch budget is used up";
const AI_BUDGET_TEXT =
  "Try again after midnight UTC, or upload a flat sketch to convert it now.";

/** Returns null for codes that are shown inline or as a full view instead. */
export function problemToBanner(
  p: ApiProblem,
  ctx: BannerContext = {},
): BannerModel | null {
  const requestId = p.requestId ?? undefined;
  const untilMs = (now: number) =>
    p.retryAfter !== undefined ? now + p.retryAfter * 1000 : undefined;
  const retry = ctx.retry ? { label: "Retry", onClick: ctx.retry } : undefined;
  const flat = ctx.switchToFlat
    ? { label: "Use a flat sketch instead", onClick: ctx.switchToFlat }
    : undefined;

  switch (p.code) {
    case "invalid_image":
    case "file_too_large":
    case "unsupported_media_type":
    case "invalid_state":
      return null;
    case "not_found":
      return {
        tone: "danger",
        title: "Not found",
        text: p.detail ?? "This result has expired or doesn't exist.",
        requestId,
        blocksPrimary: false,
      };
    case "rate_limited":
      return {
        tone: "warn",
        title: p.title || "Too many requests",
        text: "You've reached the limit for now.",
        untilMs: untilMs(Date.now()),
        blocksPrimary: true,
      };
    case "ai_budget_exhausted":
      return {
        tone: "warn",
        title: AI_BUDGET_TITLE,
        text: AI_BUDGET_TEXT,
        untilMs: untilMs(Date.now()),
        action: flat,
        blocksPrimary: false,
      };
    case "ai_disabled":
      return {
        tone: "warn",
        title: AI_BUDGET_TITLE,
        text: AI_BUDGET_TEXT,
        action: flat,
        blocksPrimary: false,
      };
    case "service_unavailable":
      return {
        tone: "danger",
        title: "The service is busy",
        text: "Try again in a minute.",
        action: retry,
        blocksPrimary: false,
      };
    case "network":
      return {
        tone: "danger",
        title: "Can't reach the server",
        text: "Check your connection.",
        action: retry,
        blocksPrimary: false,
      };
    case "validation_error":
    case "idempotency_conflict":
    case "internal_error":
    default:
      return {
        tone: "danger",
        title: "Something went wrong on our side",
        text: "Please try again.",
        action: p.code === "validation_error" ? undefined : retry,
        requestId,
        blocksPrimary: false,
      };
  }
}
