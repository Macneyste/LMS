import { learnova } from "@learnova/config/eslint";

export default [
  ...learnova({ node: true }),
  // Command-line scripts (seed, local database, exports) report progress on stdout.
  { files: ["prisma/**", "scripts/**"], rules: { "no-console": "off" } },
];
