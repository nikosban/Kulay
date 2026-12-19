import { beforeEach, describe, expect, it } from 'vitest'
import { getActiveSteps, type CurveType, type Palette, type Project } from '../types/project'
import { useProjectStore } from '../store/useProjectStore'
import { hexToOklch } from './color'
import { generatePaletteForMode } from './generatePalette'
import { applyCurveShapePreset, applySavedCurve, captureCurve } from './savedCurves'
import { deserializeProject, serializeProject } from './serialization'

const backgrounds = { light: '#ffffff', dark: '#000000' }
const LOCKED_HEX = '#8fc2ff'

function projectWith(palette: Palette): Project {
  return {
    id: 'project', name: 'Project', curveDataVersion: 2, previewMode: 'light', stepCount: 11, backgrounds,
    lightnessRange: { lightest: 0.96, darkest: 0.12 }, palettes: [palette], createdAt: 1, updatedAt: 1,
  }
}

function makePalette(hex = '#3b82f6', mode: 'light' | 'dark' = 'light') {
  return generatePaletteForMode(hex, 11, backgrounds, [], mode)
}

describe('base step color', () => {
  it.each(['#3b82f6', '#ec4899', '#eab308', '#a855f7', '#9ca3af'])('stores OKLCH matching the base hex for %s', (hex) => {
    const palette = makePalette(hex, 'dark')
    const [l, c, h] = hexToOklch(hex)
    for (const steps of [palette.modes.light, palette.modes.dark!]) {
      const base = steps.find((step) => step.isBase)!
      expect(base.hex).toBe(hex)
      expect(base.oklch).toEqual({ l, c, h })
    }
  })

  it.each(['#3b82f6', '#a855f7', '#ec4899'])('does not shift %s when its own lightness curve is re-applied', (hex) => {
    const palette = makePalette(hex)
    const reapplied = applySavedCurve(palette, captureCurve(palette, 'lightness', 'Own'), backgrounds)
    expect(reapplied.modes.light.map((step) => step.hex)).toEqual(palette.modes.light.map((step) => step.hex))
  })

  it('repairs a mismatched base color when loading an older save', () => {
    const palette = makePalette('#ec4899')
    const saved = projectWith({
      ...palette,
      modes: {
        ...palette.modes,
        light: palette.modes.light.map((step) => step.isBase ? { ...step, oklch: { ...step.oklch, c: 0.271 } } : step),
      },
    })
    const base = deserializeProject(serializeProject(saved), saved.id).palettes[0]!.modes.light.find((step) => step.isBase)!
    const [l, c, h] = hexToOklch('#ec4899')
    expect(base.oklch).toEqual({ l, c, h })
  })
})

describe('locked steps and saved curves', () => {
  const store = () => useProjectStore.getState()
  const palette = () => store().activeProject!.palettes[0]!
  const stepAt = (index: number) => getActiveSteps(palette())[index]!

  beforeEach(() => {
    const project = projectWith(makePalette())
    useProjectStore.setState({ libraryProjects: [project], activeProject: project, curveHistoryPast: [], curveHistoryFuture: [] })
  })

  it.each(['lightness', 'chroma', 'hue'] as CurveType[])('keeps a locked color when a different %s curve is applied', (type) => {
    store().updateStepHex(palette().id, stepAt(2).id, LOCKED_HEX)
    const source = captureCurve(palette(), type, 'Shared')
    const curve = { ...source, strategy: 'free' as const, points: source.points.map((point) => ({ ...point, value: point.value * 0.8 })) }
    const before = stepAt(2)
    const unlockedBefore = stepAt(3).hex
    useProjectStore.setState({ activeProject: { ...store().activeProject!, savedCurves: [curve] } })

    const kept = store().applySavedCurve([palette().id], curve.id)

    expect(kept).toBe(1)
    expect(stepAt(2)).toEqual(before)
    expect(stepAt(3).hex).not.toBe(unlockedBefore)
  })

  it('keeps a locked color when its linked curve is reshaped, until it is unlocked', () => {
    const curveId = store().saveCurve(palette().id, 'lightness', 'Shared')!
    store().lockStep(palette().id, stepAt(2).id)
    const lockedHex = stepAt(2).hex
    store().previewCurveShapePreset(curveId, 'ease-in')
    store().commitCurvePreview()
    expect(stepAt(2).hex).toBe(lockedHex)

    store().unlockStep(palette().id, stepAt(2).id)
    expect(store().applySavedCurve([palette().id], curveId)).toBe(0)
    expect(stepAt(2).hex).not.toBe(lockedHex)
  })

  it('keeps the exact hex typed into a linked step, and still allows editing it directly', () => {
    store().saveCurve(palette().id, 'lightness', 'Shared')
    store().updateStepHex(palette().id, stepAt(2).id, LOCKED_HEX)
    expect(stepAt(2).hex).toBe(LOCKED_HEX)

    store().updateCurveStep(palette().id, stepAt(2).id, 'lightness', 0.82)
    expect(stepAt(2).curveValues.lightness).toBeCloseTo(0.82, 5)
    expect(hexToOklch(stepAt(2).hex)[0]).toBeCloseTo(0.82, 2)
    expect(stepAt(2).locked).toBe(true)
  })

  it.each(['point', 'channel', 'palette'])('returns a locked step to the curve on an explicit %s reset', (scope) => {
    store().saveCurve(palette().id, 'lightness', 'Shared')
    const original = stepAt(2).curveValues.lightness
    store().updateStepHex(palette().id, stepAt(2).id, LOCKED_HEX)
    store().lockStep(palette().id, stepAt(7).id)
    const otherLocked = stepAt(7)

    if (scope === 'point') store().resetCurveOverridePoint(palette().id, stepAt(2).id, 'lightness')
    else if (scope === 'channel') store().clearCurveOverrides(palette().id, 'lightness')
    else store().clearAllCurveOverrides(palette().id)

    expect(stepAt(2).curveValues.lightness).toBeCloseTo(original, 5)
    expect(stepAt(7)).toEqual(otherLocked)
  })

  it('treats a locked step as a limit for a monotonic curve', () => {
    store().lockStep(palette().id, stepAt(5).id)
    const captured = captureCurve(palette(), 'lightness', 'Flat')
    const curve = applyCurveShapePreset({ ...captured, strategy: 'monotonic' }, 'ease-in')
    const steps = applySavedCurve(palette(), curve, backgrounds).modes.light
    const lockedL = stepAt(5).curveValues.lightness
    for (const step of steps.slice(6)) expect(step.curveValues.lightness).toBeLessThanOrEqual(lockedL)
  })
})
