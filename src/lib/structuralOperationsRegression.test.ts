// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import type { Palette, Project } from '../types/project'
import { generatePaletteForMode } from './generatePalette'
import { captureCurve } from './savedCurves'
import { deserializeProject, serializeProject } from './serialization'
import { planProjectStepCount, planStructuralChange, type StructuralImpactReport, type StructuralPlan } from './structuralChangePlanner'
import { useProjectStore } from '../store/useProjectStore'

const backgrounds = { light: '#ffffff', dark: '#000000' }

function connectedFixture(): Project {
  const generated = generatePaletteForMode('#2563eb', 5, backgrounds, [], 'dark')
  const curve = captureCurve(generated, 'chroma', 'Shared chroma', 1)
  const light = generated.modes.light.map((step, index) => ({ ...step, label: index < 2 ? 100 : step.label, locked: index === 0 || index === 1 }))
  const dark = generated.modes.dark!.map((step, index) => ({ ...step, label: index === 3 || index === 4 ? 100 : step.label, locked: index === 3 || index === 4 }))
  const palette: Palette = {
    ...generated,
    modes: { light, dark },
    curveBindings: { chroma: curve.id, hue: 'missing-curve' },
    curveCorrections: {
      chroma: {
        light: [{ id: 'correction-light', position: 0.25, value: 0.05 }],
        dark: [{ id: 'correction-dark', position: 0.75, value: -0.04 }],
      },
    },
  }
  return {
    id: 'structural-matrix', curveDataVersion: 2, name: 'Structural matrix', previewMode: 'dark', stepCount: 5,
    labelScale: { end: 365 },
    backgrounds, lightnessRange: { lightest: 0.96, darkest: 0.12 }, palettes: [palette], savedCurves: [curve],
    theme: { groups: [{ id: 'group', name: 'Group', description: '', tokens: [
      {
        id: 'retained', name: 'Retained', description: '',
        light: { paletteId: palette.id, stepId: light[0]!.id, stepLabel: light[0]!.label },
        dark: { paletteId: palette.id, stepId: dark[4]!.id, stepLabel: dark[4]!.label },
      },
      {
        id: 'removed', name: 'Removed', description: '',
        light: { paletteId: palette.id, stepId: light[1]!.id, stepLabel: light[1]!.label },
        dark: { paletteId: palette.id, stepId: dark[3]!.id, stepLabel: dark[3]!.label },
      },
      {
        id: 'broken', name: 'Broken', description: '',
        light: { paletteId: palette.id, stepId: 'missing-step', stepLabel: 100 }, dark: null,
      },
    ] }] },
    createdAt: 1, updatedAt: 1,
  }
}

function expectCompleteImpact(impact: StructuralImpactReport, counts: [number, number, number, number]) {
  expect(impact.counts).toEqual({ preserved: counts[0], remapped: counts[1], released: counts[2], broken: counts[3] })
  const all = [...impact.preserved, ...impact.remapped, ...impact.released, ...impact.broken]
  expect(all).toHaveLength(counts.reduce((sum, count) => sum + count, 0))
  expect(new Set(all.map((item) => item.id)).size).toBe(all.length)
  expect(impact.broken.every((item) => item.context.length > 0)).toBe(true)
}

function requirePlan(result: ReturnType<typeof planStructuralChange>): StructuralPlan {
  if (!result.ok) throw new Error(result.error.message)
  return result.plan
}

describe('structural operations regression matrix', () => {
  beforeEach(() => {
    localStorage.clear()
    const project = connectedFixture()
    useProjectStore.setState({
      activeProject: project, libraryProjects: [project], isDirty: false, lastDomainError: null,
      curveHistoryPast: [], curveHistoryFuture: [], curvePreview: null, curvePreviewKind: null,
    })
  })

  it.each([
    ['increase', 7, [9, 2, 0, 2] as [number, number, number, number]],
    ['decrease', 3, [5, 4, 2, 2] as [number, number, number, number]],
  ])('covers step %s with a full reference-impact accounting', (_name, count, counts) => {
    const source = connectedFixture()
    const result = planProjectStepCount(source, count)
    if ('code' in result) throw new Error(result.message)
    expectCompleteImpact(result.impact, counts)
    expect(result.impact.preserved.filter((item) => item.kind === 'token').every((item) => item.sourceStepId === item.targetStepId)).toBe(true)
    expect(result.impact.remapped.filter((item) => item.kind === 'token').every((item) => item.sourceStepId !== item.targetStepId)).toBe(true)
    expect(result.project.palettes[0]!.curveBindings).toEqual(source.palettes[0]!.curveBindings)
    expect(result.project.palettes[0]!.curveCorrections?.chroma?.light[0]?.id).toBe('correction-light')
    expect(result.project.palettes[0]!.curveCorrections?.chroma?.dark[0]?.id).toBe('correction-dark')
    for (const steps of [result.project.palettes[0]!.modes.light, result.project.palettes[0]!.modes.dark!]) {
      expect(steps[0]!.label).toBe(50)
      expect(steps[steps.length - 1]!.label).toBe(365)
    }
  })

  it('covers insertion and cross-mode removal without using display labels as identity', () => {
    const source = connectedFixture()
    const palette = source.palettes[0]!
    const inserted = requirePlan(planStructuralChange(source, {
      kind: 'insert', paletteId: palette.id, leftStepId: palette.modes.dark![1]!.id, rightStepId: palette.modes.dark![2]!.id,
    }))
    expect(inserted.palette.modes.light).toHaveLength(6)
    expect(inserted.palette.modes.dark).toHaveLength(6)
    expectCompleteImpact(inserted.impact, [9, 2, 0, 2])

    const removedStepId = palette.modes.dark![3]!.id
    const removed = requirePlan(planStructuralChange(source, { kind: 'remove', paletteId: palette.id, stepId: removedStepId }))
    expect(removed.palette.modes.light).toHaveLength(4)
    expect(removed.palette.modes.dark).toHaveLength(4)
    expectCompleteImpact(removed.impact, [5, 4, 2, 2])
    expect(removed.impact.released.map((item) => item.mode).sort()).toEqual(['dark', 'light'])
    expect(removed.impact.remapped.filter((item) => item.kind === 'token')).toHaveLength(2)
  })

  it('keeps semantic collision tie-breaking deterministic in both modes', () => {
    const source = connectedFixture()
    const first = planProjectStepCount(source, 3)
    const second = planProjectStepCount(source, 3)
    if ('code' in first || 'code' in second) throw new Error('planning failed')
    expect(first).toEqual(second)
    for (const mode of ['light', 'dark'] as const) {
      const remapped = first.impact.remapped.find((item) => item.kind === 'token' && item.mode === mode)!
      const target = (mode === 'light' ? first.project.palettes[0]!.modes.light : first.project.palettes[0]!.modes.dark)!
        .find((step) => step.id === remapped.targetStepId)!
      expect(target).toBeDefined()
    }
  })

  it('rolls back a malformed apply and supports exact apply, undo, redo, save, and reopen', () => {
    const source = structuredClone(useProjectStore.getState().activeProject!)
    const plan = planProjectStepCount(source, 3)
    if ('code' in plan) throw new Error(plan.message)
    const malformed = { ...plan, sourceUpdatedAt: source.updatedAt + 1 }
    expect(useProjectStore.getState().applyStructuralPlan(malformed)).toBe(false)
    expect(useProjectStore.getState().activeProject).toEqual(source)

    expect(useProjectStore.getState().applyStructuralPlan(plan)).toBe(true)
    const applied = structuredClone(useProjectStore.getState().activeProject!)
    useProjectStore.getState().undoCurveEdit()
    expect(useProjectStore.getState().activeProject).toEqual(source)
    useProjectStore.getState().redoCurveEdit()
    expect(useProjectStore.getState().activeProject).toEqual(applied)

    useProjectStore.getState().saveNow()
    const saved = structuredClone(useProjectStore.getState().activeProject!)
    useProjectStore.getState().closeProject()
    useProjectStore.getState().openProject(saved.id)
    const reopened = useProjectStore.getState().activeProject!
    expect(reopened).toEqual(deserializeProject(serializeProject(saved), saved.id))
    expect(reopened.theme).toEqual(saved.theme)
    expect(reopened.palettes[0]!.curveBindings).toEqual(saved.palettes[0]!.curveBindings)
    expect(reopened.palettes[0]!.curveCorrections).toEqual(saved.palettes[0]!.curveCorrections)
  })
})
