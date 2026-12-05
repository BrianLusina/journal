import path from "path";
import type { Config } from "tailwindcss";
import tailwindcssAnimate from "tailwindcss-animate";

/**
 * The files of this package that use Tailwind classes. Tailwind only generates the classes it finds
 * in `content`, so every app adds these to its own: `content: [...appGlobs, ...uiContent]`.
 */
export const uiContent = [path.join(__dirname, "src", "**", "*.{ts,tsx}")];

/**
 * uiContent without the consent banner, the site chrome and the shared contact form, for the blog: it
 * adopts them after cutover, and until then its CSS must not change. (Tailwind applies a `!` pattern
 * to the whole list, so the opt-out has to be its own list rather than something apps/sites adds back.)
 */
export const uiContentWithoutConsent = [
  ...uiContent,
  ...["consent", "site-chrome", "contact"].map(folder => `!${path.join(__dirname, "src", folder, "**")}`),
];

/**
 * The design system as a Tailwind preset: the tokens in styles.css mapped onto Tailwind's theme.
 * Apps use it with `presets: [preset]` and set their own `content`.
 */
const preset = {
  darkMode: ["class"],
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        serif: ['Merriweather', 'Georgia', 'serif'],
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
    },
  },
  plugins: [tailwindcssAnimate],
} satisfies Partial<Config>;

export default preset;
