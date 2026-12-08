import { describe, expect, it } from 'vitest'
import { generatePaletteForMode } from './generatePalette'
import { deserializeProject, serializeProject } from './serialization'
import { buildRoleOverrides, deriveMissingRoles, preserveManualTokenOverrides, suggestTheme } from './tokenSuggest'
import type { Palette, Project } from '../types/project'

const backgrounds = { light: '#ffffff', dark: '#000000' }

function palette(hex: string, name: string): Palette {
  return { ...generatePaletteForMode(hex, 10, backgrounds, [], 'dark'), name }
}

function token(theme: ReturnType<typeof suggestTheme>['theme'], id: string) {
  return theme.groups.flatMap((group) => group.tokens).find((candidate) => candidate.id === id)!
}

describe('semantic token derivation', () => {
  const neutral = palette('#737373', 'Neutral')
  const brand = palette('#7c3aed', 'Brand')
  const danger = palette('#e11d48', 'Danger')
  const success = palette('#16a34a', 'Success')
  const warning = palette('#d97706', 'Warning')
  const informative = palette('#2563eb', 'Informative')
  const palettes = [neutral, brand, danger, success, warning, informative]

  it('generates stable palette aliases for light and dark without creating palettes', () => {
    const before = structuredClone(palettes)
    const { theme } = suggestTheme(palettes)
    const reference = token(theme, 'surface/brand/strong')

    expect(reference.light).toMatchObject({ paletteId: brand.id, source: 'generated' })
    expect(reference.dark).toMatchObject({ paletteId: brand.id, source: 'generated' })
    expect(reference.light?.stepId).toBeTruthy()
    expect(reference.dark?.stepId).toBeTruthy()
    expect(palettes).toEqual(before)
  })

  it('preserves manual per-mode assignments when generated tokens are recomputed', () => {
    const initial = suggestTheme(palettes).theme
    const manualStep = neutral.modes.light[2]!
    const current = structuredClone(initial)
    token(current, 'surface/brand/strong').light = {
      paletteId: neutral.id,
      stepId: manualStep.id,
      stepLabel: manualStep.label,
      source: 'manual',
    }

    const recomputed = preserveManualTokenOverrides(suggestTheme(palettes).theme, current)
    expect(token(recomputed, 'surface/brand/strong').light).toEqual(token(current, 'surface/brand/strong').light)
    expect(token(recomputed, 'surface/brand/strong').dark?.source).toBe('generated')
  })

  it('derives missing roles after palette deletion and respects explicit role reassignment', () => {
    const theme = suggestTheme(palettes).theme
    expect(deriveMissingRoles(palettes, theme)).not.toContain('danger')

    const withoutDanger = palettes.filter((candidate) => candidate.id !== danger.id)
    expect(deriveMissingRoles(withoutDanger, theme)).toContain('danger')

    const reassigned = { ...theme, roleOverrides: { ...theme.roleOverrides, danger: brand.id } }
    expect(buildRoleOverrides(reassigned, withoutDanger).danger).toBe(brand.id)
    expect(deriveMissingRoles(withoutDanger, reassigned)).not.toContain('danger')
  })

  it('preserves override provenance and derives the same roles after reopen', () => {
    const theme = suggestTheme(palettes).theme
    const manualStep = brand.modes.dark![3]!
    token(theme, 'border/danger').dark = {
      paletteId: brand.id,
      stepId: manualStep.id,
      stepLabel: manualStep.label,
      source: 'manual',
    }
    theme.roleOverrides = { danger: brand.id }
    const project: Project = {
      id: 'semantic-project', name: 'Semantic project', previewMode: 'dark', stepCount: 10,
      backgrounds, lightnessRange: { lightest: 0.98, darkest: 0.12 }, palettes, theme,
      createdAt: 1, updatedAt: 1,
    }

    const reopened = deserializeProject(serializeProject(project), project.id)
    expect(token(reopened.theme!, 'border/danger').dark?.source).toBe('manual')
    expect(reopened.theme?.roleOverrides?.danger).toBe(brand.id)
    expect(deriveMissingRoles(reopened.palettes, reopened.theme)).toEqual(deriveMissingRoles(palettes, theme))
  })

  it('reports all optional roles as missing for an empty project', () => {
    expect(deriveMissingRoles([])).toEqual(['discovery', 'danger', 'success', 'warning', 'informative'])
  })
})
