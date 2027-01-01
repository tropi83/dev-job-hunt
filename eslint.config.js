import { defineConfig, globalIgnores } from "eslint/config";
import tseslint from "typescript-eslint";

const refuseImports = (group, message) => [
  "error",
  { patterns: [{ group, message }] },
];

export default defineConfig(
  globalIgnores([".pnpm-store/"]),
  {
    files: ["**/*.ts", "src/editor/page/*.js"],
    extends: [tseslint.configs.strictTypeChecked],
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      // node:test runs its tests by itself: their promises are not forgotten ones.
      "@typescript-eslint/no-floating-promises": [
        "error",
        {
          allowForKnownSafeCalls: [
            {
              from: "package",
              package: "node:test",
              name: ["describe", "it", "test"],
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/core/**/*.ts"],
    ignores: ["**/*.test.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(?!\\.{1,2}/|node:path$|zod$)",
              message:
                "The core does no I/O: declare a port, and let an adapter implement it.",
            },
            {
              group: ["**/adapters/**", "**/cli/**", "**/messages/**"],
              message: "The core knows no other folder.",
            },
          ],
        },
      ],
      "no-restricted-globals": ["error", "process", "console", "fetch"],
    },
  },
  {
    files: ["src/adapters/**/*.ts"],
    rules: {
      "no-restricted-imports": refuseImports(
        ["**/cli/**", "**/messages/**"],
        "An adapter only knows the ports of the core.",
      ),
    },
  },
  {
    files: ["src/cli/**/*.ts"],
    ignores: ["src/cli/main.ts"],
    rules: {
      "no-restricted-imports": refuseImports(
        ["**/adapters/**"],
        "Only src/cli/main.ts connects the core to the adapters.",
      ),
    },
  },
);
