import { useEffect, useRef } from 'react'
import type { RemappingStrategy, StructuralProjectPlan, StructuralReferenceCategory } from '../../lib/structuralChangePlanner'

interface Props {
  plan: StructuralProjectPlan
  previousCount: number
  onApply: () => void
  onCancel: () => void
  onStrategyChange: (strategy: RemappingStrategy) => void
}

const CATEGORIES: Array<{ key: StructuralReferenceCategory; label: string }> = [
  { key: 'preserved', label: 'Preserved' },
  { key: 'remapped', label: 'Remapped' },
  { key: 'released', label: 'Released anchors' },
  { key: 'broken', label: 'Broken' },
]

export function StructuralChangePreviewModal({ plan, previousCount, onApply, onCancel, onStrategyChange }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const strategy = plan.request.strategy

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    cancelRef.current?.focus()
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCancel()
        return
      }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const focusable = [...dialogRef.current.querySelectorAll<HTMLElement>('button, select, summary, [tabindex]:not([tabindex="-1"])')]
        .filter((element) => !element.hasAttribute('disabled'))
      if (focusable.length === 0) return
      const first = focusable[0]!
      const last = focusable[focusable.length - 1]!
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      previouslyFocused?.focus()
    }
  }, [onCancel])

  const broken = plan.impact.broken.length
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel() }}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="structural-preview-title"
        aria-describedby="structural-preview-description"
        className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-bd-base bg-surface-base shadow-2xl dark:border-bd-base-dark dark:bg-surface-base-dark"
      >
        <header className="border-b border-bd-base px-5 py-4 dark:border-bd-base-dark">
          <h2 id="structural-preview-title" className="text-sm font-semibold text-fg-base dark:text-fg-base-dark">Preview structural change</h2>
          <p id="structural-preview-description" className="mt-1 text-xs text-fg-muted dark:text-fg-muted-dark">
            Number of colors: <strong>{previousCount} → {plan.request.count}</strong>. Nothing changes until you apply.
          </p>
        </header>

        <div className="overflow-y-auto p-5">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Impact summary">
            {CATEGORIES.map(({ key, label }) => (
              <div key={key} className={`rounded-lg border p-2.5 ${key === 'broken' && plan.impact.counts[key] > 0 ? 'border-red-400/60 bg-red-500/5' : 'border-bd-base dark:border-bd-base-dark'}`}>
                <div className="text-lg font-semibold tabular-nums text-fg-base dark:text-fg-base-dark">{plan.impact.counts[key]}</div>
                <div className="text-[10px] text-fg-placeholder dark:text-fg-placeholder-dark">{label}</div>
              </div>
            ))}
          </div>

          {broken > 0 && (
            <div role="alert" className="mt-3 rounded-lg border border-red-400/50 bg-red-500/5 p-3 text-xs text-red-700 dark:text-red-300">
              {broken} reference{broken === 1 ? '' : 's'} cannot be repaired automatically. They will remain visible for manual repair.
            </div>
          )}

          <details className="mt-4 rounded-lg border border-bd-base dark:border-bd-base-dark">
            <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-fg-muted dark:text-fg-muted-dark">Affected references</summary>
            <div className="max-h-48 space-y-3 overflow-y-auto border-t border-bd-base p-3 dark:border-bd-base-dark">
              {CATEGORIES.map(({ key, label }) => plan.impact[key].length > 0 && (
                <section key={key}>
                  <h3 className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-fg-placeholder dark:text-fg-placeholder-dark">{label}</h3>
                  <ul className="space-y-1">
                    {plan.impact[key].map((impact) => <li key={impact.id} className="text-[11px] text-fg-muted dark:text-fg-muted-dark">{impact.context}</li>)}
                  </ul>
                </section>
              ))}
            </div>
          </details>

          <details className="mt-3 rounded-lg border border-bd-base dark:border-bd-base-dark">
            <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-fg-muted dark:text-fg-muted-dark">Advanced remapping strategy</summary>
            <div className="border-t border-bd-base p-3 dark:border-bd-base-dark">
              <label className="block text-[10px] text-fg-placeholder dark:text-fg-placeholder-dark" htmlFor="remapping-strategy">Reference remapping</label>
              <select
                id="remapping-strategy"
                value={strategy}
                onChange={(event) => onStrategyChange(event.target.value as RemappingStrategy)}
                className="mt-1 w-full rounded-md border border-bd-base bg-surface-control px-2 py-1.5 text-xs text-fg-base dark:border-bd-base-dark dark:bg-surface-control-dark dark:text-fg-base-dark"
              >
                <option value="semantic-position">Semantic position (recommended)</option>
                <option value="stable-id">Stable IDs first</option>
              </select>
              <p className="mt-1.5 text-[10px] text-fg-placeholder dark:text-fg-placeholder-dark">
                {strategy === 'semantic-position' ? 'Keeps references at the closest perceptual position, with stable IDs preserved where possible.' : 'Prioritizes surviving stable IDs, then uses semantic position for removed steps.'}
              </p>
            </div>
          </details>
        </div>

        <footer className="flex justify-end gap-2 border-t border-bd-base px-5 py-3 dark:border-bd-base-dark">
          <button ref={cancelRef} type="button" onClick={onCancel} className="rounded-md border border-bd-base px-3 py-1.5 text-xs text-fg-muted hover:text-fg-base dark:border-bd-base-dark dark:text-fg-muted-dark dark:hover:text-fg-base-dark">Cancel</button>
          <button type="button" onClick={onApply} className="rounded-md bg-surface-neutral-strong-rest px-3 py-1.5 text-xs font-medium text-fg-inverted hover:bg-surface-neutral-strong-hover dark:bg-surface-neutral-strong-rest-dark dark:text-fg-inverted-dark dark:hover:bg-surface-neutral-strong-hover-dark">Apply update</button>
        </footer>
      </div>
    </div>
  )
}
