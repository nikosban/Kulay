import { IconPencil, IconPlus } from '@tabler/icons-react'
import { definePlayground } from '../../playground/types'
import { Button } from './Button'
import type { ButtonSize, ButtonVariant } from './Button'

const VARIANTS = ['primary', 'secondary', 'outline', 'ghost', 'quiet', 'danger'] as const
const SIZES = ['2xs', 'xs', 'sm', 'md'] as const

export default definePlayground({
  name: 'Button',
  description: 'Actions. Use one primary button per view; secondary for the rest, danger for destructive actions. In panels and toolbars, use outline, ghost and quiet at xs or 2xs.',
  controls: {
    label: { type: 'text', default: 'Save changes' },
    variant: { type: 'select', options: VARIANTS, default: 'primary' },
    size: { type: 'select', options: SIZES, default: 'md' },
    withIcon: { type: 'boolean', default: false },
    iconOnly: { type: 'boolean', default: false },
    destructive: { type: 'boolean', default: false },
    fullWidth: { type: 'boolean', default: false },
    disabled: { type: 'boolean', default: false },
  },
  render: (v) => (
    <Button
      variant={v.variant as ButtonVariant}
      size={v.size as ButtonSize}
      iconOnly={v.iconOnly}
      destructive={v.destructive}
      fullWidth={v.fullWidth}
      disabled={v.disabled}
      title={v.iconOnly ? v.label : undefined}
    >
      {(v.withIcon || v.iconOnly) && <IconPlus size={14} />}
      {!v.iconOnly && v.label}
    </Button>
  ),
  gallery: () => (
    <div className="flex flex-col gap-3">
      {SIZES.map((size) => (
        <div key={size} className="flex flex-wrap items-center gap-2">
          {VARIANTS.map((variant) => (
            <Button key={variant} variant={variant} size={size}>{variant}</Button>
          ))}
          <Button size={size} iconOnly title="Edit"><IconPencil size={14} /></Button>
          <Button size={size} variant="primary" disabled>disabled</Button>
        </div>
      ))}
    </div>
  ),
})
