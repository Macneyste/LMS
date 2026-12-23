// Shared flat ESLint config. Apps call `learnova({ react: true })` and may append rules.
import js from "@eslint/js";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";
import tseslint from "typescript-eslint";

export function learnova({ react = false, node = false, ignores = [] } = {}) {
  return tseslint.config(
    { ignores: ["**/dist/**", "**/coverage/**", "**/generated/**", "**/.expo/**", "**/node_modules/**", ...ignores] },
    js.configs.recommended,
    ...tseslint.configs.recommended,
    {
      languageOptions: {
        ecmaVersion: 2023,
        globals: { ...(react ? globals.browser : {}), ...(node ? globals.node : {}) },
      },
      rules: {
        "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", destructuredArrayIgnorePattern: "^_" }],
        "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
        "@typescript-eslint/no-explicit-any": "error",
        "no-console": ["warn", { allow: ["warn", "error"] }],
        eqeqeq: ["error", "smart"],
      },
    },
    ...(react
      ? [
          {
            files: ["**/*.{ts,tsx}"],
            plugins: { "react-hooks": reactHooks, "react-refresh": reactRefresh },
            rules: {
              ...reactHooks.configs.recommended.rules,
              "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
            },
          },
        ]
      : []),
  );
}

export default learnova({ node: true });
