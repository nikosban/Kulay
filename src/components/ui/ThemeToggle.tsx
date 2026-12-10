import type { AppearanceMode } from '../../contexts/ThemeContext'
import { SegmentedControl } from '../../ui'

interface Props {
  appearance: AppearanceMode
  onChange: (appearance: AppearanceMode) => void
}

const OPTIONS = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
] as const

export function ThemeToggle({ appearance, onChange }: Props) {
  return (
    <SegmentedControl
      aria-label="Appearance"
      prefix="Appearance"
      options={OPTIONS}
      value={appearance}
      onChange={onChange}
    />
  )
}
