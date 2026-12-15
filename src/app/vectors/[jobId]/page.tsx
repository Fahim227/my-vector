import { VectorJobScreen } from "@/features/vectors";

export default async function VectorJobPage({
  params,
}: {
  params: Promise<{ jobId: string }>;
}) {
  const { jobId } = await params;
  return <VectorJobScreen key={jobId} jobId={jobId} />;
}
