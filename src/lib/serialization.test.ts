import { describe, expect, it } from 'vitest'
import { generatePaletteForMode, relabelProject } from './generatePalette'
import { createProject } from './projectFactory'
import { deserializeProject, serializeProject } from './serialization'
import { resolveToken } from './tokenResolve'

const backgrounds = { light: '#ffffff', dark: '#000000' }

describe('project preview mode persistence', () => {
  it('migrates a legacy project from its current palette mode', () => {
    const darkPalette = generatePaletteForMode('#2563eb', 10, backgrounds, [], 'dark')
    const lightPalette = generatePaletteForMode('#dc2626', 10, backgrounds, [], 'light')
    const legacy = {
      id: 'legacy-preview',
      name: 'Legacy preview',
      stepCount: 10,
      backgrounds,
      lightnessRange: { lightest: 0.97, darkest: 0.12 },
      palettes: [darkPalette, lightPalette],
      createdAt: 1,
      updatedAt: 1,
    }

    const restored = deserializeProject(JSON.stringify(legacy), legacy.id)

    expect(restored.previewMode).toBe('dark')
    expect(restored.palettes.every((palette) => palette.activeMode === 'dark')).toBe(true)
  })

  it('round-trips an explicit project preview mode', () => {
    const palette = generatePaletteForMode('#2563eb', 10, backgrounds, [], 'dark')
    const project = deserializeProject(JSON.stringify({
      id: 'explicit-preview',
      name: 'Explicit preview',
      previewMode: 'light',
      stepCount: 10,
      backgrounds,
      lightnessRange: { lightest: 0.97, darkest: 0.12 },
      palettes: [palette],
      createdAt: 1,
      updatedAt: 1,
    }), 'explicit-preview')

    const restored = deserializeProject(serializeProject(project), project.id)

    expect(restored.previewMode).toBe('light')
    expect(restored.palettes[0]?.activeMode).toBe('light')
  })
})

describe('project label scale persistence', () => {
  it('migrates a removed scale and preserves label-only token assignments', () => {
    const palette = generatePaletteForMode('#2563eb', 10, backgrounds, [], 'dark')
    const lightStep = palette.modes.light[0]!
    const darkStep = palette.modes.dark![0]!
    const token = {
      id: 'surface', name: 'Surface', description: '',
      light: { paletteId: palette.id, stepLabel: lightStep.label },
      dark: { paletteId: palette.id, stepLabel: darkStep.label },
    }
    const legacy = {
      ...createProject(),
      labelScale: '0-10',
      palettes: [palette],
      theme: { groups: [{ id: 'surface', name: 'Surface', description: '', tokens: [token] }] },
    }
    const restored = deserializeProject(JSON.stringify(legacy), legacy.id)
    const restoredToken = restored.theme!.groups[0]!.tokens[0]!

    expect(restored.labelScale).toBe('50-100')
    expect(restored.palettes[0]!.modes.light[0]!.label).toBe(50)
    expect(restoredToken.light).toMatchObject({ stepId: lightStep.id, stepLabel: 50 })
    expect(resolveToken(restoredToken, restored.palettes, 'dark')).toBe(darkStep.hex)
  })

  it('round-trips manual labels and remembers them when a preset is selected', () => {
    const palette = generatePaletteForMode('#2563eb', 10, backgrounds, [], 'dark')
    const starter = createProject([palette])
    const labels = starter.palettes[0]!.modes.light.map((_, index) => 50 + index * 30)
    labels[1] = 62.5
    const custom = { end: labels[labels.length - 1]!, labels }
    const project = relabelProject(starter, custom)
    const restored = deserializeProject(serializeProject(project), project.id)

    expect(restored.labelScale).toEqual(custom)
    expect(restored.palettes[0]!.modes.light.map((step) => step.label)).toEqual(labels)
    expect(restored.palettes[0]!.modes.dark?.map((step) => step.label)).toEqual(labels)

    const preset = relabelProject(restored, '50-100')
    const reopened = deserializeProject(serializeProject(preset), preset.id)
    expect(reopened.customLabelScale).toEqual(custom)
    expect(relabelProject(reopened, reopened.customLabelScale!).palettes[0]!.modes.light.map((step) => step.label)).toEqual(labels)
  })
})
