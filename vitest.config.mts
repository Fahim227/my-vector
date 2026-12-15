import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: {
    environment: "jsdom",
    // Same origin as the mocked API so jsdom's XHR does no CORS preflight.
    environmentOptions: { jsdom: { url: "http://api.test/" } },
    setupFiles: ["src/test/setup.ts"],
    include: ["src/**/__tests__/**/*.test.{ts,tsx}"],
    env: {
      NEXT_PUBLIC_API_BASE_URL: "http://api.test",
      NEXT_PUBLIC_APP_ENV: "development",
    },
  },
});
