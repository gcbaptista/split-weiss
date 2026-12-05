import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettierConfig from "eslint-config-prettier";
import simpleImportSort from "eslint-plugin-simple-import-sort";

/** Requires a leading `@file` comment that states the module's scope. */
const requireFileOverview = {
  meta: { type: "suggestion", schema: [] },
  create(context) {
    return {
      Program(node) {
        const [first] = context.sourceCode.getAllComments();
        const isLeading = first && first.range[0] <= (node.body[0]?.range[0] ?? Infinity);
        if (!isLeading || !first.value.includes("@file")) {
          context.report({
            loc: { line: 1, column: 0 },
            message: "Start the file with a /** @file … */ comment describing its scope.",
          });
        }
      },
    };
  },
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  prettierConfig,
  {
    plugins: { "simple-import-sort": simpleImportSort },
    rules: {
      "simple-import-sort/imports": "error",
      "simple-import-sort/exports": "error",
      "no-restricted-syntax": [
        "error",
        {
          selector: "ImportNamespaceSpecifier",
          message: "Wildcard imports are not allowed. Import named exports instead.",
        },
      ],
    },
  },
  {
    files: ["src/lib/**/*.ts", "src/hooks/**/*.ts", "src/app/actions/**/*.ts"],
    ignores: ["**/*.test.ts"],
    plugins: { local: { rules: { "require-file-overview": requireFileOverview } } },
    rules: { "local/require-file-overview": "error" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
