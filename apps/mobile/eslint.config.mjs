import { learnova } from "@learnova/config/eslint";

export default [
  ...learnova({ react: true, ignores: ["android/**", "ios/**", "*.config.js", "expo-env.d.ts"] }),
  {
    // Expo Router screens are default exports; React Refresh handles them.
    files: ["app/**/*.tsx"],
    rules: { "react-refresh/only-export-components": "off" },
  },
];
