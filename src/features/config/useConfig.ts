"use client";

import { useQuery } from "@tanstack/react-query";
import { getConfig } from "@/lib/api/client";
import type { ApiProblem } from "@/lib/api/problem";
import type { Config } from "@/lib/api/types";

export function useConfig() {
  return useQuery<Config, ApiProblem>({
    queryKey: ["config"],
    queryFn: getConfig,
    staleTime: Infinity,
  });
}
