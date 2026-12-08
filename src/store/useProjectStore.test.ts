import { beforeEach, describe, expect, it } from 'vitest'
import type { PaletteStep, Project } from '../types/project'
import { getActiveSteps } from '../types/project'
import { generatePaletteForMode } from '../lib/generatePalette'
import { curvePlotValue } from '../lib/curveChart'
import { applySavedCurve, curveSemanticPosition, sampleCurve, sampleCurveCorrection } from '../lib/savedCurves'
import { paletteOverrideCount } from '../lib/projectSelectors'
import { planProjectStepCount } from '../lib/structuralChangePlanner'
import { buildSemanticPaletteProposal } from '../lib/semanticPaletteProposal'
import { isBrokenRef } from '../lib/tokenResolve'
import { deserializeProject, serializeProject } from '../lib/serialization'
import { useProjectStore } from './useProjectStore'

const backgrounds = { light: '#ffffff', dark: '#000000' }

function projectWithCustomDarkPalette(): Project {
  const palette = generatePaletteForMode(
    '#684b28',
    14,
    backgrounds,
    [],
    'dark',
    { lightest: 0.96, darkest: 0.18 },
    {
      lightnessDistribution: 'perceptual',
      lightChromaFalloff: 0.75,
      darkChromaFalloff: 0.75,
    },
  )
  return {
    id: 'project',
    name: 'Project',
    previewMode: 'dark',
    stepCount: 14,
    backgrounds,
    lightnessRange: { lightest: 0.96, darkest: 0.12 },
    lightnessDistribution: 'linear',
    palettes: [palette],
    createdAt: 1,
    updatedAt: 1,
  }
}

function expectMonotonic(steps: PaletteStep[], mode: 'light' | 'dark') {
  for (let i = 1; i < steps.length; i++) {
    if (mode === 'dark') expect(steps[i]!.oklch.l).toBeGreaterThan(steps[i - 1]!.oklch.l)
    else expect(steps[i]!.oklch.l).toBeLessThan(steps[i - 1]!.oklch.l)
  }
}

function expectExactBases(project: Project) {
  for (const palette of project.palettes) {
    for (const steps of [palette.modes.light, palette.modes.dark].filter(Boolean) as PaletteStep[][]) {
      const bases = steps.filter((step) => step.isBase)
      expect(bases).toHaveLength(1)
      expect(bases[0]!.hex).toBe(palette.baseHex)
    }
  }
}

describe('palette mutation sequences', () => {
  beforeEach(() => {
    const project = projectWithCustomDarkPalette()
    useProjectStore.setState({
      activeProject: project,
      libraryProjects: [project],
      isDirty: false,
      pendingDeletion: null,
      saveBlocked: false,
      curveHistoryPast: [],
      curveHistoryFuture: [],
      curvePreview: null,
      curvePreviewKind: null,
    })
  })

  it('uses one persisted project preview mode for every palette', () => {
    expect(useProjectStore.getState().activeProject?.previewMode).toBe('dark')

    useProjectStore.getState().switchProjectPaletteMode('light')

    let updated = useProjectStore.getState().activeProject!
    expect(updated.previewMode).toBe('light')
    expect(updated.palettes.every((palette) => palette.activeMode === 'light')).toBe(true)

    useProjectStore.getState().switchProjectPaletteMode('dark')

    updated = useProjectStore.getState().activeProject!
    expect(updated.previewMode).toBe('dark')
    expect(updated.palettes.every((palette) => palette.activeMode === 'dark')).toBe(true)
    expect(updated.palettes.every((palette) => palette.modes.dark !== null)).toBe(true)
  })

  it('targets steps by stable ID even when display labels collide', () => {
    const project = useProjectStore.getState().activeProject!
    const palette = project.palettes[0]!
    const [first, second] = getActiveSteps(palette).filter((step) => !step.isBase)
    const relabeled = {
      ...palette,
      modes: {
        ...palette.modes,
        dark: palette.modes.dark!.map((step) => step.id === second!.id ? { ...step, label: first!.label } : step),
      },
    }
    useProjectStore.setState({ activeProject: { ...project, palettes: [relabeled] } })

    useProjectStore.getState().lockStep(palette.id, second!.id)

    const steps = getActiveSteps(useProjectStore.getState().activeProject!.palettes[0]!)
    expect(steps.find((step) => step.id === second!.id)?.locked).toBe(true)
    expect(steps.find((step) => step.id === first!.id)?.locked).toBe(false)
  })

  it('rejects malformed palette reorder payloads without dropping or duplicating palettes', () => {
    const project = useProjectStore.getState().activeProject!
    const second = { ...project.palettes[0]!, id: 'second-palette', name: 'Second' }
    const withTwo = { ...project, palettes: [project.palettes[0]!, second] }
    useProjectStore.setState({ activeProject: withTwo, libraryProjects: [withTwo], lastDomainError: null })
    const originalIds = withTwo.palettes.map((palette) => palette.id)

    for (const invalid of [[originalIds[0]!], [originalIds[0]!, originalIds[0]!], [originalIds[0]!, 'unknown']]) {
      useProjectStore.getState().reorderPalettes(invalid)
      expect(useProjectStore.getState().activeProject!.palettes.map((palette) => palette.id)).toEqual(originalIds)
      expect(useProjectStore.getState().lastDomainError?.code).toBe('invalid-reorder')
    }
  })

  it('enforces palette and actual-color step limits in domain commands', () => {
    useProjectStore.getState().updateProjectStepCount(20)
    let project = useProjectStore.getState().activeProject!
    expect(getActiveSteps(project.palettes[0]!)).toHaveLength(20)

    const fullPalette = project.palettes[0]!
    const fullSteps = getActiveSteps(fullPalette)
    useProjectStore.getState().insertStep(fullPalette.id, fullSteps[0]!.id, fullSteps[1]!.id)
    expect(getActiveSteps(useProjectStore.getState().activeProject!.palettes[0]!)).toHaveLength(20)
    expect(useProjectStore.getState().lastDomainError?.code).toBe('step-limit')

    project = useProjectStore.getState().activeProject!
    const tenPalettes = Array.from({ length: 10 }, (_, index) => ({
      ...project.palettes[0]!, id: `palette-${index}`,
    }))
    const atLimit = { ...project, palettes: tenPalettes }
    useProjectStore.setState({ activeProject: atLimit, libraryProjects: [atLimit], lastDomainError: null })
    useProjectStore.getState().addPalette({ ...tenPalettes[0]!, id: 'manual-extra' })
    expect(useProjectStore.getState().activeProject!.palettes).toHaveLength(10)
    expect(useProjectStore.getState().lastDomainError?.code).toBe('palette-limit')
    const blockedProposal = buildSemanticPaletteProposal(atLimit, 'success')
    expect(useProjectStore.getState().applySemanticPaletteProposal(blockedProposal)).toBe(false)
    expect(useProjectStore.getState().activeProject!.palettes).toHaveLength(10)
    expect(useProjectStore.getState().lastDomainError?.code).toBe('palette-limit')
  })

  it('preserves manual token and role overrides across semantic regeneration', () => {
    const base = useProjectStore.getState().activeProject!
    const neutral = generatePaletteForMode('#737373', 10, backgrounds, [], 'dark')
    const brand = generatePaletteForMode('#7c3aed', 10, backgrounds, [], 'dark')
    const danger = generatePaletteForMode('#e11d48', 10, backgrounds, [], 'dark')
    const project = { ...base, stepCount: 10, palettes: [neutral, brand, danger], theme: undefined }
    useProjectStore.setState({ activeProject: project, libraryProjects: [project] })

    useProjectStore.getState().suggestTokenTheme()
    const generated = useProjectStore.getState().activeProject!.theme!
    const generatedBrand = generated.groups.flatMap((group) => group.tokens).find((token) => token.id === 'surface/brand/strong')!
    expect(generatedBrand.light?.source).toBe('generated')
    expect(generatedBrand.dark?.source).toBe('generated')

    const manualStep = neutral.modes.light[2]!
    useProjectStore.getState().assignToken('surface/brand/strong', 'light', {
      paletteId: neutral.id,
      stepId: manualStep.id,
      stepLabel: manualStep.label,
    })
    useProjectStore.getState().assignRolePalette('danger', brand.id)
    const paletteCount = useProjectStore.getState().activeProject!.palettes.length
    useProjectStore.getState().suggestTokenTheme()

    const updated = useProjectStore.getState().activeProject!
    const updatedTokens = updated.theme!.groups.flatMap((group) => group.tokens)
    expect(updatedTokens.find((token) => token.id === 'surface/brand/strong')!.light).toMatchObject({
      paletteId: neutral.id,
      stepId: manualStep.id,
      source: 'manual',
    })
    expect(updatedTokens.find((token) => token.id === 'surface/danger/strong')!.light?.paletteId).toBe(brand.id)
    expect(updated.theme?.roleOverrides?.danger).toBe(brand.id)
    expect(updated.palettes).toHaveLength(paletteCount)
  })

  it('adds the exact reviewed semantic proposal in one undoable transaction and survives reopen', () => {
    const base = useProjectStore.getState().activeProject!
    const neutral = generatePaletteForMode('#737373', 10, backgrounds, [], 'dark')
    const brand = generatePaletteForMode('#7c3aed', 10, backgrounds, [], 'dark')
    const project = { ...base, stepCount: 10, palettes: [neutral, brand], theme: undefined }
    useProjectStore.setState({ activeProject: project, libraryProjects: [project] })
    useProjectStore.getState().suggestTokenTheme()
    const before = useProjectStore.getState().activeProject!
    const proposal = buildSemanticPaletteProposal(before, 'danger', { hue: 345, chroma: 0.16, envelopeExponent: 1.1, lightnessDistribution: 'perceptual' })

    const historyLength = useProjectStore.getState().curveHistoryPast.length
    expect(useProjectStore.getState().applySemanticPaletteProposal(proposal)).toBe(true)

    const updated = structuredClone(useProjectStore.getState().activeProject!)
    expect(updated.palettes.some((palette) => palette.id === proposal.palette.id && palette.baseHex === proposal.seedHex)).toBe(true)
    expect(updated.theme?.roleOverrides?.danger).toBe(proposal.palette.id)
    expect(updated.theme!.groups.flatMap((group) => group.tokens).find((token) => token.id === 'surface/danger/strong')!.light?.paletteId).toBe(proposal.palette.id)
    expect(useProjectStore.getState().curveHistoryPast).toHaveLength(historyLength + 1)
    const reopened = deserializeProject(serializeProject(updated), updated.id)
    expect(reopened.palettes.find((palette) => palette.id === proposal.palette.id)?.baseHex).toBe(proposal.seedHex)
    expect(reopened.theme?.roleOverrides?.danger).toBe(proposal.palette.id)
    expect(reopened.theme!.groups.flatMap((group) => group.tokens).find((token) => token.id === 'surface/danger/strong')!.dark?.stepId).toBeTruthy()

    useProjectStore.getState().undoCurveEdit()
    expect(useProjectStore.getState().activeProject).toEqual(before)
    useProjectStore.getState().redoCurveEdit()
    expect(useProjectStore.getState().activeProject).toEqual(updated)
  })

  it('rejects stale and malformed semantic proposals without a partial project write', () => {
    const source = useProjectStore.getState().activeProject!
    const proposal = buildSemanticPaletteProposal(source, 'danger')
    const changed = { ...source, name: 'Changed after preview', updatedAt: source.updatedAt + 1 }
    useProjectStore.setState({ activeProject: changed, libraryProjects: [changed] })

    expect(useProjectStore.getState().applySemanticPaletteProposal(proposal)).toBe(false)
    expect(useProjectStore.getState().activeProject).toEqual(changed)
    expect(useProjectStore.getState().curveHistoryPast).toHaveLength(0)

    const fresh = buildSemanticPaletteProposal(changed, 'danger')
    const malformed = { ...fresh, palette: { ...fresh.palette, modes: { ...fresh.palette.modes, dark: null } } }
    expect(useProjectStore.getState().applySemanticPaletteProposal(malformed)).toBe(false)
    expect(useProjectStore.getState().activeProject).toEqual(changed)
    expect(useProjectStore.getState().curveHistoryPast).toHaveLength(0)
  })

  it('applies a previewed structural plan atomically and restores exact states with undo and redo', () => {
    const before = structuredClone(useProjectStore.getState().activeProject!)
    const planned = planProjectStepCount(before, 8)
    if ('code' in planned) throw new Error(planned.message)

    expect(useProjectStore.getState().applyStructuralPlan(planned)).toBe(true)
    const applied = structuredClone(useProjectStore.getState().activeProject!)
    expect(applied.stepCount).toBe(8)
    expect(applied.palettes.every((palette) => getActiveSteps(palette).length === 8)).toBe(true)
    expect(useProjectStore.getState().curveHistoryPast).toHaveLength(1)

    useProjectStore.getState().undoCurveEdit()
    expect(useProjectStore.getState().activeProject).toEqual(before)
    useProjectStore.getState().redoCurveEdit()
    expect(useProjectStore.getState().activeProject).toEqual(applied)
  })

  it('rejects a stale structural plan without partially changing the project', () => {
    const source = useProjectStore.getState().activeProject!
    const planned = planProjectStepCount(source, 8)
    if ('code' in planned) throw new Error(planned.message)
    const changed = { ...source, name: 'Changed while previewing', updatedAt: source.updatedAt + 1 }
    useProjectStore.setState({ activeProject: changed })

    expect(useProjectStore.getState().applyStructuralPlan(planned)).toBe(false)
    expect(useProjectStore.getState().activeProject).toEqual(changed)
    expect(useProjectStore.getState().lastDomainError?.code).toBe('structural-apply-failed')
  })

  it('applies increases and decreases without losing theme, curve, correction, or anchor integrity', () => {
    const initial = useProjectStore.getState().activeProject!.palettes[0]!
    const curveId = useProjectStore.getState().saveCurve(initial.id, 'chroma', 'Structural chroma')!
    let project = useProjectStore.getState().activeProject!
    let palette = project.palettes[0]!
    const darkStep = getActiveSteps(palette).find((step) => !step.isBase)!
    useProjectStore.getState().updateCurveStep(palette.id, darkStep.id, 'chroma', 0.08)
    useProjectStore.getState().lockStep(palette.id, darkStep.id)
    useProjectStore.getState().switchProjectPaletteMode('light')
    palette = useProjectStore.getState().activeProject!.palettes[0]!
    const lightStep = getActiveSteps(palette).find((step) => !step.isBase)!
    useProjectStore.getState().lockStep(palette.id, lightStep.id)
    useProjectStore.getState().switchProjectPaletteMode('dark')

    project = useProjectStore.getState().activeProject!
    palette = project.palettes[0]!
    const darkRefStep = palette.modes.dark![palette.modes.dark!.length - 2]!
    const lightRefStep = palette.modes.light[1]!
    const connected: Project = {
      ...project,
      theme: { groups: [{ id: 'group', name: 'Group', description: '', tokens: [{
        id: 'token', name: 'Token', description: '',
        light: { paletteId: palette.id, stepId: lightRefStep.id, stepLabel: lightRefStep.label },
        dark: { paletteId: palette.id, stepId: darkRefStep.id, stepLabel: darkRefStep.label },
      }] }] },
    }
    useProjectStore.setState({ activeProject: connected, libraryProjects: [connected], curveHistoryPast: [], curveHistoryFuture: [] })

    for (const count of [10, 18]) {
      const before = structuredClone(useProjectStore.getState().activeProject!)
      const plan = planProjectStepCount(before, count)
      if ('code' in plan) throw new Error(plan.message)
      expect(useProjectStore.getState().applyStructuralPlan(plan)).toBe(true)
      const applied = useProjectStore.getState().activeProject!
      const appliedPalette = applied.palettes[0]!
      expect(applied.palettes).toEqual(plan.project.palettes)
      expect(applied.theme).toEqual(plan.project.theme)
      expect(appliedPalette.curveBindings?.chroma).toBe(curveId)
      expect(appliedPalette.curveCorrections?.chroma?.dark.some((point) => Math.abs(point.value) > 0.0001)).toBe(true)
      const realized = applySavedCurve(appliedPalette, applied.savedCurves!.find((curve) => curve.id === curveId)!, applied.backgrounds)
      expect(realized.modes.light.map((step) => step.hex)).toEqual(appliedPalette.modes.light.map((step) => step.hex))
      expect(realized.modes.dark!.map((step) => step.hex)).toEqual(appliedPalette.modes.dark!.map((step) => step.hex))
      const token = applied.theme!.groups[0]!.tokens[0]!
      expect(isBrokenRef(token.light!, applied.palettes, 'light')).toBe(false)
      expect(isBrokenRef(token.dark!, applied.palettes, 'dark')).toBe(false)
      for (const anchor of plan.impact.preserved.filter((impact) => impact.kind === 'anchor')) {
        expect((anchor.mode === 'light' ? appliedPalette.modes.light : appliedPalette.modes.dark)!.find((step) => step.id === anchor.targetStepId)?.locked).toBe(true)
      }
      for (const anchor of plan.impact.released.filter((impact) => impact.kind === 'anchor')) {
        expect((anchor.mode === 'light' ? appliedPalette.modes.light : appliedPalette.modes.dark)!.some((step) => step.id === anchor.sourceStepId)).toBe(false)
      }
      useProjectStore.getState().undoCurveEdit()
      expect(useProjectStore.getState().activeProject).toEqual(before)
    }
  })

  it('lets an empty project select its system preview mode before adding palettes', () => {
    const empty = { ...projectWithCustomDarkPalette(), previewMode: 'light' as const, palettes: [] }
    useProjectStore.setState({ activeProject: empty, libraryProjects: [empty], isDirty: false })

    useProjectStore.getState().switchProjectPaletteMode('dark')

    expect(useProjectStore.getState().activeProject?.previewMode).toBe('dark')
    expect(useProjectStore.getState().isDirty).toBe(true)
  })

  it('prepares palettes added through commands for the selected preview mode', () => {
    const empty = { ...projectWithCustomDarkPalette(), previewMode: 'dark' as const, palettes: [] }
    const lightOnly = generatePaletteForMode('#2563eb', 10, backgrounds, [], 'light')
    useProjectStore.setState({ activeProject: empty, libraryProjects: [empty], isDirty: false })

    useProjectStore.getState().addPalette(lightOnly)

    const added = useProjectStore.getState().activeProject!.palettes[0]!
    expect(added.activeMode).toBe('dark')
    expect(added.modes.dark).not.toBeNull()
  })

  it('does not dirty the project when reselecting an already synchronized mode', () => {
    useProjectStore.setState({ isDirty: false })

    useProjectStore.getState().switchProjectPaletteMode('dark')

    expect(useProjectStore.getState().isDirty).toBe(false)
  })

  it('inserts from the palette-specific curve without creating an anchor', () => {
    const before = useProjectStore.getState().activeProject!
    const palette = before.palettes[0]!
    const steps = getActiveSteps(palette)
    const oldIds = new Set(steps.map((step) => step.id))

    useProjectStore.getState().insertStep(palette.id, steps[8]!.id, steps[9]!.id)

    const updated = useProjectStore.getState().activeProject!
    const updatedPalette = updated.palettes[0]!
    const updatedSteps = getActiveSteps(updatedPalette)
    const inserted = updatedSteps.filter((step) => !oldIds.has(step.id))
    const expected = getActiveSteps(generatePaletteForMode(
      palette.baseHex,
      updatedSteps.length,
      backgrounds,
      [],
      'dark',
      { lightest: 0.96, darkest: 0.18 },
      {
        lightnessDistribution: 'perceptual',
        lightChromaFalloff: 0.75,
        darkChromaFalloff: 0.75,
      },
    ))
    expect(updatedSteps).toHaveLength(steps.length + 1)
    expect(inserted).toHaveLength(1)
    expect(inserted[0]!.locked).toBe(false)
    expect(updatedSteps.map((step) => step.hex)).toEqual(expected.map((step) => step.hex))
    expect(updatedPalette.lightnessRange).toEqual({ lightest: 0.96, darkest: 0.18 })
    expect(updatedPalette.lightnessDistribution).toBe('perceptual')
    expectMonotonic(updatedSteps, 'dark')
    expectExactBases(updated)
  })

  it('fits from a locked step, clears obsolete anchors, and preserves the palette step count', () => {
    const before = useProjectStore.getState().activeProject!
    const palette = before.palettes[0]!
    const steps = getActiveSteps(palette)
    const selected = steps[9]!
    useProjectStore.getState().lockStep(palette.id, selected.id)

    const lockedProject = useProjectStore.getState().activeProject!
    const lockedPalette = lockedProject.palettes[0]!
    const lockedStep = getActiveSteps(lockedPalette).find((step) => step.id === selected.id)!
    useProjectStore.getState().recalibratePaletteToStep(lockedPalette.id, lockedStep.id)

    const updated = useProjectStore.getState().activeProject!
    const updatedPalette = updated.palettes[0]!
    expect(updatedPalette.baseHex).toBe(lockedStep.hex)
    expect(updatedPalette.modes.light).toHaveLength(palette.modes.light.length)
    expect(updatedPalette.modes.dark).toHaveLength(palette.modes.dark!.length)
    expect(updatedPalette.modes.light.every((step) => !step.locked)).toBe(true)
    expect(updatedPalette.modes.dark!.every((step) => !step.locked)).toBe(true)
    expectMonotonic(updatedPalette.modes.light, 'light')
    expectMonotonic(updatedPalette.modes.dark!, 'dark')
    expectExactBases(updated)
  })

  it('materializes project-wide curve changes into each palette configuration', () => {
    useProjectStore.getState().updateLightnessRange({ lightest: 0.9, darkest: 0.2 })

    const updated = useProjectStore.getState().activeProject!
    const palette = updated.palettes[0]!
    expect(palette.preset).toBe('manual')
    expect(palette.lightnessRange).toEqual({ lightest: 0.9, darkest: 0.2 })
    expect(palette.lightnessDistribution).toBe('perceptual')
    expectMonotonic(palette.modes.light, 'light')
    expectMonotonic(palette.modes.dark!, 'dark')
    expectExactBases(updated)
  })

  it('returns to a smooth curve after an insert/delete cycle', () => {
    const before = useProjectStore.getState().activeProject!
    const palette = before.palettes[0]!
    const steps = getActiveSteps(palette)
    const oldIds = new Set(steps.map((step) => step.id))
    useProjectStore.getState().insertStep(palette.id, steps[7]!.id, steps[8]!.id)

    const insertedPalette = useProjectStore.getState().activeProject!.palettes[0]!
    const insertedSteps = getActiveSteps(insertedPalette)
    const inserted = insertedSteps.find((step) => !oldIds.has(step.id))!
    useProjectStore.getState().deleteStep(insertedPalette.id, inserted.id)

    const updated = useProjectStore.getState().activeProject!
    const updatedPalette = updated.palettes[0]!
    const updatedSteps = getActiveSteps(updatedPalette)
    expect(updatedSteps).toHaveLength(steps.length)
    expect([...oldIds].every((id) => updatedSteps.some((step) => step.id === id))).toBe(true)
    expectMonotonic(updatedSteps, 'dark')
    expectExactBases(updated)
  })

  it('clears old anchors when applying a new starting recipe', () => {
    const before = useProjectStore.getState().activeProject!
    const palette = before.palettes[0]!
    const step = getActiveSteps(palette)[8]!
    useProjectStore.getState().lockStep(palette.id, step.id)
    useProjectStore.getState().applyPalettePreset(palette.id, 'muted')

    const updated = useProjectStore.getState().activeProject!
    const updatedPalette = updated.palettes[0]!
    expect(updatedPalette.preset).toBe('muted')
    expect(updatedPalette.modes.light.every((candidate) => !candidate.locked)).toBe(true)
    expect(updatedPalette.modes.dark!.every((candidate) => !candidate.locked)).toBe(true)
    expectMonotonic(updatedPalette.modes.light, 'light')
    expectMonotonic(updatedPalette.modes.dark!, 'dark')
    expectExactBases(updated)
  })

  it('edits one unbound chart point without recalibrating its neighbors', () => {
    const palette = useProjectStore.getState().activeProject!.palettes[0]!
    const before = getActiveSteps(palette)
    const index = before.findIndex((step) => !step.isBase && step.oklch.c >= 0.01)
    const step = before[index]!
    const baseHue = before.find((candidate) => candidate.isBase)!.oklch.h
    const chromaBefore = curvePlotValue(step, baseHue, 'chroma')
    const current = curvePlotValue(step, baseHue, 'hue')
    const next = current > 0.5 ? 0.1 : 0.9

    useProjectStore.getState().updateCurveStep(palette.id, step.id, 'hue', next)

    const after = getActiveSteps(useProjectStore.getState().activeProject!.palettes[0]!)
    expect(after[index]!.hex).not.toBe(before[index]!.hex)
    expect(curvePlotValue(after[index]!, baseHue, 'chroma')).toBeCloseTo(chromaBefore, 6)
    expect(after.filter((_, candidateIndex) => candidateIndex !== index).map((candidate) => candidate.hex))
      .toEqual(before.filter((_, candidateIndex) => candidateIndex !== index).map((candidate) => candidate.hex))
  })

  it('allows an unbound lightness point to cross its neighbors without moving them', () => {
    const palette = useProjectStore.getState().activeProject!.palettes[0]!
    const before = getActiveSteps(palette)
    const index = before.findIndex((step, candidateIndex) => !step.isBase && candidateIndex > 0 && candidateIndex < before.length - 1)
    const step = before[index]!
    const neighborHexes = [before[index - 1]!.hex, before[index + 1]!.hex]

    useProjectStore.getState().updateCurveStep(palette.id, step.id, 'lightness', 1)

    const after = getActiveSteps(useProjectStore.getState().activeProject!.palettes[0]!)
    expect(after[index]!.oklch.l).toBeCloseTo(1, 2)
    expect([after[index - 1]!.hex, after[index + 1]!.hex]).toEqual(neighborHexes)
  })

  it('keeps curve intent exact across sequential drag-equivalent channel edits', () => {
    const palette = useProjectStore.getState().activeProject!.palettes[0]!
    const step = getActiveSteps(palette).find((candidate) => !candidate.isBase)!

    useProjectStore.getState().updateCurveStep(palette.id, step.id, 'lightness', 0.413257)
    useProjectStore.getState().updateCurveStep(palette.id, step.id, 'hue', 0.827311)

    const edited = getActiveSteps(useProjectStore.getState().activeProject!.palettes[0]!)
      .find((candidate) => candidate.id === step.id)!
    expect(edited.curveValues.lightness).toBe(0.413257)
    expect(edited.curveValues.hue).toBe(0.827311)
    expect(edited.hex).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('applies free, monotonic, smooth, and anchored interaction strategies explicitly', () => {
    let palette = useProjectStore.getState().activeProject!.palettes[0]!
    let steps = getActiveSteps(palette)
    const index = steps.findIndex((step, candidateIndex) => !step.isBase && candidateIndex > 1 && candidateIndex < steps.length - 2)

    useProjectStore.getState().updateCurveStrategy(palette.id, 'lightness', 'monotonic')
    useProjectStore.getState().updateCurveStep(palette.id, steps[index]!.id, 'lightness', 1)
    palette = useProjectStore.getState().activeProject!.palettes[0]!
    steps = getActiveSteps(palette)
    const neighborValues = [steps[index - 1]!.curveValues.lightness, steps[index + 1]!.curveValues.lightness]
    expect(steps[index]!.curveValues.lightness).toBeGreaterThanOrEqual(Math.min(...neighborValues))
    expect(steps[index]!.curveValues.lightness).toBeLessThanOrEqual(Math.max(...neighborValues))

    useProjectStore.getState().updateCurveStrategy(palette.id, 'chroma', 'smooth')
    const neighborBefore = steps[index - 1]!.curveValues.chroma
    useProjectStore.getState().updateCurveStep(palette.id, steps[index]!.id, 'chroma', 0)
    palette = useProjectStore.getState().activeProject!.palettes[0]!
    steps = getActiveSteps(palette)
    expect(steps[index - 1]!.curveValues.chroma).not.toBe(neighborBefore)

    const base = steps.find((step) => step.isBase)!
    useProjectStore.getState().updateCurveStrategy(palette.id, 'lightness', 'anchored')
    useProjectStore.getState().updateCurveStep(palette.id, base.id, 'lightness', 0)
    const anchoredBase = getActiveSteps(useProjectStore.getState().activeProject!.palettes[0]!).find((step) => step.isBase)!
    expect(anchoredBase.curveValues.lightness).toBe(base.curveValues.lightness)

    useProjectStore.getState().updateCurveStrategy(palette.id, 'lightness', 'free')
    useProjectStore.getState().updateCurveStep(palette.id, base.id, 'lightness', 0.7)
    const freeBase = getActiveSteps(useProjectStore.getState().activeProject!.palettes[0]!).find((step) => step.isBase)!
    expect(freeBase.curveValues.lightness).toBeCloseTo(0.7, 2)
    expect(freeBase.hex).not.toBe(base.hex)
  })

  it('edits a base curve point and keeps the base synchronized across modes', () => {
    const palette = useProjectStore.getState().activeProject!.palettes[0]!
    const base = getActiveSteps(palette).find((step) => step.isBase)!
    const beforeHex = palette.baseHex

    useProjectStore.getState().updateCurveStep(palette.id, base.id, 'lightness', 0.7)

    const updated = useProjectStore.getState().activeProject!
    expect(updated.palettes[0]!.baseHex).not.toBe(beforeHex)
    expect(updated.palettes[0]!.modes.light.find((step) => step.isBase)!.oklch.l).toBeCloseTo(0.7, 2)
    expect(updated.palettes[0]!.modes.light.find((step) => step.isBase)!.curveValues.lightness).toBeCloseTo(0.7, 2)
    expectExactBases(updated)
  })

  it('keeps palette edits local while isolated curve edits propagate to linked palettes', () => {
    const project = useProjectStore.getState().activeProject!
    const source = project.palettes[0]!
    const target = generatePaletteForMode('#2563eb', 14, backgrounds, [], 'dark')
    useProjectStore.setState({ activeProject: { ...project, palettes: [source, target] } })

    const curveId = useProjectStore.getState().saveCurve(source.id, 'chroma', 'Shared chroma')!
    useProjectStore.getState().applySavedCurve([target.id], curveId)
    const linked = useProjectStore.getState().activeProject!
    const linkedSource = linked.palettes.find((palette) => palette.id === source.id)!
    const linkedTarget = linked.palettes.find((palette) => palette.id === target.id)!
    const targetBefore = getActiveSteps(linkedTarget)[4]!.hex
    const sourceNeighborBefore = getActiveSteps(linkedSource)[3]!.hex
    const targetNeighborBefore = getActiveSteps(linkedTarget)[3]!.hex
    const sourceStep = getActiveSteps(linkedSource)[4]!
    const sharedBefore = linked.savedCurves!.find((curve) => curve.id === curveId)!

    useProjectStore.getState().updateCurveStep(linkedSource.id, sourceStep.id, 'chroma', 0.08)

    const locallyEdited = useProjectStore.getState().activeProject!
    const editedSource = locallyEdited.palettes.find((palette) => palette.id === source.id)!
    expect(locallyEdited.savedCurves!.find((curve) => curve.id === curveId)!.points).toEqual(sharedBefore.points)
    expect(editedSource.curveCorrections?.chroma?.dark.length).toBe(getActiveSteps(editedSource).length)
    expect(getActiveSteps(locallyEdited.palettes.find((palette) => palette.id === target.id)!)[4]!.hex).toBe(targetBefore)
    expect(getActiveSteps(editedSource)[3]!.hex).toBe(sourceNeighborBefore)
    expect(getActiveSteps(locallyEdited.palettes.find((palette) => palette.id === target.id)!)[3]!.hex).toBe(targetNeighborBefore)

    const position = curveSemanticPosition(sourceStep, linkedSource.activeMode)
    const targetBeforeSharedEdit = getActiveSteps(locallyEdited.palettes.find((palette) => palette.id === target.id)!)[4]!.hex
    useProjectStore.getState().updateSavedCurveAtPosition(curveId, position, Math.max(0, sampleCurve(sharedBefore, position) - 0.12))
    const sharedEdited = useProjectStore.getState().activeProject!
    expect(getActiveSteps(sharedEdited.palettes.find((palette) => palette.id === target.id)!)[4]!.hex).not.toBe(targetBeforeSharedEdit)
    expect(sharedEdited.palettes.find((palette) => palette.id === source.id)!.curveCorrections?.chroma?.dark.length).toBeGreaterThan(0)
  })

  it('saves a curve set as three linked typed curves', () => {
    const palette = useProjectStore.getState().activeProject!.palettes[0]!
    const setId = useProjectStore.getState().saveCurveSet(palette.id, 'Product ramp')!
    const updated = useProjectStore.getState().activeProject!
    const curveSet = updated.curveSets?.find((candidate) => candidate.id === setId)!
    const updatedPalette = updated.palettes[0]!

    expect(updated.savedCurves).toHaveLength(3)
    expect(curveSet.name).toBe('Product ramp')
    expect(updatedPalette.curveBindings).toEqual(curveSet.curveIds)
  })

  it('keeps a saved curve linked when a linked step is edited by hex', () => {
    const palette = useProjectStore.getState().activeProject!.palettes[0]!
    const curveId = useProjectStore.getState().saveCurve(palette.id, 'lightness', 'Shared lightness')!
    const step = getActiveSteps(palette).find((candidate) => !candidate.isBase)!

    useProjectStore.getState().updateStepHex(palette.id, step.id, '#3f4854')

    const updated = useProjectStore.getState().activeProject!.palettes[0]!
    expect(updated.curveBindings?.lightness).toBe(curveId)
    expect(updated.curveCorrections?.lightness?.dark.length).toBe(getActiveSteps(updated).length)
    expect(updated.curveCorrections?.lightness?.dark.some((point) => Math.abs(point.value) > 0.0001)).toBe(true)
  })

  it('preserves local corrections when a linked palette changes step count', () => {
    const palette = useProjectStore.getState().activeProject!.palettes[0]!
    const curveId = useProjectStore.getState().saveCurve(palette.id, 'chroma', 'Shared chroma')!
    const step = getActiveSteps(palette)[4]!
    useProjectStore.getState().updateCurveStep(palette.id, step.id, 'chroma', 0.08)

    useProjectStore.getState().updatePaletteStepCount(palette.id, 10)

    const updated = useProjectStore.getState().activeProject!.palettes[0]!
    expect(updated.curveBindings?.chroma).toBe(curveId)
    expect(updated.curveCorrections?.chroma?.dark.some((point) => Math.abs(point.value) > 0.0001)).toBe(true)
    expect(getActiveSteps(updated)).toHaveLength(10)
  })

  it('keeps local corrections separate between light and dark modes', () => {
    const palette = useProjectStore.getState().activeProject!.palettes[0]!
    const curveId = useProjectStore.getState().saveCurve(palette.id, 'chroma', 'Mode-aware chroma')!
    const darkStep = getActiveSteps(palette)[4]!
    useProjectStore.getState().updateCurveStep(palette.id, darkStep.id, 'chroma', 0.08)
    useProjectStore.getState().switchPaletteMode(palette.id, 'light')

    let updated = useProjectStore.getState().activeProject!.palettes[0]!
    expect(updated.curveBindings?.chroma).toBe(curveId)
    expect(updated.curveCorrections?.chroma?.dark.some((point) => Math.abs(point.value) > 0.0001)).toBe(true)
    expect(updated.curveCorrections?.chroma?.light).toEqual([])

    const lightStep = getActiveSteps(updated).find((candidate) => !candidate.isBase)!
    useProjectStore.getState().updateCurveStep(updated.id, lightStep.id, 'chroma', 0.12)
    updated = useProjectStore.getState().activeProject!.palettes[0]!
    expect(updated.curveCorrections?.chroma?.light.some((point) => Math.abs(point.value) > 0.0001)).toBe(true)
  })

  it('applies a saved curve to multiple palettes in one operation', () => {
    const project = useProjectStore.getState().activeProject!
    const source = project.palettes[0]!
    const blue = generatePaletteForMode('#2563eb', 14, backgrounds, [], 'light')
    const red = generatePaletteForMode('#dc2626', 14, backgrounds, [], 'light')
    useProjectStore.setState({ activeProject: { ...project, palettes: [source, blue, red] } })

    const curveId = useProjectStore.getState().saveCurve(source.id, 'lightness', 'Shared lightness')!
    useProjectStore.getState().applySavedCurve([blue.id, red.id], curveId)

    const updated = useProjectStore.getState().activeProject!
    expect(updated.palettes.find((palette) => palette.id === blue.id)!.curveBindings?.lightness).toBe(curveId)
    expect(updated.palettes.find((palette) => palette.id === red.id)!.curveBindings?.lightness).toBe(curveId)
    expect(updated.palettes.find((palette) => palette.id === source.id)!.curveBindings?.lightness).toBe(curveId)
  })

  it('edits an isolated curve, reshapes it, and can detach a linked color', () => {
    const palette = useProjectStore.getState().activeProject!.palettes[0]!
    const curveId = useProjectStore.getState().saveCurve(palette.id, 'lightness', 'Editable')!
    const before = useProjectStore.getState().activeProject!.savedCurves!.find((curve) => curve.id === curveId)!
    const backgroundBefore = getActiveSteps(useProjectStore.getState().activeProject!.palettes[0]!).map((step) => step.hex)
    const neighborBefore = before.points[3]!.value

    useProjectStore.getState().updateSavedCurveAtPosition(curveId, before.points[4]!.position, 0.42)
    const edited = useProjectStore.getState().activeProject!.savedCurves!.find((curve) => curve.id === curveId)!
    expect(edited.points[4]!.value).toBeCloseTo(0.42)
    expect(edited.points[3]!.value).toBe(neighborBefore)
    expect(getActiveSteps(useProjectStore.getState().activeProject!.palettes[0]!).map((step) => step.hex)).not.toEqual(backgroundBefore)

    const committedValue = edited.points[5]!.value
    const previewValue = (edited.points[5]!.value + edited.points[6]!.value) / 2
    useProjectStore.getState().previewSavedCurvePoint(curveId, edited.points[5]!.id, previewValue)
    expect(useProjectStore.getState().curvePreviewKind).toBe('drag')
    expect(useProjectStore.getState().curvePreview!.points[5]!.value).toBeCloseTo(previewValue)
    expect(useProjectStore.getState().curvePreview!.points[4]!.value).toBeCloseTo(edited.points[4]!.value)
    expect(useProjectStore.getState().activeProject!.savedCurves!.find((curve) => curve.id === curveId)!.points[5]!.value).toBe(committedValue)
    useProjectStore.getState().commitCurvePreview()
    expect(useProjectStore.getState().activeProject!.savedCurves!.find((curve) => curve.id === curveId)!.points[5]!.value).toBeCloseTo(previewValue)

    useProjectStore.getState().previewCurveShapePreset(curveId, 'ease-in-out')
    const preview = useProjectStore.getState().curvePreview!
    const committedBackgroundBefore = getActiveSteps(useProjectStore.getState().activeProject!.palettes[0]!).map((step) => step.hex)
    expect(preview.points[4]!.value).not.toBeCloseTo(0.42)
    expect(useProjectStore.getState().activeProject!.savedCurves!.find((curve) => curve.id === curveId)!.points[4]!.value).toBeCloseTo(0.42)

    useProjectStore.getState().cancelCurvePreview()
    expect(useProjectStore.getState().curvePreview).toBeNull()
    useProjectStore.getState().previewCurveShapePreset(curveId, 'ease-in-out')
    useProjectStore.getState().commitCurvePreview()
    const reshaped = useProjectStore.getState().activeProject!.savedCurves!.find((curve) => curve.id === curveId)!
    expect(reshaped.points[4]!.value).not.toBeCloseTo(0.42)
    expect(getActiveSteps(useProjectStore.getState().activeProject!.palettes[0]!).map((step) => step.hex)).not.toEqual(committedBackgroundBefore)

    useProjectStore.getState().undoCurveEdit()
    expect(useProjectStore.getState().activeProject!.savedCurves!.find((curve) => curve.id === curveId)!.points[4]!.value).toBeCloseTo(0.42)
    useProjectStore.getState().redoCurveEdit()
    expect(useProjectStore.getState().activeProject!.savedCurves!.find((curve) => curve.id === curveId)!.points[4]!.value).toBeCloseTo(reshaped.points[4]!.value)

    useProjectStore.getState().detachSavedCurve(palette.id, 'lightness')
    expect(useProjectStore.getState().activeProject!.palettes[0]!.curveBindings?.lightness).toBeUndefined()
  })

  it('resets point, channel, and palette overrides without detaching shared curves, with undo and redo', () => {
    const initial = useProjectStore.getState().activeProject!.palettes[0]!
    const chromaCurveId = useProjectStore.getState().saveCurve(initial.id, 'chroma', 'Shared chroma')!
    const darkPalette = useProjectStore.getState().activeProject!.palettes[0]!
    const darkStep = getActiveSteps(darkPalette).find((step) => !step.isBase)!
    const darkValue = curvePlotValue(darkStep, getActiveSteps(darkPalette).find((step) => step.isBase)!.oklch.h, 'chroma')
    useProjectStore.getState().updateCurveStep(darkPalette.id, darkStep.id, 'chroma', Math.max(0, darkValue - 0.08))

    let edited = useProjectStore.getState().activeProject!.palettes[0]!
    const darkPosition = curveSemanticPosition(getActiveSteps(edited).find((step) => step.label === darkStep.label)!, 'dark')
    expect(Math.abs(sampleCurveCorrection(edited.curveCorrections?.chroma?.dark, darkPosition))).toBeGreaterThan(0.0001)
    const pointOverrideState = structuredClone(edited.curveCorrections)

    useProjectStore.getState().resetCurveOverridePoint(edited.id, darkStep.id, 'chroma')
    edited = useProjectStore.getState().activeProject!.palettes[0]!
    expect(edited.curveBindings?.chroma).toBe(chromaCurveId)
    expect(sampleCurveCorrection(edited.curveCorrections?.chroma?.dark, darkPosition)).toBeCloseTo(0)
    useProjectStore.getState().undoCurveEdit()
    expect(useProjectStore.getState().activeProject!.palettes[0]!.curveCorrections).toEqual(pointOverrideState)
    useProjectStore.getState().redoCurveEdit()
    expect(sampleCurveCorrection(useProjectStore.getState().activeProject!.palettes[0]!.curveCorrections?.chroma?.dark, darkPosition)).toBeCloseTo(0)

    useProjectStore.getState().undoCurveEdit()
    useProjectStore.getState().switchProjectPaletteMode('light')
    edited = useProjectStore.getState().activeProject!.palettes[0]!
    const lightStep = getActiveSteps(edited).find((step) => !step.isBase)!
    const baseHue = getActiveSteps(edited).find((step) => step.isBase)!.oklch.h
    useProjectStore.getState().updateCurveStep(edited.id, lightStep.id, 'chroma', Math.max(0, curvePlotValue(lightStep, baseHue, 'chroma') - 0.06))
    const hueCurveId = useProjectStore.getState().saveCurve(edited.id, 'hue', 'Shared hue')!
    edited = useProjectStore.getState().activeProject!.palettes[0]!
    useProjectStore.getState().updateCurveStep(edited.id, lightStep.id, 'hue', Math.min(1, curvePlotValue(lightStep, baseHue, 'hue') + 0.08))

    const beforeChannelClear = structuredClone(useProjectStore.getState().activeProject!.palettes[0]!.curveCorrections)
    useProjectStore.getState().clearCurveOverrides(edited.id, 'chroma')
    edited = useProjectStore.getState().activeProject!.palettes[0]!
    expect(edited.curveBindings?.chroma).toBe(chromaCurveId)
    expect(edited.curveBindings?.hue).toBe(hueCurveId)
    expect(edited.curveCorrections?.chroma).toBeUndefined()
    expect(edited.curveCorrections?.hue).toBeDefined()
    useProjectStore.getState().undoCurveEdit()
    expect(useProjectStore.getState().activeProject!.palettes[0]!.curveCorrections).toEqual(beforeChannelClear)
    useProjectStore.getState().redoCurveEdit()

    useProjectStore.getState().clearAllCurveOverrides(edited.id)
    edited = useProjectStore.getState().activeProject!.palettes[0]!
    expect(edited.curveCorrections).toBeUndefined()
    expect(edited.curveBindings).toEqual({ chroma: chromaCurveId, hue: hueCurveId })
    expect(paletteOverrideCount(edited)).toBe(0)
    useProjectStore.getState().undoCurveEdit()
    expect(useProjectStore.getState().activeProject!.palettes[0]!.curveCorrections?.hue).toBeDefined()
  })
})
