import type { Config } from "tailwindcss";

export default {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        pluto: {
          purple: '#6366F1',
          blue: '#3B82F6',
          dark: '#0C101A',
          gray: '#1F2937',
        }
      },
    },
  },
  plugins: [],
} satisfies Config;