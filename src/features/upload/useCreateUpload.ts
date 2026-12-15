"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createUpload } from "@/lib/api/client";
import { isApiProblem, type ApiProblem } from "@/lib/api/problem";
import type { DeclaredKind, Upload } from "@/lib/api/types";

/**
 * Uploads one file at a time. A newer call (or abort/reset) cancels the one in
 * flight, and a stale response never touches state (compared by a counter).
 */
export function useCreateUpload(
  opts: { onError?: (p: ApiProblem) => void } = {},
) {
  const [progress, setProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<ApiProblem | null>(null);
  const counter = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const onError = useRef(opts.onError);
  useEffect(() => {
    onError.current = opts.onError;
  });

  const abort = useCallback(() => {
    counter.current++;
    controller.current?.abort();
    controller.current = null;
    setIsUploading(false);
  }, []);

  const reset = useCallback(() => {
    abort();
    setProgress(0);
    setError(null);
  }, [abort]);

  const upload = useCallback(
    async (file: File, kind: DeclaredKind): Promise<Upload | null> => {
      controller.current?.abort();
      const ctl = new AbortController();
      controller.current = ctl;
      const mine = ++counter.current;
      setProgress(0);
      setError(null);
      setIsUploading(true);
      try {
        const res = await createUpload(file, kind, {
          signal: ctl.signal,
          onProgress: (pct) => {
            if (counter.current === mine) setProgress(pct);
          },
        });
        if (counter.current !== mine) return null;
        setProgress(100);
        setIsUploading(false);
        return res.data;
      } catch (e) {
        if (counter.current !== mine) return null;
        setIsUploading(false);
        if (isApiProblem(e)) {
          setError(e);
          onError.current?.(e);
        } else if (!(e instanceof DOMException && e.name === "AbortError")) {
          throw e;
        }
        return null;
      }
    },
    [],
  );

  return { upload, progress, isUploading, error, abort, reset };
}
