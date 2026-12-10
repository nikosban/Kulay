import { useRef, useState } from 'react'
import { IconAlertTriangle, IconCheck } from '@tabler/icons-react'
import { Button, Modal, Select } from '../../ui'
import type { SemanticPaletteProposal } from '../../lib/semanticPaletteProposal'
import type { SemanticPaletteProposalSettings } from '../../lib/semanticPaletteProposal'
import { hexToOklch } from '../../lib/color'

interface Props {
  proposal: SemanticPaletteProposal
  onAdd: () => void
  onSettingsChange: (settings: Partial<SemanticPaletteProposalSettings>) => void
  onReset: () => void
  onCancel: () => void
}

const DISTRIBUTION_OPTIONS = [
  { value: 'linear', label: 'Linear' },
  { value: 'perceptual', label: 'Perceptual' },
] as const

export function SemanticPaletteProposalModal({ proposal, onAdd, onSettingsChange, onReset, onCancel }: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null)
  const [customizing, setCustomizing] = useState(false)

  return (
    <Modal
      size="xl"
      title={<>{proposal.roleLabel} palette suggestion</>}
      description={<>{proposal.explanation} Nothing changes until you choose Add and sync.</>}
      onClose={onCancel}
      closeLabel="Close proposal"
      initialFocusRef={cancelRef}
      footer={
        <>
          <Button ref={cancelRef} size="sm" onClick={onCancel}>Cancel</Button>
          <Button size="sm" onClick={() => setCustomizing((value) => !value)} aria-expanded={customizing} aria-controls="proposal-customize-heading">{customizing ? 'Hide customization' : 'Customize'}</Button>
          <Button size="sm" variant="primary" onClick={onAdd} disabled={!proposal.canAdd}>Add and sync</Button>
        </>
      }
    >
      <section aria-labelledby="proposal-seed-heading" className="grid gap-3 sm:grid-cols-[140px_1fr]">
        <div>
          <h3 id="proposal-seed-heading" className="text-[10px] font-semibold uppercase tracking-wide text-fg-placeholder">Proposed base</h3>
          <div className="mt-2 flex items-center gap-2">
            <span className="h-9 w-9 rounded-lg border border-bd-base" style={{ backgroundColor: proposal.seedHex }} />
            <span className="font-mono text-xs text-fg-base">{proposal.seedHex}</span>
          </div>
        </div>
        <div className="rounded-lg border border-bd-base p-3">
          <div className="text-[10px] font-semibold uppercase tracking-wide text-fg-placeholder">Brand relationship</div>
          <p className="mt-1 text-xs text-fg-muted">{proposal.brandHueRelationship}</p>
          <p className="mt-2 text-[10px] text-fg-placeholder">Target hue {Math.round(proposal.targetHue)}°{proposal.brandHue == null ? '' : ` · Brand hue ${Math.round(proposal.brandHue)}°`}</p>
        </div>
      </section>

      {customizing && <section className="mt-5 rounded-lg border border-bd-base p-4" aria-labelledby="proposal-customize-heading">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 id="proposal-customize-heading" className="text-[10px] font-semibold uppercase tracking-wide text-fg-placeholder">Customize proposal</h3>
            <p className="mt-1 text-[10px] text-fg-placeholder">Changes stay in this proposal until Add and sync.</p>
          </div>
          <button type="button" onClick={onReset} className="text-[10px] text-fg-muted underline-offset-2 hover:underline">Reset suggestion</button>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-[10px] text-fg-muted">
            Seed color
            <div className="mt-1 flex items-center gap-2 rounded-md border border-bd-base px-2 py-1.5">
              <input
                aria-label="Seed color"
                type="color"
                value={proposal.seedHex}
                onChange={(event) => {
                  const [lightness, chroma, hue] = hexToOklch(event.target.value)
                  onSettingsChange({ lightness, chroma, hue })
                }}
                className="h-6 w-8 cursor-pointer border-0 bg-transparent p-0"
              />
              <span className="font-mono text-[11px] text-fg-base">{proposal.seedHex}</span>
            </div>
          </label>
          <Select
            size="sm"
            label="Tonal distribution"
            value={proposal.settings.lightnessDistribution}
            onChange={(event) => onSettingsChange({ lightnessDistribution: event.target.value as 'linear' | 'perceptual' })}
            options={DISTRIBUTION_OPTIONS}
          />
          <label className="text-[10px] text-fg-muted">
            Hue · {Math.round(proposal.settings.hue)}°
            <input aria-label="Hue" type="range" min="0" max="359" step="1" value={proposal.settings.hue} onChange={(event) => onSettingsChange({ hue: Number(event.target.value) })} className="mt-1 block w-full" />
          </label>
          <label className="text-[10px] text-fg-muted">
            Chroma · {proposal.settings.chroma.toFixed(3)}
            <input aria-label="Chroma" type="range" min="0" max="0.35" step="0.005" value={proposal.settings.chroma} onChange={(event) => onSettingsChange({ chroma: Number(event.target.value) })} className="mt-1 block w-full" />
          </label>
          <label className="text-[10px] text-fg-muted sm:col-span-2">
            Curve · {proposal.settings.envelopeExponent.toFixed(2)}
            <input aria-label="Curve" type="range" min="0.4" max="1.4" step="0.05" value={proposal.settings.envelopeExponent} onChange={(event) => onSettingsChange({ envelopeExponent: Number(event.target.value) })} className="mt-1 block w-full" />
          </label>
        </div>
      </section>}

      <section className="mt-5" aria-labelledby="proposal-ramp-heading">
        <h3 id="proposal-ramp-heading" className="text-[10px] font-semibold uppercase tracking-wide text-fg-placeholder">Light and dark ramps</h3>
        {(['light', 'dark'] as const).map((mode) => {
          const steps = mode === 'dark' ? proposal.palette.modes.dark ?? proposal.palette.modes.light : proposal.palette.modes.light
          return <div key={mode} className="mt-2">
            <div className="mb-1 text-[10px] capitalize text-fg-muted">{mode}</div>
            <div className="flex overflow-hidden rounded-md border border-bd-base" role="img" aria-label={`${proposal.roleLabel} ${mode} color ramp`}>
              {steps.map((step) => <span key={step.id} className="h-8 flex-1" style={{ backgroundColor: step.hex }} title={`${step.label}: ${step.hex}`} />)}
            </div>
          </div>
        })}
      </section>

      <section className="mt-5 grid gap-3 sm:grid-cols-2" aria-label="Proposal impact">
        <div className="rounded-lg border border-bd-base p-3">
          <h3 className="text-[10px] font-semibold uppercase tracking-wide text-fg-placeholder">Affected tokens · {proposal.affectedTokenIds.length}</h3>
          <ul className="mt-2 space-y-1 text-[11px] text-fg-muted">
            {proposal.representativeUses.map((use) => <li key={use}>• {use}</li>)}
          </ul>
        </div>
        <div className="rounded-lg border border-bd-base p-3">
          <h3 className="text-[10px] font-semibold uppercase tracking-wide text-fg-placeholder">Contrast summary</h3>
          <ul className="mt-2 space-y-1.5">
            {proposal.contrast.map((summary) => <li key={summary.mode} className="flex items-center gap-1.5 text-[11px] text-fg-muted">
              <IconCheck size={11} aria-hidden />
              <span className="capitalize">{summary.mode}</span>: {summary.passingTextSteps}/{summary.totalSteps} steps ≥ 4.5:1 · best {summary.strongestRatio.toFixed(2)}:1
            </li>)}
          </ul>
        </div>
      </section>

      {proposal.warnings.length > 0 && <section className="mt-4 space-y-2" aria-label="Proposal warnings">
        {proposal.warnings.map((warning) => <div key={`${warning.code}-${warning.message}`} role="alert" className={`flex gap-2 rounded-lg border p-3 text-xs ${warning.severity === 'blocking' ? 'border-red-400/50 bg-red-500/5 text-red-700 dark:text-red-300' : 'border-amber-400/50 bg-amber-500/5 text-amber-700 dark:text-amber-300'}`}>
          <IconAlertTriangle size={14} className="mt-0.5 flex-shrink-0" aria-hidden />
          {warning.message}
        </div>)}
      </section>}
    </Modal>
  )
}
