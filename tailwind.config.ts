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
        // Light keys resolve through CSS variables (src/index.css) and switch
        // automatically under .dark, so one class covers both themes. The
        // *-dark keys are kept as literal values for existing dark: twins.
        // ── Surface (Group-Type-Emphasis-State) ───────────────────────────────
        // Layout surfaces
        'surface-page':                       'rgb(var(--surface-page) / <alpha-value>)', // neutral-50  — app/page bg
        'surface-page-dark':                  '#0A0A0A', // neutral-950
        'surface-base':                       'rgb(var(--surface-base) / <alpha-value>)', // white       — cards, header, modals
        'surface-base-dark':                  '#171717', // neutral-900
        'surface-sunken':                     'rgb(var(--surface-sunken) / <alpha-value>)', // neutral-100 — sidebar, detail panels
        'surface-sunken-dark':                '#171717', // neutral-900 (border provides separation)
        'surface-control':                    'rgb(var(--surface-control) / <alpha-value>)', // white       — input fields, small controls
        'surface-control-dark':               '#262626', // neutral-800
        // Neutral interactive states
        'surface-neutral-subtle-hover':       'rgb(var(--surface-neutral-subtle-hover) / <alpha-value>)', // neutral-100
        'surface-neutral-subtle-hover-dark':  '#262626', // neutral-800
        'surface-neutral-subtle-active':      'rgb(var(--surface-neutral-subtle-active) / <alpha-value>)', // neutral-200
        'surface-neutral-subtle-active-dark': '#404040', // neutral-700
        // Primary CTA (inverted: dark bg in light, white bg in dark)
        'surface-neutral-strong-rest':        'rgb(var(--surface-neutral-strong-rest) / <alpha-value>)', // neutral-900
        'surface-neutral-strong-rest-dark':   '#FFFFFF',
        'surface-neutral-strong-hover':       'rgb(var(--surface-neutral-strong-hover) / <alpha-value>)', // neutral-700
        'surface-neutral-strong-hover-dark':  '#E5E5E5', // neutral-200
        // Danger
        'surface-danger-subtle-rest':         'rgb(var(--surface-danger-subtle-rest) / <alpha-value>)', // red-50
        'surface-danger-subtle-rest-dark':    '#450A0A', // red-950

        // ── Foreground (Group-Emphasis) ───────────────────────────────────────
        'fg-base':             'rgb(var(--fg-base) / <alpha-value>)', // neutral-900 — primary text, headings
        'fg-base-dark':        '#FFFFFF',
        'fg-subtle':           'rgb(var(--fg-subtle) / <alpha-value>)', // neutral-700 — secondary text, secondary actions
        'fg-subtle-dark':      '#D4D4D4', // neutral-300
        'fg-muted':            'rgb(var(--fg-muted) / <alpha-value>)', // neutral-500 — labels, icons, captions
        'fg-muted-dark':       '#A3A3A3', // neutral-400
        'fg-placeholder':      'rgb(var(--fg-placeholder) / <alpha-value>)', // neutral-400 — empty states, timestamps
        'fg-placeholder-dark': '#737373', // neutral-500
        'fg-inverted':         'rgb(var(--fg-inverted) / <alpha-value>)', // white       — text on strong surface (CTA)
        'fg-inverted-dark':    '#171717', // neutral-900
        'fg-danger':           'rgb(var(--fg-danger) / <alpha-value>)', // red-500     — destructive actions
        'fg-danger-dark':      '#F87171', // red-400

        // ── Border (bd- prefix avoids "border-border-" double prefix) ─────────
        'bd-base':         'rgb(var(--bd-base) / <alpha-value>)', // neutral-200 — default borders everywhere
        'bd-base-dark':    '#404040', // neutral-700
        'bd-hover':        'rgb(var(--bd-hover) / <alpha-value>)', // neutral-300 — card hover, option hover
        'bd-hover-dark':   '#525252', // neutral-600
        'bd-strong':       'rgb(var(--bd-strong) / <alpha-value>)', // neutral-400 — inline edit inputs, stronger dividers
        'bd-strong-dark':  '#737373', // neutral-500
        'bd-primary':      'rgb(var(--bd-primary) / <alpha-value>)', // neutral-900 — selected/active state
        'bd-primary-dark': '#FFFFFF',
        'bd-danger':       'rgb(var(--bd-danger) / <alpha-value>)', // red-300     — danger context
        'bd-danger-dark':  '#991B1B', // red-800
      },
    },
  },
  plugins: [],
} satisfies Config
