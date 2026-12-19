import type { Config } from 'tailwindcss'

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        // UI text
        sans: ['Geist', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        // Code / color values
        mono: ['Geist Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
        // Proportional uppercase numerals — apply via .font-numeric utility
        numeric: ['Geist', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        // Each key resolves through a CSS variable (src/index.css) that switches
        // under .dark, so one class covers both themes.
        // ── Surface (Group-Type-Emphasis-State) ───────────────────────────────
        // Layout surfaces
        'surface-page':                       'rgb(var(--surface-page) / <alpha-value>)', // neutral-50  — app/page bg
        'surface-base':                       'rgb(var(--surface-base) / <alpha-value>)', // white       — cards, header, modals
        'surface-sunken':                     'rgb(var(--surface-sunken) / <alpha-value>)', // neutral-100 — sidebar, detail panels
        'surface-control':                    'rgb(var(--surface-control) / <alpha-value>)', // white       — input fields, small controls
        // Neutral interactive states
        'surface-neutral-subtle-hover':       'rgb(var(--surface-neutral-subtle-hover) / <alpha-value>)', // neutral-100
        'surface-neutral-subtle-active':      'rgb(var(--surface-neutral-subtle-active) / <alpha-value>)', // neutral-200
        // Primary CTA (inverted: dark bg in light, white bg in dark)
        'surface-neutral-strong-rest':        'rgb(var(--surface-neutral-strong-rest) / <alpha-value>)', // neutral-900
        'surface-neutral-strong-hover':       'rgb(var(--surface-neutral-strong-hover) / <alpha-value>)', // neutral-700
        // Danger
        'surface-danger-subtle-rest':         'rgb(var(--surface-danger-subtle-rest) / <alpha-value>)', // red-50

        // ── Foreground (Group-Emphasis) ───────────────────────────────────────
        'fg-base':             'rgb(var(--fg-base) / <alpha-value>)', // neutral-900 — primary text, headings
        'fg-subtle':           'rgb(var(--fg-subtle) / <alpha-value>)', // neutral-700 — secondary text, secondary actions
        'fg-muted':            'rgb(var(--fg-muted) / <alpha-value>)', // neutral-500 — labels, icons, captions
        'fg-placeholder':      'rgb(var(--fg-placeholder) / <alpha-value>)', // neutral-400 — empty states, timestamps
        'fg-inverted':         'rgb(var(--fg-inverted) / <alpha-value>)', // white       — text on strong surface (CTA)
        'fg-danger':           'rgb(var(--fg-danger) / <alpha-value>)', // red-500     — destructive actions

        // ── Border (bd- prefix avoids "border-border-" double prefix) ─────────
        'bd-base':         'rgb(var(--bd-base) / <alpha-value>)', // neutral-200 — default borders everywhere
        'bd-hover':        'rgb(var(--bd-hover) / <alpha-value>)', // neutral-300 — card hover, option hover
        'bd-strong':       'rgb(var(--bd-strong) / <alpha-value>)', // neutral-400 — inline edit inputs, stronger dividers
        'bd-primary':      'rgb(var(--bd-primary) / <alpha-value>)', // neutral-900 — selected/active state
        'bd-danger':       'rgb(var(--bd-danger) / <alpha-value>)', // red-300     — danger context
      },
    },
  },
  plugins: [],
} satisfies Config
