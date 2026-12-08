import type { CurveType, Palette, SavedCurve } from '../types/project'

function correctionCount(palette: Palette, type: CurveType): number {
  const corrections = palette.curveCorrections?.[type]
  return [...(corrections?.light ?? []), ...(corrections?.dark ?? [])]
    .filter((point) => Math.abs(point.value) > 0.0001).length
}

export function linkedPalettesForCurve(palettes: Palette[], curve: Pick<SavedCurve, 'id' | 'type'>): Palette[] {
  return palettes.filter((palette) => palette.curveBindings?.[curve.type] === curve.id)
}

export function curveOverrideCount(palettes: Palette[], curve: Pick<SavedCurve, 'id' | 'type'>): number {
  return linkedPalettesForCurve(palettes, curve).reduce((total, palette) => {
    return total + correctionCount(palette, curve.type)
  }, 0)
}

export function paletteOverrideCount(palette: Palette, types: CurveType[] = ['lightness', 'chroma', 'hue']): number {
  return types.reduce((total, type) => total + correctionCount(palette, type), 0)
}
