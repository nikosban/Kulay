import { describe, expect, it } from 'vitest'
import { generatePaletteForMode } from './generatePalette'
import { captureCurve } from './savedCurves'
import { curveOverrideCount, linkedPalettesForCurve, paletteOverrideCount } from './projectSelectors'

const backgrounds = { light: '#ffffff', dark: '#000000' }

describe('shared curve selectors', () => {
  it('derives linked palettes and local override counts from project state', () => {
    const source = generatePaletteForMode('#2563eb', 10, backgrounds, [], 'dark')
    const target = generatePaletteForMode('#dc2626', 10, backgrounds, [], 'dark')
    const curve = captureCurve(source, 'chroma', 'Shared chroma')
    const correction = { id: 'correction', position: 0.4, value: 0.1 }
    const palettes = [source, target].map((palette, index) => ({
      ...palette,
      curveBindings: { chroma: curve.id },
      curveCorrections: index === 0
        ? { chroma: { light: [correction], dark: [{ ...correction, id: 'dark-correction' }] } }
        : undefined,
    }))

    expect(linkedPalettesForCurve(palettes, curve).map((palette) => palette.id)).toEqual([source.id, target.id])
    expect(curveOverrideCount(palettes, curve)).toBe(2)
    expect(paletteOverrideCount(palettes[0]!)).toBe(2)
  })
})
