// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require("eslint/config");
const expoConfig = require("eslint-config-expo/flat");
const reactHooks = require("eslint-plugin-react-hooks");

// eslint-config-expo spreads `eslint-plugin-react-hooks`'s recommended rules;
// package.json `overrides` pins that plugin to v7, whose recommended set adds
// the React Compiler's diagnostics. They report code the compiler skips
// (bails out of) and leaves unoptimised. Warn for now, so existing bailouts
// are visible without failing the build; `todo` adds the "not supported yet"
// bailouts (e.g. `try` without `catch`) that aren't in the recommended set.
const KEEP_SEVERITY = new Set([
  "react-hooks/rules-of-hooks",
  "react-hooks/exhaustive-deps",
]);
const reactCompilerWarnings = Object.fromEntries(
  Object.keys(reactHooks.configs.recommended.rules)
    .filter((rule) => !KEEP_SEVERITY.has(rule))
    .concat("react-hooks/todo")
    .map((rule) => [rule, "warn"]),
);

const JEST_GLOBALS = Object.fromEntries(
  [
    "afterAll",
    "afterEach",
    "beforeAll",
    "beforeEach",
    "describe",
    "expect",
    "it",
    "jest",
    "test",
  ].map((name) => [name, "readonly"]),
);

module.exports = defineConfig([
  expoConfig,
  {
    rules: reactCompilerWarnings,
  },
  {
    files: ["tests/**"],
    languageOptions: { globals: JEST_GLOBALS },
  },
  {
    ignores: ["dist/*", "dist-*/", ".expo/"],
  },
]);
