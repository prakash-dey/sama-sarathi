// Project lint rules. Owned by the reviewer. See docs/CODER_GUIDE.md "Code quality rules".
import js from "@eslint/js";
import tseslint from "typescript-eslint";

/** Short names allowed only where they ARE the domain term. */
const ALLOWED_SHORT_NAMES = ["x", "y", "en", "hi", "id", "os", "at", "ok", "_"];

export default tseslint.config(
  { ignores: ["**/node_modules/**", "**/dist/**", "**/coverage/**", "**/src-tauri/target/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx,mjs}"],
    rules: {
      // Meaningful names: no c, d, e, i, s, t, ... (product-owner rule).
      "id-length": ["error", { min: 3, properties: "never", exceptions: ALLOWED_SHORT_NAMES }],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-non-null-assertion": "warn",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
      "no-magic-numbers": "off",
      "prefer-const": "error",
      eqeqeq: ["error", "always"],
    },
  },
  {
    // Tests may use non-null assertions on known fixtures.
    files: ["**/*.test.{ts,tsx}"],
    rules: { "@typescript-eslint/no-non-null-assertion": "off" },
  },
  {
    files: ["scripts/**/*.mjs"],
    languageOptions: { globals: { process: "readonly", console: "readonly" } },
  },
);
