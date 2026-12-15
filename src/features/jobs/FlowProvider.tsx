"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import type {
  DeclaredKind,
  SketchStyle,
  VectorOptionsInput,
  VectorSource,
} from "@/lib/api/types";

export type JobOrigin =
  | {
      kind: "sketch";
      uploadId: string;
      garmentType: string;
      styles: SketchStyle[];
    }
  | {
      kind: "vector";
      source: VectorSource;
      options: VectorOptionsInput | undefined;
      sketchJobId?: string;
      style?: SketchStyle;
      sourceImageUrl?: string;
    };

export interface UploadIntent {
  restore: boolean;
  optionsOpen: boolean;
}

interface FlowState {
  mode: DeclaredKind;
  localPreview: { uploadId: string; objectUrl: string } | null;
  origins: Record<string, JobOrigin>;
  uploadIntent: UploadIntent | null;
  /** RateLimit-Remaining from the last sketch-jobs response, when known. */
  remainingToday: number | null;
}

interface FlowApi extends FlowState {
  setMode: (m: DeclaredKind) => void;
  setLocalPreview: (p: FlowState["localPreview"]) => void;
  recordOrigin: (jobId: string, o: JobOrigin) => void;
  setUploadIntent: (i: UploadIntent | null) => void;
  setRemainingToday: (n: number | null) => void;
  reset: () => void;
}

const INITIAL: FlowState = {
  mode: "flat_sketch",
  localPreview: null,
  origins: {},
  uploadIntent: null,
  remainingToday: null,
};

const Ctx = createContext<FlowApi | null>(null);

/** In-memory flow state for this tab. Lost on reload by design. */
export function FlowProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<FlowState>(INITIAL);
  const previewRef = useRef<string | null>(null);

  const setMode = useCallback(
    (mode: DeclaredKind) => setState((s) => ({ ...s, mode })),
    [],
  );
  const setLocalPreview = useCallback((p: FlowState["localPreview"]) => {
    if (previewRef.current && previewRef.current !== p?.objectUrl) {
      URL.revokeObjectURL(previewRef.current);
    }
    previewRef.current = p?.objectUrl ?? null;
    setState((s) => ({ ...s, localPreview: p }));
  }, []);
  const recordOrigin = useCallback(
    (jobId: string, o: JobOrigin) =>
      setState((s) => ({ ...s, origins: { ...s.origins, [jobId]: o } })),
    [],
  );
  const setUploadIntent = useCallback(
    (uploadIntent: UploadIntent | null) =>
      setState((s) => ({ ...s, uploadIntent })),
    [],
  );
  const setRemainingToday = useCallback(
    (remainingToday: number | null) =>
      setState((s) => ({ ...s, remainingToday })),
    [],
  );
  const reset = useCallback(() => {
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    setState(INITIAL);
  }, []);

  const value = useMemo<FlowApi>(
    () => ({
      ...state,
      setMode,
      setLocalPreview,
      recordOrigin,
      setUploadIntent,
      setRemainingToday,
      reset,
    }),
    [
      state,
      setMode,
      setLocalPreview,
      recordOrigin,
      setUploadIntent,
      setRemainingToday,
      reset,
    ],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useFlow(): FlowApi {
  const v = useContext(Ctx);
  if (!v) throw new Error("useFlow must be used inside FlowProvider");
  return v;
}
