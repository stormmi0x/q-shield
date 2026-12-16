import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#09090d",
        card: "#111118",
        line: "#222230",
        brand: "#a78bfa",
        accent: "#7c3aed",
        safe: "#10b981",
        cyan: "#38bdf8",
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
