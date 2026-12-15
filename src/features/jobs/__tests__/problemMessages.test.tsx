import { act, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ApiProblem } from "@/lib/api/problem";
import { GlobalBanner, problemToBanner, useBanner } from "@/features/jobs";
import { renderWithProviders } from "@/test/renderWithProviders";

const p = (code: ApiProblem["code"], extra: Partial<ApiProblem> = {}) =>
  Object.assign(
    new ApiProblem({ status: 500, code, requestId: "req_1" }),
    extra,
  );

describe("problemToBanner", () => {
  it.each([
    "invalid_image",
    "file_too_large",
    "unsupported_media_type",
    "invalid_state",
  ] as const)("returns null for %s", (code) =>
    expect(problemToBanner(p(code))).toBeNull(),
  );

  it("builds the rate-limit banner that blocks the primary action", () => {
    const m = problemToBanner(
      p("rate_limited", { retryAfter: 60, title: "Too many sketch requests" }),
    );
    expect(m).toMatchObject({
      tone: "warn",
      title: "Too many sketch requests",
      blocksPrimary: true,
    });
    expect(m?.untilMs).toBeGreaterThan(Date.now());
  });

  it("builds the AI budget banner with the switch action and the ai_disabled one without countdown", () => {
    const switchToFlat = vi.fn();
    const a = problemToBanner(p("ai_budget_exhausted", { retryAfter: 100 }), {
      switchToFlat,
    });
    expect(a?.title).toBe("Today's AI sketch budget is used up");
    expect(a?.text).toBe(
      "Try again after midnight UTC, or upload a flat sketch to convert it now.",
    );
    expect(a?.untilMs).toBeDefined();
    a?.action?.onClick();
    expect(switchToFlat).toHaveBeenCalled();
    const d = problemToBanner(p("ai_disabled"), { switchToFlat });
    expect(d?.untilMs).toBeUndefined();
    expect(d?.action?.label).toBe("Use a flat sketch instead");
  });

  it("offers Retry on service_unavailable, internal_error and network", () => {
    const retry = vi.fn();
    for (const code of [
      "service_unavailable",
      "internal_error",
      "network",
    ] as const) {
      const m = problemToBanner(p(code), { retry });
      expect(m?.tone).toBe("danger");
      expect(m?.action?.label).toBe("Retry");
    }
    expect(problemToBanner(p("internal_error"))?.requestId).toBe("req_1");
    expect(problemToBanner(p("network"))?.text).toBe("Check your connection.");
  });

  it("shows validation errors as the generic banner", () => {
    expect(problemToBanner(p("validation_error"))?.title).toBe(
      "Something went wrong on our side",
    );
  });
});

function Trigger({ problem }: { problem: ApiProblem }) {
  const b = useBanner();
  return <button onClick={() => b.show(problem)}>raise</button>;
}

describe("GlobalBanner countdown", () => {
  it("renders a live countdown from Retry-After and auto-dismisses at zero", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: false });
    try {
      renderWithProviders(
        <>
          <GlobalBanner />
          <Trigger
            problem={p("rate_limited", {
              retryAfter: 11520,
              title: "Too many sketch requests",
            })}
          />
        </>,
      );
      act(() => screen.getByRole("button", { name: "raise" }).click());
      expect(screen.getByRole("status").textContent).toContain(
        "Try again in 3 h 12 min",
      );
      act(() => void vi.advanceTimersByTime(60_000));
      expect(screen.getByRole("status").textContent).toContain(
        "Try again in 3 h 11 min",
      );
      act(() => void vi.advanceTimersByTime(11_460_000));
      expect(screen.queryByRole("status")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
