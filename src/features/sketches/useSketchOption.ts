"use client";

import { getSketchOption } from "@/lib/api/client";
import type { SketchOption } from "@/lib/api/types";

/** Imperative refresh of one option (a new signed image URL). Not cached on purpose. */
export function useSketchOption() {
  return {
    refresh: (optionId: string): Promise<SketchOption> =>
      getSketchOption(optionId),
  };
}
