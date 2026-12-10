import type { ReactNode } from 'react'
import { cx } from '../cx'

export interface SegmentedOption<T extends string> {
  value: T
  label: ReactNode
}

export interface SegmentedControlProps<T extends string> {
  options: readonly SegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  'aria-label': string
  /** `subtle`: bordered group with a tinted active segment. `strong`: pills with an inverted active segment. */
  variant?: 'subtle' | 'strong'
  /** Inline label shown before the segments (subtle variant). */
  prefix?: ReactNode
  fullWidth?: boolean
  className?: string
}

export function SegmentedControl<T extends string>({
  options, value, onChange, 'aria-label': ariaLabel, variant = 'subtle', prefix, fullWidth = false, className,
}: SegmentedControlProps<T>) {
  const strong = variant === 'strong'
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cx(
        'flex items-center',
        strong ? 'gap-1' : 'overflow-hidden rounded-lg border border-bd-base',
        fullWidth && 'w-full',
        className,
      )}
    >
      {prefix && <span className="select-none px-2 text-[10px] text-fg-placeholder">{prefix}</span>}
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            aria-pressed={active}
            className={cx(
              'transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-bd-strong',
              fullWidth && 'flex-1',
              strong
                ? cx('rounded-lg py-1.5 px-3 text-xs font-medium', active
                    ? 'bg-surface-neutral-strong-rest text-fg-inverted'
                    : 'text-fg-muted hover:bg-surface-neutral-subtle-hover')
                : cx('h-7 px-2 text-[10px]', active
                    ? 'bg-surface-neutral-subtle-active text-fg-base'
                    : 'text-fg-placeholder hover:text-fg-subtle'),
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
