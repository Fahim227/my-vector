import { describe, expect, it } from "vitest";
import { vectorOptionsBody } from "@/features/vectors";
import { fixtures } from "@/test/msw/handlers";

const defaults = fixtures.config.vector_options.defaults as Parameters<
  typeof vectorOptionsBody
>[0];
const order = fixtures.config.vector_options.formats as Parameters<
  typeof vectorOptionsBody
>[2];

describe("vectorOptionsBody", () => {
  it("omits everything when nothing differs from the defaults", () => {
    expect(vectorOptionsBody(defaults, { ...defaults }, order)).toBeUndefined();
  });

  it("sends only the changed key when stitching is off", () => {
    expect(
      vectorOptionsBody(
        defaults,
        { ...defaults, detect_stitching: false },
        order,
      ),
    ).toEqual({
      detect_stitching: false,
    });
  });

  it("orders formats like the config and never contains outer_line_fill", () => {
    const body = vectorOptionsBody(
      defaults,
      { ...defaults, keep_line_weights: true, formats: ["zip", "svg"] },
      order,
    );
    expect(body).toEqual({ keep_line_weights: true, formats: ["svg", "zip"] });
    expect(JSON.stringify(body)).not.toContain("outer_line_fill");
  });
});
