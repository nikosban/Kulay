import type { Project, Palette } from '../types/project'
import { DEFAULT_LABEL_SCALE, DEFAULT_LIGHTNESS_RANGE } from '../types/project'
import { relabelPalette } from './generatePalette'

export function createProject(initialPalettes?: Palette[]): Project {
  const now = Date.now()
  return {
    id: crypto.randomUUID(),
    curveDataVersion: 2,
    name: 'Untitled',
    previewMode: 'light',
    stepCount: 10,
    backgrounds: {
      light: '#ffffff',
      dark: '#000000',
    },
    lightnessRange: DEFAULT_LIGHTNESS_RANGE,
    labelScale: DEFAULT_LABEL_SCALE,
    palettes: (initialPalettes ?? []).map((palette) => relabelPalette({ ...palette, activeMode: 'light' }, DEFAULT_LABEL_SCALE)),
    savedCurves: [],
    curveSets: [],
    createdAt: now,
    updatedAt: now,
  }
}
