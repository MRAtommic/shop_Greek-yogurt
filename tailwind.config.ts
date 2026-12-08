import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        cream: {
          50: "#FFFDF9",
          100: "#FBF6EE",
          200: "#F3EADA",
          300: "#E8DBC5",
        },
        caramel: {
          50: "#FDF2EC",
          100: "#F9DFD0",
          400: "#D87A4E",
          500: "#C45D32",
          600: "#A84A23",
          700: "#85381A",
        },
        honey: {
          50: "#FFF9E8",
          100: "#FCECC2",
          400: "#EBB042",
          500: "#D99626",
          600: "#B87A17",
        },
        cocoa: {
          400: "#8C6F5B",
          500: "#6B503E",
          700: "#4A2F1E",
          800: "#3A2214",
          900: "#28160C",
        },
        sage: {
          50: "#EFF5F0",
          100: "#DCEADF",
          600: "#456F52",
          700: "#34573F",
        },
        berry: {
          50: "#FDF0F0",
          100: "#FADADA",
          600: "#B93D3D",
          700: "#942C2C",
        },
      },
      fontFamily: {
        sans: ["var(--font-anuphan)", "system-ui", "sans-serif"],
        cute: ["var(--font-mali)", "var(--font-anuphan)", "sans-serif"],
        serif: ["var(--font-fraunces)", "Georgia", "serif"],
      },
      boxShadow: {
        soft: "0 4px 20px -2px rgba(74, 47, 30, 0.06), 0 1px 3px rgba(74, 47, 30, 0.04)",
        card: "0 8px 28px -6px rgba(74, 47, 30, 0.09), 0 2px 6px rgba(74, 47, 30, 0.04)",
        float: "0 14px 36px -8px rgba(74, 47, 30, 0.16)",
      },
      borderRadius: {
        "2xl": "1.15rem",
        "3xl": "1.6rem",
      },
    },
  },
  plugins: [],
};

export default config;
