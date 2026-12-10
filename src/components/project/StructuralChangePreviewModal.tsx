import { useRef } from 'react'
import { Button, Modal, Select } from '../../ui'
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

const STRATEGY_OPTIONS = [
  { value: 'semantic-position', label: 'Semantic position (recommended)' },
  { value: 'stable-id', label: 'Stable IDs first' },
] as const satisfies readonly { value: RemappingStrategy; label: string }[]

export function StructuralChangePreviewModal({ plan, previousCount, onApply, onCancel, onStrategyChange }: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const strategy = plan.request.strategy

  const broken = plan.impact.broken.length
  return (
    <Modal
      size="lg"
      title="Preview structural change"
      description={<>Number of colors: <strong>{previousCount} → {plan.request.count}</strong>. Nothing changes until you apply.</>}
      onClose={onCancel}
      showCloseButton={false}
      initialFocusRef={cancelRef}
      footer={
        <>
          <Button ref={cancelRef} size="sm" onClick={onCancel}>Cancel</Button>
          <Button size="sm" variant="primary" onClick={onApply}>Apply update</Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="Impact summary">
        {CATEGORIES.map(({ key, label }) => (
          <div key={key} className={`rounded-lg border p-2.5 ${key === 'broken' && plan.impact.counts[key] > 0 ? 'border-red-400/60 bg-red-500/5' : 'border-bd-base'}`}>
            <div className="text-lg font-semibold tabular-nums text-fg-base">{plan.impact.counts[key]}</div>
            <div className="text-[10px] text-fg-placeholder">{label}</div>
          </div>
        ))}
      </div>

      {broken > 0 && (
        <div role="alert" className="mt-3 rounded-lg border border-red-400/50 bg-red-500/5 p-3 text-xs text-red-700 dark:text-red-300">
          {broken} reference{broken === 1 ? '' : 's'} cannot be repaired automatically. They will remain visible for manual repair.
        </div>
      )}

      <details className="mt-4 rounded-lg border border-bd-base">
        <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-fg-muted">Affected references</summary>
        <div className="max-h-48 space-y-3 overflow-y-auto border-t border-bd-base p-3">
          {CATEGORIES.map(({ key, label }) => plan.impact[key].length > 0 && (
            <section key={key}>
              <h3 className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-fg-placeholder">{label}</h3>
              <ul className="space-y-1">
                {plan.impact[key].map((impact) => <li key={impact.id} className="text-[11px] text-fg-muted">{impact.context}</li>)}
              </ul>
            </section>
          ))}
        </div>
      </details>

      <details className="mt-3 rounded-lg border border-bd-base">
        <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-fg-muted">Advanced remapping strategy</summary>
        <div className="border-t border-bd-base p-3">
          <Select
            id="remapping-strategy"
            size="sm"
            label="Reference remapping"
            value={strategy}
            onChange={(event) => onStrategyChange(event.target.value as RemappingStrategy)}
            options={STRATEGY_OPTIONS}
          />
          <p className="mt-1.5 text-[10px] text-fg-placeholder">
            {strategy === 'semantic-position' ? 'Keeps references at the closest perceptual position, with stable IDs preserved where possible.' : 'Prioritizes surviving stable IDs, then uses semantic position for removed steps.'}
          </p>
        </div>
      </details>
    </Modal>
  )
}
