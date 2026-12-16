import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#0b0d14",
        card: "#121521",
        line: "#23283d",
        brand: "#818cf8",
        accent: "#6366f1",
        safe: "#10b981",
        cyan: "#38bdf8",
        warn: "#f59e0b",
        danger: "#f43f5e",
        violet: "#a5b4fc",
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
