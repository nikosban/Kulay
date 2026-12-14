import { useState } from 'react'
import { definePlayground } from '../../playground/types'
import { Select } from './Select'
import type { FieldSize } from '../field'

const OPTIONS = [
  { value: 'linear', label: 'Linear' },
  { value: 'perceptual', label: 'Perceptual' },
  { value: 'custom', label: 'Custom (disabled)', disabled: true },
]

function SelectDemo(props: { label: string; hint: string; size: FieldSize; disabled: boolean }) {
  const [value, setValue] = useState('linear')
  return (
    <Select
      className="w-72"
      options={OPTIONS}
      value={value}
      onChange={(event) => setValue(event.target.value)}
      label={props.label || undefined}
      hint={props.hint || undefined}
      size={props.size}
      disabled={props.disabled}
    />
  )
}

export default definePlayground({
  name: 'Select',
  description: 'Native select with the shared field styling.',
  controls: {
    label: { type: 'text', default: 'Tonal distribution' },
    hint: { type: 'text', default: '' },
    size: { type: 'select', options: ['xs', 'sm', 'md'], default: 'sm' },
    disabled: { type: 'boolean', default: false },
  },
  render: (v) => <SelectDemo label={v.label} hint={v.hint} size={v.size as FieldSize} disabled={v.disabled} />,
})
