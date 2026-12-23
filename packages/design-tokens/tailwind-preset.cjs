/**
 * Tailwind CSS v3 preset for NativeWind (mobile). Mirrors src/theme.css.
 * Plain CommonJS so tailwind.config.js can require it without a TS loader.
 */
const colors = {
  primary: { DEFAULT: "#6c5ce7", 600: "#5b4bd8", blue: "#5146e5", soft: "#8b7cf6", light: "#f0eeff", 50: "#f6f5ff" },
  background: "#f8f8ff",
  card: "#ffffff",
  line: { DEFAULT: "#eeeef6", strong: "#e2e2ef" },
  ink: { DEFAULT: "#15152b", soft: "#3b3b55" },
  muted: { DEFAULT: "#858598", light: "#b4b4c4" },
  success: { DEFAULT: "#65c69a", 600: "#3fae7c", light: "#eaf7f1" },
  warning: { DEFAULT: "#ffb65c", 600: "#f29b2e", light: "#fff4e6" },
  danger: { DEFAULT: "#f16b7c", 600: "#e04b5e", light: "#fdeef0" },
  info: { DEFAULT: "#6496f5", 600: "#4479e6", light: "#edf3fe" },
  night: { DEFAULT: "#1c1553", 2: "#2d2280" },
};

module.exports = {
  theme: {
    extend: {
      colors,
      borderRadius: { card: "16px", control: "10px" },
      fontFamily: {
        sans: ["Inter_400Regular"],
        medium: ["Inter_500Medium"],
        semibold: ["Inter_600SemiBold"],
        bold: ["Inter_700Bold"],
        extrabold: ["Inter_800ExtraBold"],
      },
    },
  },
};
