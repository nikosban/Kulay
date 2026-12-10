import { useState } from 'react'
import { definePlayground } from '../../playground/types'
import { SegmentedControl } from './SegmentedControl'

const OPTIONS = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
] as const

function Demo(props: { variant: 'subtle' | 'strong'; prefix: string; fullWidth: boolean }) {
  const [value, setValue] = useState<(typeof OPTIONS)[number]['value']>('light')
  return (
    <div className={props.fullWidth ? 'w-80' : undefined}>
      <SegmentedControl
        aria-label="Demo"
        options={OPTIONS}
        value={value}
        onChange={setValue}
        variant={props.variant}
        prefix={props.prefix || undefined}
        fullWidth={props.fullWidth}
      />
    </div>
  )
}

export default definePlayground({
  name: 'SegmentedControl',
  description: 'Pick one of a few options. Buttons expose aria-pressed.',
  controls: {
    variant: { type: 'select', options: ['subtle', 'strong'], default: 'subtle' },
    prefix: { type: 'text', default: 'Appearance' },
    fullWidth: { type: 'boolean', default: false },
  },
  render: (v) => <Demo variant={v.variant as 'subtle' | 'strong'} prefix={v.prefix} fullWidth={v.fullWidth} />,
})
