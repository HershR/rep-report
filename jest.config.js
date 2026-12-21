/** @type {import('jest').Config} */
module.exports = {
  preset: "jest-expo",
  // Tests live outside src/ so Expo Router and Metro never see them.
  roots: ["<rootDir>/tests"],
  testMatch: ["**/*.test.ts", "**/*.test.tsx"],
  globalSetup: "<rootDir>/tests/setup/globalSetup.js",
};
