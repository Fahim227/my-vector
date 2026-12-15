"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Card } from "@/ui";
import { useConfig } from "@/features/config";
import {
  CanceledView,
  ExpiredView,
  FailedView,
  GlobalBanner,
  ScanPreview,
  inferSketchTotal,
  readLastUpload,
  useBanner,
  useCancelJob,
  useFlow,
  useJob,
  useJobEvents,
  useUpload,
  type JobErrorAction,
} from "@/features/jobs";
import {
  VectorOptionsForm,
  useCreateVectorJob,
  vectorOptionsBody,
} from "@/features/vectors";
import { isApiProblem } from "@/lib/api/problem";
import {
  isSketchResult,
  type Job,
  type SketchJobCreate,
  type SketchResult,
  type VectorOptions,
} from "@/lib/api/types";
import { SketchChooser } from "./SketchChooser";
import { SketchProgress } from "./SketchProgress";
import { useCreateSketchJob } from "./useCreateSketchJob";
import { useSketchOption } from "./useSketchOption";
import styles from "./Sketches.module.css";

const REFOCUS_REFETCH_MS = 10 * 60 * 1000;

export function SketchJobScreen({ jobId }: { jobId: string }) {
  const router = useRouter();
  const flow = useFlow();
  const banner = useBanner();
  const queryClient = useQueryClient();
  const config = useConfig();
  const [expiredOnCreate, setExpiredOnCreate] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [vopts, setVopts] = useState<VectorOptions | null>(null);

  const events = useJobEvents(jobId);
  const jobQuery = useJob(jobId, {
    pollMs: events.mode === "polling" ? 2000 : false,
  });
  const cancel = useCancelJob(jobId);
  const sketchOption = useSketchOption();

  const createVector = useCreateVectorJob({
    onCreated: (j) => router.push(`/vectors/${j.id}`),
    onNotFound: () => setExpiredOnCreate(true),
  });
  const createSketch = useCreateSketchJob({
    onCreated: (j) => router.push(`/sketches/${j.id}`),
    onNotFound: () => setExpiredOnCreate(true),
  });

  const job = jobQuery.data;
  const wrongType = !!job && job.type !== "sketch";
  useEffect(() => {
    if (wrongType) router.replace(`/vectors/${jobId}`);
  }, [wrongType, router, jobId]);

  // Signed image links last 15 minutes: refetch the job when the tab regains focus after 10.
  const updatedAt = useRef(0);
  const succeeded = job?.status === "succeeded";
  useEffect(() => {
    updatedAt.current = jobQuery.dataUpdatedAt;
  }, [jobQuery.dataUpdatedAt]);
  useEffect(() => {
    if (!succeeded) return;
    const onVisible = () => {
      if (
        document.visibilityState === "visible" &&
        Date.now() - updatedAt.current >= REFOCUS_REFETCH_MS
      ) {
        void queryClient.invalidateQueries({ queryKey: ["job", jobId] });
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [succeeded, queryClient, jobId]);

  const origin = flow.origins[jobId];
  const sketchOrigin = origin?.kind === "sketch" ? origin : undefined;
  const lastId =
    typeof window === "undefined" ? null : (readLastUpload()?.id ?? null);
  const uploadQuery = useUpload(flow.localPreview ? null : lastId);

  const startOver = () => {
    flow.reset();
    router.push("/");
  };

  /** Same upload and options as this job: the recorded origin, else the last upload and config defaults. */
  const sketchBody = (): SketchJobCreate | null => {
    if (sketchOrigin) {
      return {
        upload_id: sketchOrigin.uploadId,
        garment_type: sketchOrigin.garmentType,
        styles: sketchOrigin.styles,
      };
    }
    const sj = config.data?.sketch_jobs;
    if (!lastId || !sj) return null;
    return {
      upload_id: lastId,
      garment_type: sj.default_garment_type,
      styles: sj.default_styles,
    };
  };
  const regenerate = () => {
    const body = sketchBody();
    if (!body) {
      router.push("/");
      return;
    }
    void createSketch.start(body);
  };
  const onAction = (a: JobErrorAction) => {
    if (a === "retry") regenerate();
    else startOver();
  };

  if (
    expiredOnCreate ||
    (jobQuery.isError &&
      isApiProblem(jobQuery.error) &&
      jobQuery.error.code === "not_found")
  ) {
    return <ExpiredView onStartOver={startOver} />;
  }
  if (!job) {
    if (jobQuery.isError) {
      return (
        <>
          <GlobalBanner />
          <p role="alert">Can&apos;t load this job right now.</p>
        </>
      );
    }
    return <p className="muted">Loading…</p>;
  }
  if (wrongType) return null;

  if (job.status === "failed")
    return <FailedView kind="sketch" job={job} onAction={onAction} />;
  if (job.status === "canceled") {
    return (
      <CanceledView
        kind="sketch"
        canRetry={!!sketchBody()}
        onRetry={regenerate}
        onStartOver={startOver}
      />
    );
  }

  if (job.status === "queued" || job.status === "running") {
    const total = sketchOrigin
      ? (Math.min(3, Math.max(1, sketchOrigin.styles.length)) as 1 | 2 | 3)
      : inferSketchTotal(Math.max(job.progress, events.event?.progress ?? 0));
    const preview =
      flow.localPreview?.objectUrl ?? uploadQuery.data?.preview_url ?? null;
    return (
      <Card as="section" roomy className={styles.stage}>
        <div>
          <p className="eyebrow">Step 2 of 3</p>
          <h1 className="h1">Drawing your flat sketches</h1>
        </div>
        <GlobalBanner />
        <ScanPreview src={preview} alt="Your photo" />
        <SketchProgress
          job={job}
          event={events.event}
          total={total}
          polling={events.mode === "polling"}
          onCancel={() => void cancel.cancel()}
          cancelPending={cancel.isPending}
        />
      </Card>
    );
  }

  if (!isSuccess(job)) return <ExpiredView onStartOver={startOver} />;
  const result = job.result;
  const vc = config.data?.vector_options;
  const options = vopts ?? vc?.defaults;

  const convert = () => {
    const option = result.options.find((o) => o.id === selectedId);
    if (!option || !vc || !options) return;
    void createVector.start(
      {
        source: { type: "sketch_option", sketch_option_id: option.id },
        options: vectorOptionsBody(vc.defaults, options, vc.formats),
      },
      {
        sketchJobId: jobId,
        style: option.style,
        sourceImageUrl: option.image_url,
      },
    );
  };

  return (
    <SketchChooser
      result={result}
      selectedId={selectedId}
      onSelect={setSelectedId}
      remainingToday={createSketch.remainingToday}
      busy={
        createVector.isPending ||
        createSketch.isPending ||
        banner.primaryBlockedUntil !== null
      }
      onRegenerate={regenerate}
      onConvert={convert}
      onRefreshImage={async (id) => {
        try {
          return (await sketchOption.refresh(id)).image_url;
        } catch {
          return null;
        }
      }}
      vectorOptions={
        vc && options ? (
          <VectorOptionsForm
            formats={vc.formats}
            value={options}
            onChange={setVopts}
            compact
          />
        ) : (
          <p className="muted">Loading…</p>
        )
      }
    />
  );
}

function isSuccess(job: Job): job is Job & { result: SketchResult } {
  return job.status === "succeeded" && isSketchResult(job.result);
}
