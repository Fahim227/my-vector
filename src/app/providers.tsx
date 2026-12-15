"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BannerProvider, FlowProvider } from "@/features/jobs";
import { isApiProblem } from "@/lib/api/problem";

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (failures, error) =>
          !(isApiProblem(error) && error.status >= 400 && error.status < 500) &&
          failures < 2,
        refetchOnWindowFocus: false,
      },
      mutations: { retry: 0 },
    },
  });
}

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(makeQueryClient);
  return (
    <QueryClientProvider client={client}>
      <FlowProvider>
        <BannerProvider>{children}</BannerProvider>
      </FlowProvider>
    </QueryClientProvider>
  );
}
