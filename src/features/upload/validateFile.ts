/** 20 MB, decimal bytes (matches the prototype's 20e6). Confirm against api.md. */
export const MAX_UPLOAD_BYTES = 20 * 1000 * 1000;

export const ACCEPTED_TYPES = ["image/jpeg", "image/png"] as const;

export type FileCheck =
  | { ok: true }
  | {
      ok: false;
      code: "unsupported_media_type" | "file_too_large";
      message: string;
    };

export const UPLOAD_MESSAGES = {
  unsupported_media_type: "Only JPG and PNG images work.",
  file_too_large: "This file is over 20 MB.",
} as const;

/** Browser-side check, type first, then size. */
export function validateFile(file: { type: string; size: number }): FileCheck {
  if (!(ACCEPTED_TYPES as readonly string[]).includes(file.type)) {
    return {
      ok: false,
      code: "unsupported_media_type",
      message: UPLOAD_MESSAGES.unsupported_media_type,
    };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      code: "file_too_large",
      message: UPLOAD_MESSAGES.file_too_large,
    };
  }
  return { ok: true };
}
