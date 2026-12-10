/**
 * Semantic color tokens. Values live in src/index.css as CSS variables
 * (RGB channels); Tailwind exposes each as a color (bg-, text-, border-…).
 */
export type TokenGroup = 'surface' | 'foreground' | 'border'

export interface ColorToken {
  name: string
  group: TokenGroup
  description: string
}

export const COLOR_TOKENS: readonly ColorToken[] = [
  { group: 'surface', name: 'surface-page', description: 'App and page background' },
  { group: 'surface', name: 'surface-base', description: 'Cards, header, modals' },
  { group: 'surface', name: 'surface-sunken', description: 'Sidebar and detail panels' },
  { group: 'surface', name: 'surface-control', description: 'Input fields and small controls' },
  { group: 'surface', name: 'surface-neutral-subtle-hover', description: 'Hover on neutral items' },
  { group: 'surface', name: 'surface-neutral-subtle-active', description: 'Selected / pressed neutral items' },
  { group: 'surface', name: 'surface-neutral-strong-rest', description: 'Primary action (inverted)' },
  { group: 'surface', name: 'surface-neutral-strong-hover', description: 'Primary action hover' },
  { group: 'surface', name: 'surface-danger-subtle-rest', description: 'Destructive action hover / danger tint' },
  { group: 'foreground', name: 'fg-base', description: 'Primary text and headings' },
  { group: 'foreground', name: 'fg-subtle', description: 'Secondary text and actions' },
  { group: 'foreground', name: 'fg-muted', description: 'Labels, icons, captions' },
  { group: 'foreground', name: 'fg-placeholder', description: 'Placeholders, empty states, timestamps' },
  { group: 'foreground', name: 'fg-inverted', description: 'Text on the strong surface' },
  { group: 'foreground', name: 'fg-danger', description: 'Destructive actions and errors' },
  { group: 'border', name: 'bd-base', description: 'Default borders and dividers' },
  { group: 'border', name: 'bd-hover', description: 'Card and option hover' },
  { group: 'border', name: 'bd-strong', description: 'Inline edit inputs, focus rings, strong dividers' },
  { group: 'border', name: 'bd-primary', description: 'Selected / active state' },
  { group: 'border', name: 'bd-danger', description: 'Invalid fields, danger context' },
]

/** The Tailwind utility prefix a token is normally used with. */
export function utilityFor(token: ColorToken): string {
  const prefix = token.group === 'surface' ? 'bg' : token.group === 'foreground' ? 'text' : 'border'
  return `${prefix}-${token.name}`
}

/** "23 23 23" → "#171717" */
export function channelsToHex(channels: string): string {
  const parts = channels.trim().split(/\s+/).map(Number)
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return ''
  return '#' + parts.map((n) => n.toString(16).padStart(2, '0')).join('').toUpperCase()
}
