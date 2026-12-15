import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#050b0e",
        card: "#0a141a",
        line: "#162a35",
        brand: "#10b981",
        cyan: "#22d3ee",
        warn: "#f59e0b",
        danger: "#f43f5e",
        violet: "#a78bfa",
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
