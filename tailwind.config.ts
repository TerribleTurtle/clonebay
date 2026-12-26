import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./index.html",
    "./src/App.tsx",
    "./src/routes/**/*.{js,ts,jsx,tsx}",
    "./src/components/**/*.{js,ts,jsx,tsx}",
  ],
  future: {
    hoverOnlyWhenSupported: true,
  },
  theme: {
    // Structural shells use 0px (rounded-none); interactive controls/stamps use 2px (rounded-sm)
    borderRadius: {
      none: "0px",
      sm: "2px",
    },
    boxShadow: {
      none: "0 0 #0000",
    },
    extend: {
      fontFamily: {
        sans: ["var(--font-inter)", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "monospace"],
      },
      colors: {
        canvas: "rgb(var(--surface-canvas) / <alpha-value>)",
        panel: "rgb(var(--surface-panel) / <alpha-value>)",
        elevated: "rgb(var(--surface-elevated) / <alpha-value>)",
        line: "rgb(var(--border-subtle) / <alpha-value>)",
        control: "rgb(var(--border-control) / <alpha-value>)",
        ink: {
          primary: "rgb(var(--ink-primary) / <alpha-value>)",
          secondary: "rgb(var(--ink-secondary) / <alpha-value>)",
          muted: "rgb(var(--ink-muted) / <alpha-value>)",
        },
        accent: {
          DEFAULT: "rgb(var(--accent-interactive) / <alpha-value>)",
          hover: "rgb(var(--accent-interactive-hover) / <alpha-value>)",
          tint: "var(--accent-interactive-tint)",
        },
        status: {
          green: "rgb(var(--status-green) / <alpha-value>)",
          yellow: "rgb(var(--status-yellow) / <alpha-value>)",
          red: "rgb(var(--status-red) / <alpha-value>)",
          offline: "rgb(var(--status-offline) / <alpha-value>)",
          cyan: "rgb(var(--status-cyan) / <alpha-value>)",
        },
        // Legacy aliases retained temporarily until Waves 2-4 complete token migration
        eve: {
          void: "rgb(var(--surface-canvas) / <alpha-value>)",
          cryo: "rgb(var(--accent-interactive) / <alpha-value>)",
          bio: "rgb(var(--status-green) / <alpha-value>)",
          tactical: "rgb(var(--surface-elevated) / <alpha-value>)",
          critical: "rgb(var(--status-red) / <alpha-value>)",
          bg: "rgb(var(--surface-canvas) / <alpha-value>)",
          panel: "rgb(var(--surface-panel) / <alpha-value>)",
          border: "rgb(var(--border-subtle) / <alpha-value>)",
        },
      },
    },
  },
  plugins: [],
};
export default config;
