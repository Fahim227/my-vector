import type {
  Format,
  VectorOptions,
  VectorOptionsInput,
} from "@/lib/api/types";

const FLAGS = [
  "detect_stitching",
  "separate_hardware",
  "keep_line_weights",
] as const;

/**
 * Sends only what differs from the config defaults (omitted means default).
 * Formats keep the order of `config.vector_options.formats`. `outer_line_fill`
 * is not part of the type and is never sent.
 */
export function vectorOptionsBody(
  defaults: VectorOptions,
  value: VectorOptions,
  formatOrder: Format[],
): VectorOptionsInput | undefined {
  const body: VectorOptionsInput = {};
  for (const k of FLAGS) {
    if (value[k] !== defaults[k]) body[k] = value[k];
  }
  const formats = formatOrder.filter((f) => value.formats.includes(f));
  if (formats.join() !== defaults.formats.join()) body.formats = formats;
  return Object.keys(body).length ? body : undefined;
}
