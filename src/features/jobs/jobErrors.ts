export type JobErrorAction =
  | "startOver"
  | "tryAnotherImage"
  | "tryAnotherPhoto"
  | "retry"
  | "retrySvgOnly";

export interface JobErrorCopy {
  message: string;
  actions: JobErrorAction[];
}

const PROCESSING: JobErrorCopy = {
  message: "Something went wrong while processing.",
  actions: ["retry"],
};
const FILES: JobErrorCopy = {
  message: "We traced it but couldn't create the files.",
  actions: ["retrySvgOnly"],
};
const SKETCHES: JobErrorCopy = {
  message: "We couldn't create sketches for this photo.",
  actions: ["retry", "startOver"],
};
const AI_BUSY: JobErrorCopy = {
  message: "The AI service is busy right now.",
  actions: ["retry"],
};

export const JOB_ERRORS: Record<string, JobErrorCopy> = {
  source_not_found: {
    message: "Your image expired before we could start.",
    actions: ["startOver"],
  },
  vectorize_failed: {
    message:
      "We couldn't trace this image. Clear black lines on a white background work best.",
    actions: ["tryAnotherImage", "retry"],
  },
  vectorize_timeout: {
    message:
      "This image took too long to trace. Try a smaller or simpler image.",
    actions: ["tryAnotherImage"],
  },
  storage_unavailable: {
    message: "We couldn't reach file storage. This is usually temporary.",
    actions: ["retry"],
  },
  vectorizer_unavailable: {
    message:
      "The converter isn't available on the server right now. This isn't a problem with your image.",
    actions: ["retry"],
  },
  export_failed: FILES,
  unsupported_format: FILES,
  ai_refused: {
    message:
      "The AI couldn't draw this photo. Try a clearer photo of a single garment.",
    actions: ["tryAnotherPhoto"],
  },
  ai_unavailable: AI_BUSY,
  ai_timeout: AI_BUSY,
  ai_request_rejected: SKETCHES,
  sketch_failed: SKETCHES,
  worker_lost: PROCESSING,
  worker_timeout: PROCESSING,
  internal_error: PROCESSING,
};

export function jobErrorCopy(code: string | undefined): JobErrorCopy {
  return (code && JOB_ERRORS[code]) || JOB_ERRORS.internal_error!;
}

export const JOB_ERROR_ACTION_LABELS: Record<
  JobErrorAction,
  { label: string; icon: string }
> = {
  startOver: { label: "Start over", icon: "add_photo_alternate" },
  tryAnotherImage: { label: "Try another image", icon: "add_photo_alternate" },
  tryAnotherPhoto: { label: "Try another photo", icon: "add_photo_alternate" },
  retry: { label: "Try again", icon: "refresh" },
  retrySvgOnly: { label: "Try again with SVG only", icon: "refresh" },
};
