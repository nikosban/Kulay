import { useEffect, useState } from 'react'
import { IconChevronRight, IconLinkOff } from '@tabler/icons-react'
import type { CurveConstraintStrategy, CurveShapePreset, Palette, SavedCurve, SavedCurvePoint } from '../../types/project'
import type { RealizedCurveSample } from '../../lib/savedCurves'
import { curveShapePresets } from '../../lib/savedCurves'
import { parseCurveInputValue } from '../../lib/curveChart'
import { hueCurveValueToDegrees, hueDegreesToCurveValue } from '../../lib/curveEngine'
import { curveOverrideCount, linkedPalettesForCurve } from '../../lib/projectSelectors'
import { Button, Select } from '../../ui'
import { CURVE_STRATEGY_OPTIONS } from './curveStrategyOptions'

const PRESET_LABELS: Record<CurveShapePreset, string> = {
  linear: 'Linear',
  'ease-in': 'Ease in',
  'ease-out': 'Ease out',
  'ease-in-out': 'Ease in-out',
  smoothstep: 'Smoothstep',
  bell: 'Bell',
  'early-peak': 'Early peak',
  'late-peak': 'Late peak',
  'soft-ends': 'Soft ends',
}

function inputValue(curve: SavedCurve, value: number): number {
  if (curve.type === 'chroma') return value * 100
  if (curve.type === 'hue') return hueCurveValueToDegrees(value)
  return value
}

function storedValue(curve: SavedCurve, value: number): number {
  if (curve.type === 'chroma') return value / 100
  if (curve.type === 'hue') return hueDegreesToCurveValue(value)
  return value
}

function valueSuffix(curve: SavedCurve): string {
  if (curve.type === 'chroma') return '%'
  if (curve.type === 'hue') return '°'
  return 'L'
}

function PointValueInput({ curve, point, disabled, onCommit }: {
  curve: SavedCurve
  point: SavedCurvePoint
  disabled?: boolean
  onCommit: (value: number) => void
}) {
  const value = inputValue(curve, point.value)
  const decimals = curve.type === 'lightness' ? 3 : 1
  const [draft, setDraft] = useState(value.toFixed(decimals))

  useEffect(() => setDraft(value.toFixed(decimals)), [decimals, value])

  function commit() {
    const parsed = parseCurveInputValue(draft)
    if (parsed !== null) onCommit(storedValue(curve, parsed))
    else setDraft(value.toFixed(decimals))
  }

  return (
    <div className="flex items-center gap-1 rounded-md border border-bd-base bg-surface-control px-1.5">
      <input
        type="text"
        inputMode="decimal"
        value={draft}
        aria-label={`Curve point at ${Math.round(point.position * 100)}% value`}
        disabled={disabled}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
          if (event.key === 'Escape') {
            setDraft(value.toFixed(decimals))
            event.currentTarget.blur()
          }
        }}
        className="w-14 bg-transparent py-1 text-right text-[10px] tabular-nums text-fg-base outline-none disabled:opacity-45"
      />
      <span className="text-[9px] text-fg-placeholder">{valueSuffix(curve)}</span>
    </div>
  )
}

export function CurveDetailPanel({
  curve,
  samples,
  palettes,
  selectedPointId,
  onSelectPoint,
  onUpdatePoint,
  onUpdateStrategy,
  onPreviewPreset,
  previewing,
  onCommitPreview,
  onCancelPreview,
  onDetach,
  onClose,
}: {
  curve: SavedCurve
  samples: RealizedCurveSample[]
  palettes: Palette[]
  selectedPointId: string | null
  onSelectPoint: (pointId: string) => void
  onUpdatePoint: (pointId: string, value: number) => void
  onUpdateStrategy: (strategy: CurveConstraintStrategy) => void
  onPreviewPreset: (preset: CurveShapePreset) => void
  previewing: boolean
  onCommitPreview: () => void
  onCancelPreview: () => void
  onDetach: (paletteId: string) => void
  onClose: () => void
}) {
  const linkedPalettes = linkedPalettesForCurve(palettes, curve)
  const overrideCount = curveOverrideCount(palettes, curve)
  const [pendingDetachId, setPendingDetachId] = useState<string | null>(null)
  const presets = curveShapePresets(curve.type)
  const darkPreview = samples.length > 1 && samples[0]!.semanticPosition > samples[samples.length - 1]!.semanticPosition
  const points = [...curve.points].sort((a, b) => darkPreview ? b.position - a.position : a.position - b.position)

  return (
    <aside className="w-[300px] flex-shrink-0 overflow-y-auto border-l border-bd-base bg-surface-sunken">
      <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-bd-base bg-surface-sunken px-3 py-2.5">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold text-fg-base">{curve.name}</span>
          <span className="block text-[9px] text-fg-placeholder">
            {linkedPalettes.length > 1 ? 'Shared curve' : `${curve.type[0]!.toUpperCase()}${curve.type.slice(1)} curve`}
            {linkedPalettes.length > 0 ? ` · ${linkedPalettes.length} ${linkedPalettes.length === 1 ? 'palette' : 'palettes'}` : ''}
            {overrideCount > 0 ? ` · ${overrideCount} local ${overrideCount === 1 ? 'override' : 'overrides'}` : ''}
          </span>
        </span>
        <Button
          onClick={onClose}
          title="Collapse inspector"
          aria-label="Collapse inspector"
          variant="quiet" size="xs" iconOnly
        >
          <IconChevronRight size={14} stroke={1.75} />
        </Button>
      </div>

      <section className="border-b border-bd-base px-3 py-3">
        <div className="mb-3 flex items-center justify-between gap-3">
          <label htmlFor={`curve-strategy-${curve.id}`} className="text-[9px] uppercase tracking-wide text-fg-placeholder">Constraint</label>
          <Select
            id={`curve-strategy-${curve.id}`}
            size="xs"
            value={curve.strategy ?? 'anchored'}
            onChange={(event) => onUpdateStrategy(event.target.value as CurveConstraintStrategy)}
            options={CURVE_STRATEGY_OPTIONS}
          />
        </div>
        <h3 className="mb-2 text-[9px] uppercase tracking-wide text-fg-placeholder">Shape presets</h3>
        <div className="flex flex-wrap gap-1.5">
          {presets.map((preset) => (
            <Button
              key={preset}
              onClick={() => onPreviewPreset(preset)}
              variant="outline" size="xs"
            >
              {PRESET_LABELS[preset]}
            </Button>
          ))}
        </div>
        {previewing && (
          <div className="mt-3 rounded-md border border-bd-strong bg-surface-neutral-subtle-rest p-2">
            <p className="text-[10px] text-fg-subtle">Previewing this shape on the curve and its linked colors.</p>
            <div className="mt-2 flex justify-end gap-1.5">
              <Button
                onClick={onCancelPreview}
                variant="ghost" size="xs"
              >
                Cancel
              </Button>
              <Button
                onClick={onCommitPreview}
                variant="primary" size="xs"
              >
                Apply preset
              </Button>
            </div>
          </div>
        )}
      </section>

      <section className="border-b border-bd-base py-3">
        <h3 className="mb-2 px-3 text-[9px] uppercase tracking-wide text-fg-placeholder">Point values</h3>
        <div>
          {points.map((point) => {
            const sample = samples.reduce<RealizedCurveSample | null>((nearest, candidate) => !nearest || Math.abs(candidate.semanticPosition - point.position) < Math.abs(nearest.semanticPosition - point.position) ? candidate : nearest, null)
            return (
            <div
              key={point.id}
              role="button"
              tabIndex={0}
              aria-pressed={selectedPointId === point.id}
              onClick={() => onSelectPoint(point.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') onSelectPoint(point.id)
              }}
              className={`flex items-center gap-2 px-3 py-1.5 ${selectedPointId === point.id
                ? 'bg-surface-neutral-subtle-active'
                : 'hover:bg-surface-neutral-subtle-hover'}`}
            >
              <span className="w-12 text-[9px] tabular-nums text-fg-placeholder">{Math.round(point.position * 100)}%</span>
              <span className="min-w-0 flex-1 text-[10px] text-fg-subtle">
                {sample ? `Step ${sample.label}` : 'Control point'}
              </span>
              <div onClick={(event) => event.stopPropagation()}>
                <PointValueInput curve={curve} point={point} disabled={previewing} onCommit={(value) => onUpdatePoint(point.id, value)} />
              </div>
            </div>
          )})}
        </div>
      </section>

      <section className="px-3 py-3">
        <h3 className="mb-2 text-[9px] uppercase tracking-wide text-fg-placeholder">Linked colors</h3>
        {linkedPalettes.length === 0 ? (
          <p className="text-[10px] leading-relaxed text-fg-placeholder">This curve is not linked to a color.</p>
        ) : (
          <div className="flex flex-col gap-1">
            {linkedPalettes.map((palette) => {
              const paletteOverrides = (palette.curveCorrections?.[curve.type]?.light.length ?? 0)
                + (palette.curveCorrections?.[curve.type]?.dark.length ?? 0)
              const confirming = pendingDetachId === palette.id
              return (
                <div key={palette.id} className="rounded-md">
                  <div className="flex min-h-7 items-center gap-2">
                    <span className="h-3 w-3 rounded-full border border-black/10" style={{ backgroundColor: palette.baseHex }} />
                    <span className="min-w-0 flex-1 truncate text-[10px] text-fg-subtle">{palette.name}</span>
                    {confirming ? (
                      <div className="flex items-center gap-1">
                        <Button onClick={() => setPendingDetachId(null)} variant="ghost" size="2xs">Cancel</Button>
                        <Button onClick={() => { onDetach(palette.id); setPendingDetachId(null) }} variant="primary" size="2xs">Detach</Button>
                      </div>
                    ) : (
                      <Button
                        onClick={() => setPendingDetachId(palette.id)}
                        title={`Detach ${palette.name}`}
                        aria-label={`Detach ${palette.name}`}
                        variant="quiet" size="2xs" iconOnly
                      >
                        <IconLinkOff size={12} stroke={1.75} />
                      </Button>
                    )}
                  </div>
                  {confirming && (
                    <p className="pb-2 pl-5 text-[9px] leading-relaxed text-fg-placeholder">
                      This removes the shared relationship{paletteOverrides > 0 ? ` and ${paletteOverrides} local ${paletteOverrides === 1 ? 'override' : 'overrides'}` : ''}.
                    </p>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>
    </aside>
  )
}
