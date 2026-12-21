/** @type {import('jest').Config} */
module.exports = {
  preset: "jest-expo",
  // Tests live outside src/ so Expo Router and Metro never see them.
  roots: ["<rootDir>/tests"],
  testMatch: ["**/*.test.ts", "**/*.test.tsx"],
  globalSetup: "<rootDir>/tests/setup/globalSetup.js",
  // jest-expo's default list, plus the UI packages that ship untranspiled
  // JSX/ESM, for the component tests.
  // jest-expo resolves the "react-native" export, which for lucide is an
  // untransformed .mjs build; its CommonJS build works as is.
  moduleNameMapper: {
    "^lucide-react-native$":
      "<rootDir>/node_modules/lucide-react-native/dist/cjs/lucide-react-native.js",
  },
  transformIgnorePatterns: [
    "node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@rn-primitives/.*|nativewind|react-native-css-interop|sonner-native|@shopify/flash-list)",
  ],
};
