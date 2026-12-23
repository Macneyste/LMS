/**
 * Learnova design tokens. Every surface (web and mobile) reads its colors,
 * radius, spacing, type scale and shadows from here so both clients share
 * one visual language.
 */
export const colors = {
  primary: "#6c5ce7",
  primary600: "#5b4bd8",
  primaryBlue: "#5146e5",
  primarySoft: "#8b7cf6",
  primaryLight: "#f0eeff",
  primary50: "#f6f5ff",

  background: "#f8f8ff",
  card: "#ffffff",
  line: "#eeeef6",
  lineStrong: "#e2e2ef",

  ink: "#15152b",
  inkSoft: "#3b3b55",
  muted: "#858598",
  mutedLight: "#b4b4c4",

  success: "#65c69a",
  success600: "#3fae7c",
  successLight: "#eaf7f1",
  warning: "#ffb65c",
  warning600: "#f29b2e",
  warningLight: "#fff4e6",
  danger: "#f16b7c",
  danger600: "#e04b5e",
  dangerLight: "#fdeef0",
  info: "#6496f5",
  info600: "#4479e6",
  infoLight: "#edf3fe",

  night: "#1c1553",
  night2: "#2d2280",
  white: "#ffffff",
} as const;

export type ColorToken = keyof typeof colors;

export const gradients = {
  brand: { angle: 135, stops: ["#8b7cf6", "#6c5ce7", "#5146e5"], locations: [0, 0.48, 1] },
  night: { stops: ["#3a2c9a", "#2d2280", "#1c1553"], locations: [0, 0.35, 1] },
} as const;

export const radius = {
  sm: 6,
  control: 10,
  md: 12,
  card: 16,
  lg: 20,
  xl: 24,
  pill: 999,
} as const;

/** 4-point spacing scale (px). */
export const spacing = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;

export const typography = {
  fontFamily: "Inter",
  fontFamilyFallback: ["Inter", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
  weights: { regular: "400", medium: "500", semibold: "600", bold: "700", extrabold: "800" },
  size: {
    xs: 12,
    sm: 14,
    base: 16,
    lg: 18,
    xl: 20,
    "2xl": 24,
    "3xl": 30,
  },
  lineHeight: {
    xs: 16,
    sm: 20,
    base: 24,
    lg: 28,
    xl: 28,
    "2xl": 32,
    "3xl": 36,
  },
} as const;

export const shadows = {
  card: "0 1px 2px rgb(21 21 43 / 0.03), 0 6px 24px -8px rgb(108 92 231 / 0.08)",
  pop: "0 12px 40px -12px rgb(21 21 43 / 0.18)",
  fab: "0 10px 24px -6px rgb(108 92 231 / 0.55)",
} as const;

/** React Native equivalents of the web shadows. */
export const nativeShadows = {
  card: {
    shadowColor: "#6c5ce7",
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  pop: {
    shadowColor: "#15152b",
    shadowOpacity: 0.18,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 8,
  },
  fab: {
    shadowColor: "#6c5ce7",
    shadowOpacity: 0.55,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 10 },
    elevation: 10,
  },
} as const;

/** Colors used by charts, in a fixed order, so web and mobile charts match. */
export const chartPalette = [colors.primary, colors.info, colors.success, colors.warning, colors.danger, colors.primarySoft] as const;

/** Tone → color map used for course accents, badges and stat tiles. */
export const tones = {
  primary: { fg: colors.primary, bg: colors.primaryLight },
  info: { fg: colors.info, bg: colors.infoLight },
  success: { fg: colors.success600, bg: colors.successLight },
  warning: { fg: colors.warning600, bg: colors.warningLight },
  danger: { fg: colors.danger600, bg: colors.dangerLight },
} as const;

export type Tone = keyof typeof tones;

export const breakpoints = { sm: 640, md: 768, lg: 1024, xl: 1280, "2xl": 1536 } as const;

export const touchTarget = 44;
