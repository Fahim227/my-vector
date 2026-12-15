"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Card, Icon } from "@/ui";
import { useConfig } from "@/features/config";
import {
  GlobalBanner,
  clearLastUpload,
  readLastUpload,
  useBanner,
  useFlow,
  writeLastUpload,
} from "@/features/jobs";
import { isApiProblem, type ApiProblem } from "@/lib/api/problem";
import type { DeclaredKind, Upload } from "@/lib/api/types";
import { DropZone } from "./DropZone";
import { FileCard } from "./FileCard";
import { HowItWorks } from "./HowItWorks";
import { ModePicker } from "./ModePicker";
import { useCreateUpload } from "./useCreateUpload";
import { useUpload } from "./useUpload";
import { UPLOAD_MESSAGES, validateFile } from "./validateFile";
import styles from "./UploadScreen.module.css";

interface ChosenFile {
  file: File;
  objectUrl: string;
  width?: number;
  height?: number;
}

function readImageSize(
  src: string,
): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () =>
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function UploadScreen() {
  const config = useConfig();
  const flow = useFlow();
  const banner = useBanner();
  const [chosen, setChosen] = useState<ChosenFile | null>(null);
  const [upload, setUpload] = useState<Upload | null>(null);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const lastKind = useRef<DeclaredKind>("flat_sketch");

  const aiEnabled = config.data?.sketch_jobs.enabled ?? true;
  const mode: DeclaredKind = aiEnabled ? flow.mode : "flat_sketch";
  const photo = mode === "photo";

  const handleError = useCallback(
    (p: ApiProblem) => {
      if (p.code === "invalid_image") {
        setInlineError(p.detail ?? "This image can't be used.");
        setChosen(null);
        setUpload(null);
      } else if (
        p.code === "file_too_large" ||
        p.code === "unsupported_media_type"
      ) {
        setInlineError(UPLOAD_MESSAGES[p.code]);
        setChosen(null);
        setUpload(null);
      } else {
        banner.show(p, {});
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [banner.show],
  );
  const uploader = useCreateUpload({ onError: handleError });

  // Restore the last upload only when the user came through "other options" / "Try again".
  const restoreId = flow.uploadIntent?.restore
    ? (readLastUpload()?.id ?? null)
    : null;
  const restoredQuery = useUpload(restoreId);
  const restored = restoredQuery.data ?? null;
  const restoredNotFound =
    restoredQuery.isError &&
    isApiProblem(restoredQuery.error) &&
    restoredQuery.error.code === "not_found";
  useEffect(() => {
    if (restoredNotFound) clearLastUpload();
  }, [restoredNotFound]);
  const restoredUsable =
    !chosen && restored && restored.declared_kind === mode ? restored : null;

  const currentUpload = chosen ? upload : restoredUsable;

  const startUpload = useCallback(
    async (file: File, kind: DeclaredKind, objectUrl: string) => {
      lastKind.current = kind;
      setUpload(null);
      const res = await uploader.upload(file, kind);
      if (res) {
        setUpload(res);
        writeLastUpload(res);
        flow.setLocalPreview({ uploadId: res.id, objectUrl });
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [uploader.upload, flow.setLocalPreview],
  );

  const onFile = useCallback(
    async (file: File) => {
      const check = validateFile(file);
      if (!check.ok) {
        setInlineError(check.message);
        return;
      }
      setInlineError(null);
      uploader.reset();
      const objectUrl = URL.createObjectURL(file);
      flow.setLocalPreview({ uploadId: "", objectUrl });
      setChosen({ file, objectUrl });
      void readImageSize(objectUrl).then((size) => {
        if (size) {
          setChosen((c) =>
            c && c.objectUrl === objectUrl ? { ...c, ...size } : c,
          );
        }
      });
      await startUpload(file, mode, objectUrl);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, startUpload, uploader.reset, flow.setLocalPreview],
  );

  const onMode = useCallback(
    (kind: DeclaredKind) => {
      if (kind === mode) return;
      flow.setMode(kind);
      if (chosen) void startUpload(chosen.file, kind, chosen.objectUrl);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, chosen, startUpload, flow.setMode],
  );

  // Paste an image from the clipboard.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const f = Array.from(e.clipboardData?.files ?? []).find((x) =>
        x.type.startsWith("image/"),
      );
      if (f) void onFile(f);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [onFile]);

  if (config.isPending) return <p className="muted">Loading…</p>;
  if (config.isError) {
    return (
      <>
        <GlobalBanner />
        <p role="alert">Can&apos;t load the configuration.</p>
        <button type="button" onClick={() => void config.refetch()}>
          Retry
        </button>
      </>
    );
  }

  const card = chosen
    ? {
        previewSrc: chosen.objectUrl,
        filename: chosen.file.name,
        width: chosen.width ?? currentUpload?.width,
        height: chosen.height ?? currentUpload?.height,
        sizeBytes: chosen.file.size,
      }
    : restoredUsable
      ? {
          previewSrc: restoredUsable.preview_url,
          filename: restoredUsable.filename,
          width: restoredUsable.width,
          height: restoredUsable.height,
          sizeBytes: restoredUsable.size_bytes,
        }
      : null;

  return (
    <div className={styles.cols}>
      <Card as="section" roomy>
        <p className="eyebrow">Step 1 of {photo ? 3 : 2}</p>
        <h1 className="h1">
          {photo
            ? "Turn a garment photo into a vector"
            : "Convert your flat sketch to vector"}
        </h1>
        <p className="lead">
          {photo
            ? "We draw 3 flat sketch styles from your photo with AI; you pick one and we convert it into an editable vector."
            : "Upload a 2D flat sketch and we trace it straight into a layered vector for Illustrator. No AI redraw: your own lines are kept."}
        </p>
        <GlobalBanner />
        <ModePicker value={mode} aiEnabled={aiEnabled} onChange={onMode} />
        {card ? (
          <FileCard
            {...card}
            uploading={uploader.isUploading}
            progress={uploader.progress}
            upload={currentUpload}
            mode={mode}
            onSwitchMode={onMode}
            onReplace={() => replaceInput.current?.click()}
          />
        ) : (
          <DropZone mode={mode} onFile={(f) => void onFile(f)} />
        )}
        <input
          ref={replaceInput}
          type="file"
          accept="image/jpeg,image/png"
          hidden
          aria-label="Choose a replacement image"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) void onFile(f);
          }}
        />
        {inlineError ? (
          <div className={styles.err} role="alert">
            <Icon name="error" />
            <span>{inlineError}</span>
          </div>
        ) : null}
      </Card>
      <Card as="aside" roomy className={styles.side}>
        <HowItWorks mode={mode} />
      </Card>
    </div>
  );
}
