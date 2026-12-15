import type { ReactElement } from "react";
import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { navigation } from "./navigation";
import { BannerProvider, FlowProvider } from "@/features/jobs";

export function makeTestClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: 0 },
    },
  });
}

export function renderWithProviders(
  ui: ReactElement,
  opts: { pathname?: string; client?: QueryClient } = {},
) {
  navigation.pathname = opts.pathname ?? "/";
  navigation.push.mockReset();
  navigation.replace.mockReset();
  const client = opts.client ?? makeTestClient();
  const utils = render(
    <QueryClientProvider client={client}>
      <FlowProvider>
        <BannerProvider>{ui}</BannerProvider>
      </FlowProvider>
    </QueryClientProvider>,
  );
  return { ...utils, client };
}
