import type { Config } from "tailwindcss";
import { colors, radius } from "@learnova/design-tokens";

/** Same palette and radii as the web app, read from the shared design tokens. */
export default {
  content: ["./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: colors.primary, 600: colors.primary600, soft: colors.primarySoft, light: colors.primaryLight, 50: colors.primary50 },
        background: colors.background,
        card: colors.card,
        line: { DEFAULT: colors.line, strong: colors.lineStrong },
        ink: { DEFAULT: colors.ink, soft: colors.inkSoft },
        muted: { DEFAULT: colors.muted, light: colors.mutedLight },
        success: { DEFAULT: colors.success, 600: colors.success600, light: colors.successLight },
        warning: { DEFAULT: colors.warning, 600: colors.warning600, light: colors.warningLight },
        danger: { DEFAULT: colors.danger, 600: colors.danger600, light: colors.dangerLight },
        info: { DEFAULT: colors.info, 600: colors.info600, light: colors.infoLight },
        night: { DEFAULT: colors.night, 2: colors.night2 },
      },
      borderRadius: { control: `${radius.control}px`, card: `${radius.card}px` },
      fontFamily: {
        sans: ["Inter_400Regular"],
        medium: ["Inter_500Medium"],
        semibold: ["Inter_600SemiBold"],
        bold: ["Inter_700Bold"],
        extrabold: ["Inter_800ExtraBold"],
      },
    },
  },
  plugins: [],
} satisfies Config;
