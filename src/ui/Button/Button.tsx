import type { ButtonHTMLAttributes, Ref } from 'react'
import { cx } from '../cx'

/**
 * `primary`, `secondary`, `danger`: dialogs and page-level actions.
 * `outline`: bordered and transparent, for panels. `ghost`: text only.
 * `quiet`: like ghost but fainter, for toolbar and panel icons.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'quiet' | 'danger'
/** `2xs` (24px) and `xs` (28px) are for dense panels and toolbars. */
export type ButtonSize = '2xs' | 'xs' | 'sm' | 'md'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  /** Stretch to the container's width. */
  fullWidth?: boolean
  /** Square button for a single icon. Give it an aria-label or title. */
  iconOnly?: boolean
  /** Low-emphasis destructive action: neutral at rest, red on hover. Not for primary/danger. */
  destructive?: boolean
  ref?: Ref<HTMLButtonElement>
}

const base =
  'inline-flex items-center justify-center gap-1.5 font-medium transition-colors ' +
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bd-strong focus-visible:ring-offset-1 focus-visible:ring-offset-surface-base ' +
  'disabled:opacity-40 disabled:cursor-not-allowed'

function variantClass(variant: ButtonVariant, destructive: boolean): string {
  const hover = (neutral: string) =>
    destructive ? 'enabled:hover:bg-surface-danger-subtle-rest enabled:hover:text-fg-danger' : neutral
  const hoverBorder = destructive ? 'enabled:hover:border-bd-danger' : 'enabled:hover:border-bd-hover'
  switch (variant) {
    case 'primary':
      return 'bg-surface-neutral-strong-rest text-fg-inverted enabled:hover:bg-surface-neutral-strong-hover'
    case 'secondary':
      return cx(
        'border border-bd-base bg-surface-base',
        destructive ? 'text-fg-placeholder enabled:hover:border-bd-danger' : 'text-fg-subtle',
        hover('enabled:hover:bg-surface-neutral-subtle-hover enabled:hover:text-fg-base'),
      )
    case 'outline':
      return cx('border border-bd-base text-fg-muted', hoverBorder, hover('enabled:hover:text-fg-base'))
    case 'ghost':
      return cx('text-fg-muted', hover('enabled:hover:bg-surface-neutral-subtle-hover enabled:hover:text-fg-base'))
    case 'quiet':
      return cx('text-fg-placeholder', hover('enabled:hover:bg-surface-neutral-subtle-active enabled:hover:text-fg-subtle'))
    case 'danger':
      return 'text-fg-danger enabled:hover:bg-surface-danger-subtle-rest'
  }
}

const sizes: Record<ButtonSize, { text: string; icon: string }> = {
  '2xs': { text: 'h-6 px-1.5 text-[9px] rounded', icon: 'h-6 w-6 rounded' },
  xs: { text: 'h-7 px-2 text-[10px] rounded-md', icon: 'h-7 w-7 rounded' },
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
