import { defineConfig, globalIgnores } from "eslint/config";
import next from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";
export default defineConfig([
  ...next,
  ...typescript,
  // Vendored ReUI keeps its upstream external-store and gesture implementation.
  {
    files: ["src/components/reui/**/*.tsx"],
    rules: {
      "react-hooks/refs": "off",
      "react-hooks/purity": "off",
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/exhaustive-deps": "off",
      "@typescript-eslint/no-unused-vars": "off",
    },
  },
  globalIgnores([
    ".next/**",
    ".next-profile/**",
    ".next-rendering/**",
    "next-env.d.ts",
    "performance-results/**",
    "playwright-report/**",
    "test-results/**",
  ]),
]);
