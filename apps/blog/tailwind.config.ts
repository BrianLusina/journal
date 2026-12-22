import type { Config } from "tailwindcss";
import preset, { uiContentWithoutConsent } from "@journal/ui/tailwind-preset";

// The design system lives in @journal/ui; this config only says where the blog uses its classes.
export default {
  presets: [preset],
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}", "./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}", ...uiContentWithoutConsent],
  prefix: "",
} satisfies Config;
