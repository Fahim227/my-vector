import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const features = [
  "config",
  "upload",
  "sketches",
  "vectors",
  "jobs",
  "history",
  "admin",
];

// A feature may import another feature only through its barrel (`@/features/<x>`).
const featureBoundaries = features.map((feature) => ({
  files: [`src/features/${feature}/**/*.{ts,tsx}`],
  rules: {
    "no-restricted-imports": [
      "error",
      {
        patterns: [
          {
            group: features
              .filter((f) => f !== feature)
              .map((f) => `@/features/${f}/*`),
            message:
              "Import another feature only through its public index (@/features/<name>).",
          },
        ],
      },
    ],
  },
}));

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: { "@next/next/no-img-element": "off" },
  },
  ...featureBoundaries,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
  ]),
]);

export default eslintConfig;
