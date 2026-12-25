import type { Metadata } from "next";
import { HistoryScreen } from "@/features/history";

// Unlisted on purpose: do not link to this route or name it in a robots.txt.
export const metadata: Metadata = {
  title: "Jobs",
  robots: { index: false, follow: false },
};

export default function JobHistoryPage() {
  return <HistoryScreen />;
}
