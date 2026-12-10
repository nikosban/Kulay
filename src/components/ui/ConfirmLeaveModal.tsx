import { Button, Modal } from '../../ui'

interface Props {
  onSave: () => void
  onDiscard: () => void
  onCancel: () => void
}

export function ConfirmLeaveModal({ onSave, onDiscard, onCancel }: Props) {
  return (
    <Modal
      layout="dialog"
      size="sm"
      title="Unsaved changes"
      description="You have unsaved changes. Save before leaving?"
      onClose={onCancel}
      footer={
        <>
          <Button variant="primary" fullWidth onClick={onSave}>Save</Button>
          <Button variant="secondary" fullWidth onClick={onDiscard}>Discard</Button>
          <Button variant="ghost" fullWidth onClick={onCancel}>Cancel</Button>
        </>
      }
    />
  )
}
