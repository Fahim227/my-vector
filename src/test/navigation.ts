import { vi } from "vitest";

/** Mutable stand-in for next/navigation, wired up in setup.ts. */
export const navigation = {
  pathname: "/",
  push: vi.fn(),
  replace: vi.fn(),
  back: vi.fn(),
};
