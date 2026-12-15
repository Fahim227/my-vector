import { describe, expect, it } from "vitest";
import { formatBytes, formatDuration, hoursLeft } from "@/lib/format";

describe("format", () => {
  it("formats durations like the prototype", () => {
    expect(formatDuration(11520)).toBe("3 h 12 min");
    expect(formatDuration(725)).toBe("12 min 5 s");
    expect(formatDuration(5)).toBe("5 s");
    expect(formatDuration(-4)).toBe("0 s");
  });
  it("formats bytes", () => {
    expect(formatBytes(182340)).toBe("182 KB");
    expect(formatBytes(2_500_000)).toBe("2.5 MB");
  });
  it("never returns negative hours", () => {
    const now = Date.parse("2026-12-15T00:00:00Z");
    expect(hoursLeft(new Date(now + 23 * 3600e3), now)).toBe(23);
    expect(hoursLeft(new Date(now - 5 * 3600e3), now)).toBe(0);
  });
});
