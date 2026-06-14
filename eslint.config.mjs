import js from "@eslint/js";
import tsParser from "@typescript-eslint/parser";
import i18next from "eslint-plugin-i18next";

export default [
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "research/**",
      "supabase/**",
      "public/**",
      ".claude/**",
      "*.cjs",
    ],
  },
  // Plain JS / config files keep the existing recommended ruleset. Scoped to
  // JS so the TypeScript/JSX block below is the only thing that lints .tsx
  // (js.configs.recommended would otherwise fire no-undef across every React
  // component now that .tsx files are being linted at all).
  {
    files: ["**/*.{js,mjs}"],
    ...js.configs.recommended,
  },
  {
    files: ["**/*.{js,mjs}"],
    rules: {
      "no-unused-vars": "off",
    },
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: {
        console: "readonly",
        process: "readonly",
        Buffer: "readonly",
        setTimeout: "readonly",
        clearTimeout: "readonly",
        setInterval: "readonly",
        clearInterval: "readonly",
        URL: "readonly",
        URLSearchParams: "readonly",
        fetch: "readonly",
        Request: "readonly",
        Response: "readonly",
        Headers: "readonly",
        FormData: "readonly",
        crypto: "readonly",
        TextEncoder: "readonly",
        TextDecoder: "readonly",
      },
    },
  },
  // i18n enforcement (AST-based, replaces the old regex adoption ratchet):
  // no hardcoded user-facing strings in app/components JSX. Catches JSX text
  // nodes and the user-facing attributes; strings routed through t() (an
  // expression, not JSX text) pass. Decorative glyphs, all-caps tokens, and
  // punctuation/number-only text are excluded by the plugin's `words` default.
  {
    files: ["app/**/*.tsx", "components/**/*.tsx"],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        ecmaFeatures: { jsx: true },
        sourceType: "module",
      },
    },
    plugins: { i18next },
    rules: {
      "i18next/no-literal-string": [
        "error",
        {
          mode: "jsx-only",
          // Validate only the user-facing text attributes; every other
          // attribute (className, style, href, role, value, …) and its nested
          // expression literals are skipped.
          "jsx-attributes": {
            include: ["placeholder", "aria-label", "alt", "title"],
          },
          // Non-text string literals that can legitimately sit inside JSX
          // expressions. Anchored full-matches.
          words: {
            exclude: [
              /^[\p{P}\p{S}\p{N}\s]+$/u, // glyphs/symbols/numbers/punctuation/whitespace only (→ ✓ ✗ ▶ 🔊 · ♪, "100")
              /^[A-C][12]$/, // CEFR band codes (A1, A2, B1, B2, C1, C2) — scoped, not a blanket all-caps pass
              /^var\(.+\)$/, // CSS custom-property values
              /^(2-digit|numeric|long|short|medium|full|narrow|none)$/, // Intl format tokens
            ],
          },
          // Preserve the plugin's default callee exclusions and add `rich` so
          // t.rich("key", …) message keys aren't flagged like t("key") args.
          callees: {
            exclude: [
              "i18n(ext)?",
              "t",
              "rich",
              "require",
              "addEventListener",
              "removeEventListener",
              "postMessage",
              "getElementById",
              "dispatch",
              "commit",
              "includes",
              "indexOf",
              "endsWith",
              "startsWith",
              // Intl/format methods whose first arg is a BCP-47 locale tag, not UI text.
              "toLocaleDateString",
              "toLocaleTimeString",
              "toLocaleString",
            ],
          },
        },
      ],
    },
  },
];
