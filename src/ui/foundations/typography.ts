/**
 * Text styles as they are used across the app today. Compose them as
 * Tailwind classes; they are listed here so the playground can document them.
 */
export interface TextStyle {
  name: string
  className: string
  usage: string
}

export const TEXT_STYLES: readonly TextStyle[] = [
  { name: 'Dialog title', className: 'text-base font-semibold text-fg-base', usage: 'Confirmation dialog titles' },
  { name: 'Heading', className: 'text-sm font-semibold text-fg-base', usage: 'Panel, modal and section titles' },
  { name: 'Body', className: 'text-sm text-fg-subtle', usage: 'Default body copy, option labels' },
  { name: 'Body small', className: 'text-xs text-fg-muted', usage: 'Descriptions, secondary copy, compact buttons' },
  { name: 'Label', className: 'text-[11px] text-fg-muted', usage: 'Lists, inspector rows' },
  { name: 'Caption', className: 'text-[10px] text-fg-placeholder', usage: 'Field labels, hints, timestamps' },
  { name: 'Overline', className: 'text-[10px] font-semibold uppercase tracking-wide text-fg-placeholder', usage: 'Section headers inside panels' },
  { name: 'Micro', className: 'text-[9px] text-fg-placeholder', usage: 'Chart axes, swatch step labels' },
  { name: 'Value', className: 'font-mono text-[11px] text-fg-base', usage: 'Hex codes and color values' },
  { name: 'Metric', className: 'text-lg font-semibold tabular-nums text-fg-base', usage: 'Counts and summary numbers' },
]

export const FONT_FAMILIES = [
  { name: 'Geist', className: 'font-sans', usage: 'All UI text' },
  { name: 'Geist Mono', className: 'font-mono', usage: 'Code and color values' },
  { name: 'Geist numeric', className: 'font-numeric', usage: 'Proportional lining numerals' },
] as const

/** Every font size in use, smallest first. Pixel sizes are one-offs outside Tailwind's scale. */
export const FONT_SIZES = [
  'text-[8px]', 'text-[9px]', 'text-[10px]', 'text-[11px]', 'text-xs', 'text-[12px]', 'text-[13px]',
  'text-sm', 'text-base', 'text-lg', 'text-xl',
] as const

export const FONT_WEIGHTS = [
  { name: 'Regular', className: 'font-normal' },
  { name: 'Medium', className: 'font-medium' },
  { name: 'Semibold', className: 'font-semibold' },
] as const
