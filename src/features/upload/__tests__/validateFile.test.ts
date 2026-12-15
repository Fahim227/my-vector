import { describe, expect, it } from "vitest";
import { MAX_UPLOAD_BYTES, validateFile } from "@/features/upload/validateFile";

describe("validateFile", () => {
  it("accepts JPG and PNG up to the limit", () => {
    expect(validateFile({ type: "image/jpeg", size: 1000 }).ok).toBe(true);
    expect(validateFile({ type: "image/png", size: MAX_UPLOAD_BYTES }).ok).toBe(
      true,
    );
  });
  it("rejects other types first, then oversize files", () => {
    expect(validateFile({ type: "image/gif", size: 1000 })).toMatchObject({
      ok: false,
      code: "unsupported_media_type",
      message: "Only JPG and PNG images work.",
    });
    expect(
      validateFile({ type: "image/png", size: MAX_UPLOAD_BYTES + 1 }),
    ).toMatchObject({
      ok: false,
      code: "file_too_large",
      message: "This file is over 20 MB.",
    });
    expect(
      validateFile({ type: "image/gif", size: MAX_UPLOAD_BYTES + 1 }),
    ).toMatchObject({
      code: "unsupported_media_type",
    });
  });
});
