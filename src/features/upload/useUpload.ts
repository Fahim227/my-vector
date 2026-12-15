"use client";

import { useQuery } from "@tanstack/react-query";
import { getUpload } from "@/lib/api/client";
import type { ApiProblem } from "@/lib/api/problem";
import type { Upload } from "@/lib/api/types";

export function useUpload(id: string | null) {
  return useQuery<Upload, ApiProblem>({
    queryKey: ["upload", id],
    queryFn: () => getUpload(id as string),
    enabled: !!id,
  });
}
