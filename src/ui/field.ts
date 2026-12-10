import { cx } from './cx'

export type FieldSize = 'sm' | 'md'

/** Shared look for text inputs and selects. */
export function controlClass(size: FieldSize, invalid: boolean): string {
  return cx(
    'w-full border bg-surface-control text-fg-base placeholder:text-fg-placeholder outline-none transition-colors focus:ring-2',
    'disabled:opacity-50 disabled:cursor-not-allowed',
    size === 'sm' ? 'rounded-md px-2 py-1.5 text-xs' : 'rounded-lg px-3 py-1.5 text-sm',
    invalid ? 'border-bd-danger focus:ring-bd-danger/30' : 'border-bd-base focus:ring-bd-base',
  )
}

export const labelClass = 'mb-1 block text-[10px] text-fg-muted'
export const hintClass = 'mt-1 text-[10px] text-fg-placeholder'
export const errorClass = 'mt-1 text-[10px] text-fg-danger'
