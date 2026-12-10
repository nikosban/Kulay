import { useState } from 'react'
import { Button } from '../Button/Button'
import { definePlayground } from '../../playground/types'
import { Modal } from './Modal'
import type { ModalLayout, ModalSize } from './Modal'

interface DemoProps {
  title: string
  description: string
  layout: ModalLayout
  size: ModalSize
  withFooter: boolean
  closeOnOverlayClick: boolean
}

function ModalDemo({ title, description, layout, size, withFooter, closeOnOverlayClick }: DemoProps) {
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  const footer = !withFooter ? undefined : layout === 'dialog' ? (
    <>
      <Button variant="primary" fullWidth onClick={close}>Confirm</Button>
      <Button variant="ghost" fullWidth onClick={close}>Cancel</Button>
    </>
  ) : (
    <>
      <Button size="sm" onClick={close}>Cancel</Button>
      <Button size="sm" variant="primary" onClick={close}>Apply</Button>
    </>
  )
  return (
    <>
      <Button variant="primary" onClick={() => setOpen(true)}>Open modal</Button>
      {open && (
        <Modal
          title={title}
          description={description || undefined}
          layout={layout}
          size={size}
          onClose={close}
          closeOnOverlayClick={closeOnOverlayClick}
          footer={footer}
        >
          {layout === 'panel' && (
            <p className="text-sm text-fg-subtle">Body content scrolls when it is taller than the viewport.</p>
          )}
        </Modal>
      )}
    </>
  )
}

export default definePlayground({
  name: 'Modal',
  description: 'Focus-trapped dialog. Escape and overlay click call onClose; focus returns to the opener.',
  controls: {
    title: { type: 'text', default: 'Delete project?' },
    description: { type: 'text', default: 'This cannot be undone.' },
    layout: { type: 'select', options: ['dialog', 'panel'], default: 'dialog' },
    size: { type: 'select', options: ['sm', 'md', 'lg', 'xl'], default: 'sm' },
    withFooter: { type: 'boolean', default: true },
    closeOnOverlayClick: { type: 'boolean', default: true },
  },
  render: (v) => (
    <ModalDemo
      title={v.title}
      description={v.description}
      layout={v.layout as ModalLayout}
      size={v.size as ModalSize}
      withFooter={v.withFooter}
      closeOnOverlayClick={v.closeOnOverlayClick}
    />
  ),
})
