import { SketchJobScreen } from "@/features/sketches";

export default async function SketchJobPage({
  params,
}: {
  params: Promise<{ jobId: string }>;
}) {
  const { jobId } = await params;
  return <SketchJobScreen key={jobId} jobId={jobId} />;
}
