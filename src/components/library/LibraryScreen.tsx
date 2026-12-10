import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { ProjectImportError } from '../../lib/serialization'
import { useProjectStore } from '../../store/useProjectStore'
import { useTheme } from '../../contexts/ThemeContext'
import { ProjectCard } from './ProjectCard'
import { ThemeToggle } from '../ui/ThemeToggle'
import { KulayLogo } from '../ui/KulayLogo'
import { NewProjectModal } from './NewProjectModal'
import { ConfirmDeleteProjectModal } from '../ui/ConfirmDeleteProjectModal'
import type { Palette, Project } from '../../types/project'

export function LibraryScreen() {
  const libraryProjects = useProjectStore((s) => s.libraryProjects)
  const createNewProject = useProjectStore((s) => s.createNewProject)
  const openProject = useProjectStore((s) => s.openProject)
  const renameLibraryProject = useProjectStore((s) => s.renameLibraryProject)
  const removeProject = useProjectStore((s) => s.removeProject)
  const importProject = useProjectStore((s) => s.importProject)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const { appearance, setAppearance } = useTheme()

  const [showModal, setShowModal] = useState(false)
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null)

  function handleCreate(palettes: Palette[]) {
    setShowModal(false)
    createNewProject(palettes)
  }

  async function handleImport(file: File | undefined) {
    if (!file) return
    try {
      importProject(await file.text())
    } catch (error) {
      toast.error(error instanceof ProjectImportError ? error.message : 'The project could not be imported. Storage may be full.')
    }
  }

  return (
    <div className="min-h-screen bg-surface-page dark:bg-surface-page-dark">
      <header className="flex items-center justify-between px-6 py-5 border-b border-bd-base dark:border-bd-base-dark bg-surface-base dark:bg-surface-base-dark">
        <div className="flex items-center gap-2">
          <KulayLogo size={20} className="text-fg-base dark:text-fg-base-dark" />
          <h1 className="text-xl font-semibold text-fg-base dark:text-fg-base-dark">Kulay</h1>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle appearance={appearance} onChange={setAppearance} />
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            aria-label="Import project file"
            onChange={(event) => {
              void handleImport(event.target.files?.[0])
              event.target.value = ''
            }}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="rounded-lg border border-bd-base dark:border-bd-base-dark text-fg-subtle dark:text-fg-subtle-dark text-sm font-medium px-4 py-2 hover:bg-surface-neutral-subtle-hover dark:hover:bg-surface-neutral-subtle-hover-dark transition-colors"
          >
            Import
          </button>
          <button
            onClick={() => setShowModal(true)}
            className="rounded-lg bg-surface-neutral-strong-rest dark:bg-surface-neutral-strong-rest-dark text-fg-inverted dark:text-fg-inverted-dark text-sm font-medium px-4 py-2 hover:bg-surface-neutral-strong-hover dark:hover:bg-surface-neutral-strong-hover-dark transition-colors"
          >
            New Project
          </button>
        </div>
      </header>

      <main className="p-6">
        {libraryProjects.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <p className="text-fg-placeholder dark:text-fg-placeholder-dark text-sm mb-4">No projects yet.</p>
            <button
              onClick={() => setShowModal(true)}
              className="rounded-lg bg-surface-neutral-strong-rest dark:bg-surface-neutral-strong-rest-dark text-fg-inverted dark:text-fg-inverted-dark text-sm font-medium px-4 py-2 hover:bg-surface-neutral-strong-hover dark:hover:bg-surface-neutral-strong-hover-dark transition-colors"
            >
              Create your first project
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {libraryProjects.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                onOpen={openProject}
                onRename={renameLibraryProject}
                onRemove={() => setProjectToDelete(project)}
              />
            ))}
          </div>
        )}
      </main>

      {projectToDelete && (
        <ConfirmDeleteProjectModal
          projectName={projectToDelete.name}
          onDelete={() => { removeProject(projectToDelete.id); setProjectToDelete(null) }}
          onCancel={() => setProjectToDelete(null)}
        />
      )}
      {showModal && (
        <NewProjectModal
          onClose={() => setShowModal(false)}
          onCreate={handleCreate}
        />
      )}
    </div>
  )
}
