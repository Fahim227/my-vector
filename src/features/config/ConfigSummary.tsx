"use client";

import { useConfig } from "./useConfig";

/** F0 placeholder: shows what /v1/config says. Replaced by UploadScreen in M3. */
export function ConfigSummary() {
  const { data, isPending, isError } = useConfig();
  if (isPending) return <p className="muted">Loading…</p>;
  if (isError) return <p role="alert">Can&apos;t load the configuration.</p>;
  return (
    <section>
      <h1 className="h1">Flat to Vector</h1>
      <p>
        Formats: <b>{data.vector_options.formats.join(", ")}</b>
      </p>
      <p>
        AI sketches: <b>{data.sketch_jobs.enabled ? "on" : "off"}</b>
      </p>
    </section>
  );
}
