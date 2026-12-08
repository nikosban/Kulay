import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useProjectStore } from '../store/useProjectStore'
import { saveProject } from '../lib/storage'

const DEBOUNCE_MS = 1500
const RETRY_MS = 5000
const ERROR_TOAST_ID = 'auto-save-failed'

export function useAutoSave() {
  const activeProject = useProjectStore((s) => s.activeProject)
  const isDirty = useProjectStore((s) => s.isDirty)
  const saveBlocked = useProjectStore((s) => s.saveBlocked)
  const markSaved = useProjectStore((s) => s.markSaved)
  const projectRef = useRef(activeProject)
  projectRef.current = activeProject
  const [failures, setFailures] = useState(0)

  useEffect(() => {
    if (!isDirty || saveBlocked || !activeProject) return

    const id = setTimeout(() => {
      const project = projectRef.current
      if (!project) return
      const timestamp = Date.now()
      try {
        saveProject({ ...project, updatedAt: timestamp })
        markSaved(timestamp)
        setFailures(0)
        toast.dismiss(ERROR_TOAST_ID)
      } catch {
        toast.error('Auto-save failed. Storage may be full. Retrying…', { id: ERROR_TOAST_ID })
        setFailures((count) => count + 1)
      }
    }, failures > 0 ? RETRY_MS : DEBOUNCE_MS)

    return () => clearTimeout(id)
  }, [isDirty, saveBlocked, activeProject?.id, markSaved, failures])
}
