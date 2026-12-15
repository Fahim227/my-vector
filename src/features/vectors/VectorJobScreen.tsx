"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/ui";
import {
  CanceledView,
  ExpiredView,
  FailedView,
  GlobalBanner,
  ScanPreview,
  readLastUpload,
  useCancelJob,
  useFlow,
  useJob,
  useJobEvents,
  type JobErrorAction,
} from "@/features/jobs";
import { isApiProblem } from "@/lib/api/problem";
import {
  isVectorResult,
  type Job,
  type VectorJobCreate,
  type VectorResult,
} from "@/lib/api/types";
import { ConvertProgress } from "./ConvertProgress";
import { ResultView } from "./ResultView";
import { useCreateVectorJob } from "./useCreateVectorJob";
import styles from "./Vectors.module.css";

export function VectorJobScreen({ jobId }: { jobId: string }) {
  const router = useRouter();
  const flow = useFlow();
  const [expiredOnCreate, setExpiredOnCreate] = useState(false);
  const events = useJobEvents(jobId);
  const jobQuery = useJob(jobId, {
    pollMs: events.mode === "polling" ? 2000 : false,
  });
  const cancel = useCancelJob(jobId);
  const create = useCreateVectorJob({
    onCreated: (j) => {
      flow.setUploadIntent(null);
      router.push(`/vectors/${j.id}`);
    },
    onNotFound: () => setExpiredOnCreate(true),
  });

  const job = jobQuery.data;
  const wrongType = !!job && job.type !== "vector";
  useEffect(() => {
    if (wrongType) router.replace(`/sketches/${jobId}`);
  }, [wrongType, router, jobId]);

  const startOver = () => {
    flow.reset();
    router.push("/");
  };

  const origin = flow.origins[jobId];
  const vectorOrigin = origin?.kind === "vector" ? origin : undefined;
  const last = typeof window === "undefined" ? null : readLastUpload();

  /** Source and options for "Try again": the recorded origin, else the last flat-sketch upload. */
  const retryBody = (svgOnly: boolean): VectorJobCreate | null => {
    const base: VectorJobCreate | null = vectorOrigin
      ? { source: vectorOrigin.source, options: vectorOrigin.options }
      : last && last.mode === "flat_sketch"
        ? { source: { type: "upload", upload_id: last.id } }
        : null;
    if (!base) return null;
    return svgOnly
      ? { ...base, options: { ...base.options, formats: ["svg"] } }
      : base;
  };
  const retry = (svgOnly = false) => {
    const body = retryBody(svgOnly);
    if (!body) {
      flow.reset();
      router.push("/");
      return;
    }
    void create.start(body, {
      sketchJobId: vectorOrigin?.sketchJobId,
      style: vectorOrigin?.style,
      sourceImageUrl: vectorOrigin?.sourceImageUrl,
    });
  };
  const onAction = (a: JobErrorAction) => {
    if (a === "retry") retry();
    else if (a === "retrySvgOnly") retry(true);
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

  if (job.status === "failed") {
    return <FailedView kind="vector" job={job} onAction={onAction} />;
  }
  if (job.status === "canceled") {
    return (
      <CanceledView
        kind="vector"
        canRetry={!!retryBody(false)}
        onRetry={() => retry()}
        onStartOver={startOver}
      />
    );
  }

  const fromSketch = vectorOrigin?.source.type === "sketch_option";
  const sourceImage =
    vectorOrigin?.sourceImageUrl ?? flow.localPreview?.objectUrl ?? null;

  if (job.status === "queued" || job.status === "running") {
    return (
      <Card as="section" roomy className={styles.stage}>
        <div>
          <p className="eyebrow">
            {fromSketch ? "Step 3 of 3" : "Step 2 of 2"}
          </p>
          <h1 className="h1">Converting to vector</h1>
        </div>
        <GlobalBanner />
        <ScanPreview src={sourceImage} alt="Image being vectorised" />
        <ConvertProgress
          job={job}
          event={events.event}
          polling={events.mode === "polling"}
          onCancel={() => void cancel.cancel()}
          cancelPending={cancel.isPending}
        />
      </Card>
    );
  }

  if (!isSuccess(job)) return <ExpiredView onStartOver={startOver} />;
  return (
    <ResultView
      job={job}
      origin={origin}
      onOtherOptions={() => {
        flow.setMode("flat_sketch");
        flow.setUploadIntent({ restore: true, optionsOpen: true });
        router.push("/");
      }}
      onTryAnotherStyle={
        vectorOrigin?.sketchJobId
          ? () => router.push(`/sketches/${vectorOrigin.sketchJobId}`)
          : undefined
      }
      onNewImage={startOver}
    />
  );
}

function isSuccess(job: Job): job is Job & { result: VectorResult } {
  return job.status === "succeeded" && isVectorResult(job.result);
}
