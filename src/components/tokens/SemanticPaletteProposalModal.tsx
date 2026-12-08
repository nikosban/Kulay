import { useEffect, useRef, useState } from 'react'
import { IconAlertTriangle, IconCheck, IconX } from '@tabler/icons-react'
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

export function SemanticPaletteProposalModal({ proposal, onAdd, onSettingsChange, onReset, onCancel }: Props) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const onCancelRef = useRef(onCancel)
  const [customizing, setCustomizing] = useState(false)

  useEffect(() => { onCancelRef.current = onCancel }, [onCancel])

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    cancelRef.current?.focus()
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCancelRef.current()
        return
      }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const focusable = [...dialogRef.current.querySelectorAll<HTMLElement>('button, input, select, [tabindex]:not([tabindex="-1"])')]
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
  }, [])

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/45 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel() }}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="semantic-proposal-title"
        aria-describedby="semantic-proposal-description"
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-bd-base bg-surface-base shadow-2xl dark:border-bd-base-dark dark:bg-surface-base-dark"
      >
        <header className="flex items-start gap-3 border-b border-bd-base px-5 py-4 dark:border-bd-base-dark">
          <div className="min-w-0 flex-1">
            <h2 id="semantic-proposal-title" className="text-sm font-semibold text-fg-base dark:text-fg-base-dark">{proposal.roleLabel} palette suggestion</h2>
            <p id="semantic-proposal-description" className="mt-1 text-xs text-fg-muted dark:text-fg-muted-dark">{proposal.explanation} Nothing changes until you choose Add and sync.</p>
          </div>
          <button type="button" onClick={onCancel} aria-label="Close proposal" className="rounded p-1 text-fg-placeholder hover:text-fg-base dark:text-fg-placeholder-dark dark:hover:text-fg-base-dark"><IconX size={16} /></button>
        </header>

        <div className="overflow-y-auto p-5">
          <section aria-labelledby="proposal-seed-heading" className="grid gap-3 sm:grid-cols-[140px_1fr]">
            <div>
              <h3 id="proposal-seed-heading" className="text-[10px] font-semibold uppercase tracking-wide text-fg-placeholder dark:text-fg-placeholder-dark">Proposed base</h3>
              <div className="mt-2 flex items-center gap-2">
                <span className="h-9 w-9 rounded-lg border border-bd-base dark:border-bd-base-dark" style={{ backgroundColor: proposal.seedHex }} />
                <span className="font-mono text-xs text-fg-base dark:text-fg-base-dark">{proposal.seedHex}</span>
              </div>
            </div>
            <div className="rounded-lg border border-bd-base p-3 dark:border-bd-base-dark">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-fg-placeholder dark:text-fg-placeholder-dark">Brand relationship</div>
              <p className="mt-1 text-xs text-fg-muted dark:text-fg-muted-dark">{proposal.brandHueRelationship}</p>
              <p className="mt-2 text-[10px] text-fg-placeholder dark:text-fg-placeholder-dark">Target hue {Math.round(proposal.targetHue)}°{proposal.brandHue == null ? '' : ` · Brand hue ${Math.round(proposal.brandHue)}°`}</p>
            </div>
          </section>

          {customizing && <section className="mt-5 rounded-lg border border-bd-base p-4 dark:border-bd-base-dark" aria-labelledby="proposal-customize-heading">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 id="proposal-customize-heading" className="text-[10px] font-semibold uppercase tracking-wide text-fg-placeholder dark:text-fg-placeholder-dark">Customize proposal</h3>
                <p className="mt-1 text-[10px] text-fg-placeholder dark:text-fg-placeholder-dark">Changes stay in this proposal until Add and sync.</p>
              </div>
              <button type="button" onClick={onReset} className="text-[10px] text-fg-muted underline-offset-2 hover:underline dark:text-fg-muted-dark">Reset suggestion</button>
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-[10px] text-fg-muted dark:text-fg-muted-dark">
                Seed color
                <div className="mt-1 flex items-center gap-2 rounded-md border border-bd-base px-2 py-1.5 dark:border-bd-base-dark">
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
                  <span className="font-mono text-[11px] text-fg-base dark:text-fg-base-dark">{proposal.seedHex}</span>
                </div>
              </label>
              <label className="text-[10px] text-fg-muted dark:text-fg-muted-dark">
                Tonal distribution
                <select aria-label="Tonal distribution" value={proposal.settings.lightnessDistribution} onChange={(event) => onSettingsChange({ lightnessDistribution: event.target.value as 'linear' | 'perceptual' })} className="mt-1 w-full rounded-md border border-bd-base bg-surface-control px-2 py-1.5 text-xs text-fg-base dark:border-bd-base-dark dark:bg-surface-control-dark dark:text-fg-base-dark">
                  <option value="linear">Linear</option>
                  <option value="perceptual">Perceptual</option>
                </select>
              </label>
              <label className="text-[10px] text-fg-muted dark:text-fg-muted-dark">
                Hue · {Math.round(proposal.settings.hue)}°
                <input aria-label="Hue" type="range" min="0" max="359" step="1" value={proposal.settings.hue} onChange={(event) => onSettingsChange({ hue: Number(event.target.value) })} className="mt-1 block w-full" />
              </label>
              <label className="text-[10px] text-fg-muted dark:text-fg-muted-dark">
                Chroma · {proposal.settings.chroma.toFixed(3)}
                <input aria-label="Chroma" type="range" min="0" max="0.35" step="0.005" value={proposal.settings.chroma} onChange={(event) => onSettingsChange({ chroma: Number(event.target.value) })} className="mt-1 block w-full" />
              </label>
              <label className="text-[10px] text-fg-muted dark:text-fg-muted-dark sm:col-span-2">
                Curve · {proposal.settings.envelopeExponent.toFixed(2)}
                <input aria-label="Curve" type="range" min="0.4" max="1.4" step="0.05" value={proposal.settings.envelopeExponent} onChange={(event) => onSettingsChange({ envelopeExponent: Number(event.target.value) })} className="mt-1 block w-full" />
              </label>
            </div>
          </section>}

          <section className="mt-5" aria-labelledby="proposal-ramp-heading">
            <h3 id="proposal-ramp-heading" className="text-[10px] font-semibold uppercase tracking-wide text-fg-placeholder dark:text-fg-placeholder-dark">Light and dark ramps</h3>
            {(['light', 'dark'] as const).map((mode) => {
              const steps = mode === 'dark' ? proposal.palette.modes.dark ?? proposal.palette.modes.light : proposal.palette.modes.light
              return <div key={mode} className="mt-2">
                <div className="mb-1 text-[10px] capitalize text-fg-muted dark:text-fg-muted-dark">{mode}</div>
                <div className="flex overflow-hidden rounded-md border border-bd-base dark:border-bd-base-dark" role="img" aria-label={`${proposal.roleLabel} ${mode} color ramp`}>
                  {steps.map((step) => <span key={step.id} className="h-8 flex-1" style={{ backgroundColor: step.hex }} title={`${step.label}: ${step.hex}`} />)}
                </div>
              </div>
            })}
          </section>

          <section className="mt-5 grid gap-3 sm:grid-cols-2" aria-label="Proposal impact">
            <div className="rounded-lg border border-bd-base p-3 dark:border-bd-base-dark">
              <h3 className="text-[10px] font-semibold uppercase tracking-wide text-fg-placeholder dark:text-fg-placeholder-dark">Affected tokens · {proposal.affectedTokenIds.length}</h3>
              <ul className="mt-2 space-y-1 text-[11px] text-fg-muted dark:text-fg-muted-dark">
                {proposal.representativeUses.map((use) => <li key={use}>• {use}</li>)}
              </ul>
            </div>
            <div className="rounded-lg border border-bd-base p-3 dark:border-bd-base-dark">
              <h3 className="text-[10px] font-semibold uppercase tracking-wide text-fg-placeholder dark:text-fg-placeholder-dark">Contrast summary</h3>
              <ul className="mt-2 space-y-1.5">
                {proposal.contrast.map((summary) => <li key={summary.mode} className="flex items-center gap-1.5 text-[11px] text-fg-muted dark:text-fg-muted-dark">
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
        </div>

        <footer className="flex flex-wrap justify-end gap-2 border-t border-bd-base px-5 py-3 dark:border-bd-base-dark">
          <button ref={cancelRef} type="button" onClick={onCancel} className="rounded-md border border-bd-base px-3 py-1.5 text-xs text-fg-muted hover:text-fg-base dark:border-bd-base-dark dark:text-fg-muted-dark dark:hover:text-fg-base-dark">Cancel</button>
          <button type="button" onClick={() => setCustomizing((value) => !value)} aria-expanded={customizing} aria-controls="proposal-customize-heading" className="rounded-md border border-bd-base px-3 py-1.5 text-xs text-fg-muted hover:text-fg-base dark:border-bd-base-dark dark:text-fg-muted-dark dark:hover:text-fg-base-dark">{customizing ? 'Hide customization' : 'Customize'}</button>
          <button type="button" onClick={onAdd} disabled={!proposal.canAdd} className="rounded-md bg-surface-neutral-strong-rest px-3 py-1.5 text-xs font-medium text-fg-inverted hover:bg-surface-neutral-strong-hover disabled:cursor-not-allowed disabled:opacity-40 dark:bg-surface-neutral-strong-rest-dark dark:text-fg-inverted-dark dark:hover:bg-surface-neutral-strong-hover-dark">Add and sync</button>
        </footer>
      </div>
    </div>
  )
}
