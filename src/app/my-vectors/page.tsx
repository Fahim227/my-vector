import type { Metadata } from "next";
import { MyVectorsScreen } from "@/features/history";

export const metadata: Metadata = {
  title: "My Vectors | Flat to Vector",
  description: "The images you converted in this browser in the last 24 hours.",
};

export default function MyVectorsPage() {
  return <MyVectorsScreen />;
}
