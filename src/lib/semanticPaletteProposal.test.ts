import { describe, expect, it } from 'vitest'
import type { Project } from '../types/project'
import { generatePaletteForMode } from './generatePalette'
import { serializeProject } from './serialization'
import { affectedTokensForRole, buildSemanticPaletteProposal, PROJECT_PALETTE_LIMIT } from './semanticPaletteProposal'

const backgrounds = { light: '#ffffff', dark: '#000000' }

function project(paletteCount = 2): Project {
  const colors = ['#737373', '#7c3aed', '#2563eb', '#e11d48', '#16a34a', '#d97706', '#0891b2', '#db2777', '#65a30d', '#9333ea']
  return {
    id: 'proposal-project', name: 'Proposal', previewMode: 'dark', stepCount: 10,
    backgrounds, lightnessRange: { lightest: 0.98, darkest: 0.12 },
    palettes: colors.slice(0, paletteCount).map((hex, index) => ({
      ...generatePaletteForMode(hex, 10, backgrounds, [], 'dark'),
      id: `palette-${index}`,
    })),
    createdAt: 1, updatedAt: 1,
  }
}

describe('semantic palette proposals', () => {
  it('is deterministic and does not mutate serialized project state', () => {
    const source = project()
    const before = serializeProject(source)
    const first = buildSemanticPaletteProposal(source, 'danger')
    const second = buildSemanticPaletteProposal(source, 'danger')

    expect(first).toEqual(second)
    expect(serializeProject(source)).toBe(before)
    expect(first.palette.modes.light).toHaveLength(source.stepCount)
    expect(first.palette.modes.dark).toHaveLength(source.stepCount)
    expect(first.canAdd).toBe(true)
  })

  it('reports affected tokens from the same theme source used by the proposal', () => {
    const source = project()
    const proposal = buildSemanticPaletteProposal(source, 'danger')
    expect(proposal.affectedTokenIds).toEqual(affectedTokensForRole(source.theme, 'danger'))
    expect(proposal.affectedTokenIds.length).toBeGreaterThan(0)
    expect(proposal.representativeUses.length).toBeGreaterThan(0)
  })

  it('recomputes both ramps, contrast, warnings, and stable identities from customization', () => {
    const source = project()
    const initial = buildSemanticPaletteProposal(source, 'danger')
    const customized = buildSemanticPaletteProposal(source, 'danger', {
      ...initial.settings,
      hue: 210,
      chroma: 0.34,
      envelopeExponent: 1.25,
      lightnessDistribution: 'perceptual',
    })

    expect(customized.seedHex).not.toBe(initial.seedHex)
    expect(customized.palette.id).not.toBe(initial.palette.id)
    expect(customized.palette.modes.light.map((step) => step.hex)).not.toEqual(initial.palette.modes.light.map((step) => step.hex))
    expect(customized.palette.modes.dark?.map((step) => step.hex)).not.toEqual(initial.palette.modes.dark?.map((step) => step.hex))
    expect(customized.contrast).not.toEqual(initial.contrast)
    expect(customized.warnings).toContainEqual(expect.objectContaining({ code: 'gamut-mapping' }))
    expect(customized.settings).toMatchObject({ hue: 210, chroma: 0.34, envelopeExponent: 1.25, lightnessDistribution: 'perceptual' })
    expect(buildSemanticPaletteProposal(source, 'danger', customized.settings)).toEqual(customized)
  })

  it('keeps gamut-mapped output visible with a warning', () => {
    const proposal = buildSemanticPaletteProposal(project(), 'success')
    expect(proposal.warnings).toContainEqual(expect.objectContaining({ code: 'gamut-mapping', severity: 'warning' }))
    expect(proposal.palette.modes.light.length).toBeGreaterThan(0)
    expect(proposal.canAdd).toBe(true)
  })

  it('blocks confirmation at the project palette limit without hiding the proposal', () => {
    const proposal = buildSemanticPaletteProposal(project(PROJECT_PALETTE_LIMIT), 'danger')
    expect(proposal.warnings).toContainEqual(expect.objectContaining({ code: 'palette-limit', severity: 'blocking' }))
    expect(proposal.canAdd).toBe(false)
    expect(proposal.palette.modes.dark?.length).toBe(10)
  })
})
