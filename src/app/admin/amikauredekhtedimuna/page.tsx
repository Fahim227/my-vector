import type { Metadata } from "next";
import { AdminJobsScreen } from "@/features/admin";

// Unlisted on purpose: do not link to this route or name it in a robots.txt.
export const metadata: Metadata = {
  title: "All jobs",
  robots: { index: false, follow: false },
};

export default function AdminJobsPage() {
  return <AdminJobsScreen />;
}
