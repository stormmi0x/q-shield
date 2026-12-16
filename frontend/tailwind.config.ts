import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#070711",
        card: "#0e0f1c",
        line: "#22243d",
        brand: "#a78bfa",
        safe: "#10b981",
        cyan: "#22d3ee",
        warn: "#f59e0b",
        danger: "#f43f5e",
        violet: "#c4b5fd",
      },
      fontFamily: {
        sans: ["ui-sans-serif", "system-ui", "Segoe UI", "Roboto", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
