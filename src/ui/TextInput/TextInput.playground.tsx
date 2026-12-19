import { definePlayground } from '../../playground/types'
import { TextInput } from './TextInput'
import type { FieldSize } from '../field'

export default definePlayground({
  name: 'TextInput',
  description: 'Single-line text field with optional label, hint and error, wired up with aria-describedby.',
  controls: {
    label: { type: 'text', default: 'Brand color' },
    placeholder: { type: 'text', default: '#3b82f6' },
    hint: { type: 'text', default: 'Hex, oklch, hsl, or rgb.' },
    error: { type: 'text', default: '' },
    size: { type: 'select', options: ['xs', 'sm', 'md'], default: 'md' },
    disabled: { type: 'boolean', default: false },
  },
  render: (v) => (
    <TextInput
      className="w-72"
      label={v.label || undefined}
      placeholder={v.placeholder}
      hint={v.hint || undefined}
      error={v.error || undefined}
      size={v.size as FieldSize}
      disabled={v.disabled}
    />
  ),
})
