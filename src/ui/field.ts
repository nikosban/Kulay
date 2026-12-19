import { cx } from './cx'

/** `xs` (24px) is for dense panels. */
export type FieldSize = 'xs' | 'sm' | 'md'

const sizes: Record<FieldSize, string> = {
  xs: 'h-6 rounded px-1 text-[10px]',
  sm: 'rounded-md px-2 py-1.5 text-xs',
  md: 'rounded-lg px-3 py-1.5 text-sm',
}

/** Shared look for text inputs and selects. */
export function controlClass(size: FieldSize, invalid: boolean): string {
  return cx(
    'w-full border bg-surface-control text-fg-base placeholder:text-fg-placeholder outline-none transition-colors focus:ring-2',
    'disabled:opacity-50 disabled:cursor-not-allowed',
    sizes[size],
    invalid ? 'border-bd-danger focus:ring-bd-danger/30' : 'border-bd-base focus:ring-bd-base',
  )
}

export const labelClass = 'mb-1 block text-[10px] text-fg-muted'
export const hintClass = 'mt-1 text-[10px] text-fg-placeholder'
export const errorClass = 'mt-1 text-[10px] text-fg-danger'
