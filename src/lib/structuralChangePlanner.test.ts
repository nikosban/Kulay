import { describe, expect, it } from 'vitest'
import type { Palette, Project } from '../types/project'
import { generatePaletteForMode } from './generatePalette'
import { captureCurve, curveSemanticPosition } from './savedCurves'
import { planStructuralChange, type StructuralPlan } from './structuralChangePlanner'

const backgrounds = { light: '#ffffff', dark: '#000000' }

function fixture(stepCount = 6): Project {
  const generated = generatePaletteForMode('#2563eb', stepCount, backgrounds, [], 'dark')
  const light = generated.modes.light.map((step, index) => ({ ...step, locked: index !== 2 }))
  const dark = generated.modes.dark!.map((step, index) => ({ ...step, locked: index !== 2 }))
  const curve = captureCurve(generated, 'chroma', 'Shared chroma', 1)
  const palette: Palette = {
    ...generated,
    modes: { light, dark },
    curveBindings: { chroma: curve.id, hue: 'missing-curve' },
    curveCorrections: {
      chroma: {
        light: [{ id: 'light-correction', position: 0.33, value: 0.04 }],
        dark: [{ id: 'dark-correction', position: 0.66, value: -0.03 }],
      },
    },
  }
  return {
    id: 'project', name: 'Planner', previewMode: 'dark', stepCount, backgrounds,
    lightnessRange: { lightest: 0.96, darkest: 0.12 }, palettes: [palette], savedCurves: [curve],
    theme: { groups: [{
      id: 'surface', name: 'Surface', description: 'Surface tokens', tokens: [
        { id: 'surface/base', name: 'surface/base', description: 'Base', light: { paletteId: palette.id, stepId: light[2]!.id, stepLabel: light[2]!.label }, dark: { paletteId: palette.id, stepId: dark[2]!.id, stepLabel: dark[2]!.label } },
        { id: 'surface/broken', name: 'surface/broken', description: 'Broken', light: { paletteId: palette.id, stepId: 'missing-step', stepLabel: 9999 }, dark: null },
      ],
    }] },
    createdAt: 1, updatedAt: 1,
  }
}

function successful(project: Project, request: Parameters<typeof planStructuralChange>[1]): StructuralPlan {
  const result = planStructuralChange(project, request)
  expect(result.ok).toBe(true)
  if (!result.ok) throw new Error(result.error.message)
  return result.plan
}

describe('structural change planner', () => {
  it('is deterministic, preserves surviving IDs, and classifies every inbound reference exactly once', () => {
    const project = fixture()
    const sourceSnapshot = structuredClone(project)
    const palette = project.palettes[0]!
    const request = { kind: 'step-count' as const, paletteId: palette.id, count: 8 }
    const first = successful(project, request)
    const second = successful(project, request)

    expect(first).toEqual(second)
    expect(first.palette.modes.light).toHaveLength(8)
    expect(first.palette.modes.dark).toHaveLength(8)
    for (const mode of ['light', 'dark'] as const) {
      const oldIds = new Set((palette.modes[mode] ?? []).map((step) => step.id))
      expect((first.palette.modes[mode] ?? []).filter((step) => oldIds.has(step.id))).toHaveLength(6)
    }
    const impacts = [...first.impact.preserved, ...first.impact.remapped, ...first.impact.released, ...first.impact.broken]
    expect(new Set(impacts.map((impact) => impact.id)).size).toBe(impacts.length)
    expect(Object.values(first.impact.counts).reduce((sum, count) => sum + count, 0)).toBe(impacts.length)
    expect(first.impact.broken.some((impact) => impact.context.includes('surface/broken'))).toBe(true)
    expect(first.impact.broken.some((impact) => impact.context.includes('missing-curve'))).toBe(true)
    expect(project).toEqual(sourceSnapshot)
  })

  it('plans increases, decreases, insertion, removal, and anchor release across both modes', () => {
    const project = fixture()
    const palette = project.palettes[0]!
    const activeSteps = palette.modes.dark!
    expect(successful(project, { kind: 'insert', paletteId: palette.id, leftStepId: activeSteps[1]!.id, rightStepId: activeSteps[2]!.id }).palette.modes.light).toHaveLength(7)

    const removed = successful(project, { kind: 'remove', paletteId: palette.id, stepId: activeSteps[1]!.id })
    expect(removed.palette.modes.light).toHaveLength(5)
    expect(removed.palette.modes.dark).toHaveLength(5)
    expect(removed.impact.released.some((impact) => impact.sourceStepId === activeSteps[1]!.id)).toBe(true)

    const decreased = successful(project, { kind: 'step-count', paletteId: palette.id, count: 4 })
    expect(decreased.impact.released.filter((impact) => impact.kind === 'anchor').length).toBeGreaterThan(0)
    expect(decreased.impact.remapped.some((impact) => impact.kind === 'curve-correction')).toBe(true)
  })

  it('uses semantic position with deterministic lower-position tie breaking for collisions', () => {
    const project = fixture(3)
    const palette = project.palettes[0]!
    const middle = palette.modes.light[1]!
    project.theme!.groups[0]!.tokens[0]!.light = { paletteId: palette.id, stepId: middle.id, stepLabel: middle.label }

    const plan = successful(project, { kind: 'step-count', paletteId: palette.id, count: 2 })
    const impact = plan.impact.remapped.find((item) => item.id === 'token:surface:surface/base:light')!
    const target = plan.palette.modes.light.find((step) => step.id === impact.targetStepId)!
    expect(curveSemanticPosition(target, 'light')).toBe(0)
  })

  it('covers relabel, distribution, preset, and base recalibration requests', () => {
    const project = fixture()
    const palette = project.palettes[0]!
    const labels = [10, 20, 30, 40, 50, 60]
    expect(successful(project, { kind: 'relabel', paletteId: palette.id, labels }).palette.modes.light.map((step) => step.label)).toEqual(labels)
    expect(successful(project, { kind: 'distribution', paletteId: palette.id, distribution: 'perceptual' }).palette.lightnessDistribution).toBe('perceptual')
    expect(successful(project, { kind: 'preset', paletteId: palette.id, preset: 'soft' }).palette.preset).toBe('soft')
    const baseCandidate = palette.modes.dark!.find((step) => !step.isBase)!
    expect(successful(project, { kind: 'recalibrate-base', paletteId: palette.id, stepId: baseCandidate.id }).palette.baseHex).toBe(baseCandidate.hex)
  })

  it('returns typed errors without changing the source project', () => {
    const project = fixture()
    const before = structuredClone(project)
    const invalid = [
      { kind: 'step-count' as const, paletteId: project.palettes[0]!.id, count: 1 },
      { kind: 'insert' as const, paletteId: project.palettes[0]!.id, leftStepId: 'missing', rightStepId: null },
      { kind: 'remove' as const, paletteId: project.palettes[0]!.id, stepId: 'missing' },
      { kind: 'relabel' as const, paletteId: project.palettes[0]!.id, labels: [1, 1] },
    ]
    for (const request of invalid) expect(planStructuralChange(project, request).ok).toBe(false)
    expect(project).toEqual(before)
  })
})
