import { Button, Modal } from '../../ui'

interface Props {
  projectName: string
  onDelete: () => void
  onCancel: () => void
}

export function ConfirmDeleteProjectModal({ projectName, onDelete, onCancel }: Props) {
  return (
    <Modal
      layout="dialog"
      size="sm"
      title="Delete project?"
      description={<>“{projectName}” will be permanently deleted. This cannot be undone.</>}
      onClose={onCancel}
      footer={
        <>
          <Button variant="secondary" fullWidth onClick={onCancel}>Cancel</Button>
          <Button variant="danger" fullWidth onClick={onDelete}>Delete project</Button>
        </>
      }
    />
  )
}
