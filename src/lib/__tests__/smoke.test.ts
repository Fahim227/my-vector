import { describe, expect, it } from "vitest";
import { isSketchResult, isVectorResult } from "@/lib/api/types";

describe("smoke", () => {
  it("narrows job results", () => {
    expect(isSketchResult({ options: [], failed_styles: [] })).toBe(true);
    expect(
      isVectorResult({ files: {}, garments: null, layers: [], accuracy: null }),
    ).toBe(true);
    expect(isVectorResult(null)).toBe(false);
  });
});
