import js from "@eslint/js";
import eslintPluginPrettier from "eslint-plugin-prettier/recommended";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import tseslint from "typescript-eslint";

export default tseslint.config(
  { ignores: ["dist", ".output", ".vinxi", "src/routeTree.gen.ts"] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ["**/*.{ts,tsx}"],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "no-restricted-imports": "off",
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "server-only",
              message:
                "TanStack Start does not use the Next.js `server-only` package. Rename the module to `*.server.ts` or mark it with `@tanstack/react-start/server-only`.",
            },
          ],
          patterns: [
            {
              group: ["**/*.server"],
              allowTypeImports: true,
              message:
                "Server code must not reach the browser. Use `await import()` inside a createServerFn handler in `*.functions.ts`.",
            },
          ],
        },
      ],
      "no-restricted-properties": [
        "error",
        {
          object: "process",
          property: "env",
          message: "Settings and secrets are read in `*.server.ts` files only.",
        },
      ],
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      // tsconfig.json reports unused code (noUnusedLocals, noUnusedParameters).
      "@typescript-eslint/no-unused-vars": "off",
    },
  },
  {
    // Shared blocks export small helpers and variants next to the component on purpose.
    files: ["src/components/**/*.tsx"],
    rules: { "react-refresh/only-export-components": "off" },
  },
  {
    // Code that runs on the server or in a terminal, never in the browser.
    files: [
      "**/*.server.ts",
      "**/*.test.ts",
      "src/server.ts",
      "src/routes/api/**",
      "scripts/**",
      "*.config.ts",
    ],
    languageOptions: { globals: globals.node },
    rules: {
      "@typescript-eslint/no-restricted-imports": "off",
      "no-restricted-properties": "off",
    },
  },
  eslintPluginPrettier,
);
