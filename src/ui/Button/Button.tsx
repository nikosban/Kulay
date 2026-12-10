import type { ButtonHTMLAttributes, Ref } from 'react'
import { cx } from '../cx'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  /** Stretch to the container's width. */
  fullWidth?: boolean
  /** Square button for a single icon. Give it an aria-label or title. */
  iconOnly?: boolean
  /** Secondary/ghost only: hover turns the label red, for low-emphasis destructive actions. */
  destructive?: boolean
  ref?: Ref<HTMLButtonElement>
}

const base =
  'inline-flex items-center justify-center gap-1.5 font-medium transition-colors ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bd-strong focus-visible:ring-offset-1 focus-visible:ring-offset-surface-base ' +
  'disabled:opacity-40 disabled:cursor-not-allowed'

function variantClass(variant: ButtonVariant, destructive: boolean): string {
  const hoverText = destructive ? 'enabled:hover:text-fg-danger' : 'enabled:hover:text-fg-base'
  switch (variant) {
    case 'primary':
      return 'bg-surface-neutral-strong-rest text-fg-inverted enabled:hover:bg-surface-neutral-strong-hover'
    case 'secondary':
      return cx('border border-bd-base bg-surface-base enabled:hover:bg-surface-neutral-subtle-hover', destructive ? 'text-fg-placeholder' : 'text-fg-subtle', hoverText)
    case 'ghost':
      return cx('text-fg-muted enabled:hover:bg-surface-neutral-subtle-hover', hoverText)
    case 'danger':
      return 'text-fg-danger enabled:hover:bg-surface-danger-subtle-rest'
  }
}

const sizes: Record<ButtonSize, { text: string; icon: string }> = {
  sm: { text: 'h-8 px-3 text-xs rounded-md', icon: 'h-8 w-8 rounded-md' },
  md: { text: 'h-9 px-4 text-sm rounded-lg', icon: 'h-9 w-9 rounded-lg' },
}

export function Button({
  variant = 'secondary',
  size = 'md',
  fullWidth = false,
  iconOnly = false,
  destructive = false,
  type = 'button',
  className,
  title,
  'aria-label': ariaLabel,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      title={title}
      aria-label={ariaLabel ?? (iconOnly ? title : undefined)}
      className={cx(
        base,
        variantClass(variant, destructive),
        iconOnly ? sizes[size].icon : sizes[size].text,
        fullWidth && 'w-full',
        className,
      )}
      {...rest}
    />
  )
}
