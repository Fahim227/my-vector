"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { skipToken, useQuery } from "@tanstack/react-query";
import { Badge, Button, Icon, StepTracker } from "@/ui";
import type { Job } from "@/lib/api/types";
import { useFlow } from "./FlowProvider";
import styles from "./AppHeader.module.css";

type Route =
  { name: "home" | "other" } | { name: "sketches" | "vectors"; id: string };

function parseRoute(pathname: string): Route {
  const m = pathname.match(/^\/(sketches|vectors)\/([^/]+)/);
  if (m) return { name: m[1] as "sketches" | "vectors", id: m[2] ?? "" };
  return { name: pathname === "/" ? "home" : "other" };
}

export function AppHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const flow = useFlow();
  const route = parseRoute(pathname);
  const jobId = "id" in route ? route.id : "";
  // Reactive read of the job cache (no fetch).
  const job = useQuery<Job>({
    queryKey: ["job", jobId],
    queryFn: skipToken,
  }).data;

  const origin = jobId ? flow.origins[jobId] : undefined;
  const flowA =
    route.name === "sketches" ||
    (origin?.kind === "vector" && origin.source.type === "sketch_option") ||
    (route.name === "home" && flow.mode === "photo");
  const steps = flowA
    ? ["Upload", "Choose sketch", "Vector"]
    : ["Upload", "Vector"];
  let current = 0;
  if (route.name === "sketches") current = 1;
  if (route.name === "vectors") current = flowA ? 2 : 1;
  const allDone = route.name === "vectors" && job?.status === "succeeded";

  const startOver = () => {
    flow.reset();
    router.push("/");
  };

  return (
    <header className={styles.hdr}>
      <div className={styles.in}>
        <Link href="/" className={styles.brand} onClick={() => flow.reset()}>
          <span className={styles.mark}>
            <Icon name="draw" fill />
          </span>
          Flat to Vector
          {process.env.NEXT_PUBLIC_APP_ENV !== "production" ? (
            <Badge tone="amber">Prototype / dev</Badge>
          ) : null}
        </Link>
        {route.name !== "other" ? (
          <StepTracker steps={steps} current={current} allDone={allDone} />
        ) : null}
        <div className={styles.tools}>
          <nav aria-label="Main">
            <Link
              href="/my-vectors"
              className={styles.link}
              aria-current={pathname === "/my-vectors" ? "page" : undefined}
            >
              My Vectors
            </Link>
          </nav>
          {jobId ? (
            <Button
              variant="secondary"
              size="sm"
              icon="restart_alt"
              onClick={startOver}
            >
              Start over
            </Button>
          ) : null}
        </div>
      </div>
    </header>
  );
}
