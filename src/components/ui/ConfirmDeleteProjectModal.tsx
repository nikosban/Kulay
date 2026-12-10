import { useEffect, useRef } from 'react'
import { useFocusTrap } from '../../hooks/useFocusTrap'

interface Props {
  projectName: string
  onDelete: () => void
  onCancel: () => void
}

export function ConfirmDeleteProjectModal({ projectName, onDelete, onCancel }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null)
  useFocusTrap(dialogRef, true)

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onCancel()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [onCancel])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-delete-title"
        aria-describedby="confirm-delete-description"
        className="bg-surface-base dark:bg-surface-base-dark rounded-xl shadow-xl p-6 w-full max-w-sm mx-4"
      >
        <h2 id="confirm-delete-title" className="text-base font-semibold text-fg-base dark:text-fg-base-dark mb-2">Delete project?</h2>
        <p id="confirm-delete-description" className="text-sm text-fg-muted dark:text-fg-muted-dark mb-6 break-words">
          “{projectName}” will be permanently deleted. This cannot be undone.
        </p>
        <div className="flex flex-col gap-2">
          <button
            onClick={onCancel}
            className="w-full rounded-lg border border-bd-base dark:border-bd-base-dark text-fg-subtle dark:text-fg-subtle-dark text-sm font-medium py-2 hover:bg-surface-neutral-subtle-hover dark:hover:bg-surface-neutral-subtle-hover-dark transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onDelete}
            className="w-full rounded-lg text-fg-danger dark:text-fg-danger-dark text-sm font-medium py-2 hover:bg-surface-danger-subtle-rest dark:hover:bg-surface-danger-subtle-rest-dark transition-colors"
          >
            Delete project
          </button>
        </div>
      </div>
    </div>
  )
}
