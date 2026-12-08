import { describe, expect, it } from 'vitest'
import { generatePaletteForMode } from './generatePalette'
import { deserializeProject, serializeProject } from './serialization'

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
