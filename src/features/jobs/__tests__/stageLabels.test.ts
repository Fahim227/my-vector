import { describe, expect, it } from "vitest";
import {
  inferSketchTotal,
  sketchStylesReady,
  stageLabel,
} from "@/features/jobs";

const running = (stage: string | null) => ({
  type: "vector" as const,
  status: "running" as const,
  stage,
});

describe("stageLabel", () => {
  it.each([
    ["preparing", "Preparing your image"],
    ["loading_source", "Loading your image"],
    ["starting_vectorizer", "Starting the vectoriser"],
    ["ink", "Finding the ink"],
    ["centre_lines", "Tracing centre lines"],
    ["stitching", "Measuring weights, stitching and details"],
    ["curves", "Fitting smooth curves"],
    ["writing", "Writing the layered SVG"],
    ["exporting", "Making PDF, EPS, PNG and ZIP"],
    ["saving_files", "Saving your files"],
    ["done", "Done"],
  ])("maps %s", (stage, label) => {
    expect(stageLabel(running(stage), null)).toBe(label);
  });

  it("labels queued jobs and a null stage as waiting", () => {
    expect(
      stageLabel({ type: "vector", status: "queued", stage: null }, null),
    ).toBe("Waiting for a free worker…");
    expect(
      stageLabel({ type: "vector", status: "running", stage: null }, null),
    ).toBe("Waiting for a free worker…");
  });

  it("labels the sketch generating stage", () => {
    expect(
      stageLabel(
        { type: "sketch", status: "running", stage: "generating" },
        null,
      ),
    ).toBe("Drawing flat sketches");
  });

  it("falls back to the message, then the stage key, for unknown stages", () => {
    expect(stageLabel(running("new_stage"), "Doing a new thing")).toBe(
      "Doing a new thing",
    );
    expect(stageLabel(running("new_stage"), null)).toBe("new_stage");
  });
});

describe("sketchStylesReady", () => {
  it("counts ready styles from progress", () => {
    expect([10, 36, 62, 88].map((p) => sketchStylesReady(p, 3))).toEqual([
      0, 1, 2, 3,
    ]);
    expect([10, 50, 90].map((p) => sketchStylesReady(p, 2))).toEqual([0, 1, 2]);
    expect([10, 90].map((p) => sketchStylesReady(p, 1))).toEqual([0, 1]);
    expect(sketchStylesReady(100, 3)).toBe(3);
  });
});

describe("inferSketchTotal", () => {
  it("guesses the style count", () => {
    expect(inferSketchTotal(36)).toBe(3);
    expect(inferSketchTotal(62)).toBe(3);
    expect(inferSketchTotal(50)).toBe(2);
    expect(inferSketchTotal(10)).toBe(3);
  });
});
