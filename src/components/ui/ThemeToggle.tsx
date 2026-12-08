import type { AppearanceMode } from '../../contexts/ThemeContext'

interface Props {
  appearance: AppearanceMode
  onChange: (appearance: AppearanceMode) => void
}

const OPTIONS: Array<{ value: AppearanceMode; label: string }> = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
]

export function ThemeToggle({ appearance, onChange }: Props) {
  return (
    <div
      role="group"
      aria-label="Appearance"
      className="flex items-center rounded-lg border border-bd-base dark:border-bd-base-dark overflow-hidden"
    >
      <span className="px-2 text-[10px] text-fg-placeholder dark:text-fg-placeholder-dark select-none">
        Appearance
      </span>
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          aria-pressed={appearance === option.value}
          className={`h-7 px-2 text-[10px] transition-colors ${
            appearance === option.value
              ? 'bg-surface-neutral-subtle-active dark:bg-surface-neutral-subtle-active-dark text-fg-base dark:text-fg-base-dark'
              : 'text-fg-placeholder dark:text-fg-placeholder-dark hover:text-fg-subtle dark:hover:text-fg-subtle-dark'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
