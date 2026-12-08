// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { Project } from '../../types/project'
import { generatePaletteForMode } from '../../lib/generatePalette'
import { buildSemanticPaletteProposal } from '../../lib/semanticPaletteProposal'
import { SemanticPaletteProposalModal } from './SemanticPaletteProposalModal'

afterEach(cleanup)

const backgrounds = { light: '#ffffff', dark: '#000000' }

function proposal(limit = false) {
  const count = limit ? 10 : 2
  const palettes = Array.from({ length: count }, (_, index) => ({
    ...generatePaletteForMode(index === 0 ? '#737373' : '#7c3aed', 6, backgrounds, [], 'dark'),
    id: `palette-${index}`,
  }))
  const project: Project = {
    id: 'project', name: 'Proposal', previewMode: 'dark', stepCount: 6,
    backgrounds, lightnessRange: { lightest: 0.98, darkest: 0.12 }, palettes,
    createdAt: 1, updatedAt: 1,
  }
  return buildSemanticPaletteProposal(project, 'danger')
}

describe('semantic palette proposal dialog', () => {
  it('shows both ramps, token impact, contrast, warnings, and confirms explicitly', () => {
    const add = vi.fn()
    const cancel = vi.fn()
    render(<SemanticPaletteProposalModal proposal={proposal()} onAdd={add} onSettingsChange={vi.fn()} onReset={vi.fn()} onCancel={cancel} />)

    expect(screen.getByRole('dialog', { name: /Danger palette suggestion/ })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Danger light color ramp' })).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Danger dark color ramp' })).toBeTruthy()
    expect(screen.getByText(/Affected tokens/)).toBeTruthy()
    expect(screen.getAllByText(/steps ≥ 4.5:1/)).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Customize' }))
    expect(screen.getByLabelText('Seed color')).toBeTruthy()
    expect(screen.getByLabelText('Hue')).toBeTruthy()
    expect(screen.getByLabelText('Chroma')).toBeTruthy()
    expect(screen.getByLabelText('Curve')).toBeTruthy()
    expect(screen.getByLabelText('Tonal distribution')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Add and sync' }))
    expect(add).toHaveBeenCalledTimes(1)
    expect(cancel).not.toHaveBeenCalled()
  })

  it('traps focus and cancels with Escape', () => {
    const cancel = vi.fn()
    render(<SemanticPaletteProposalModal proposal={proposal()} onAdd={vi.fn()} onSettingsChange={vi.fn()} onReset={vi.fn()} onCancel={cancel} />)
    expect(screen.getByRole('button', { name: 'Cancel' })).toBe(document.activeElement)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(cancel).toHaveBeenCalledTimes(1)
  })

  it('announces a blocking limit warning and disables Add and sync', () => {
    render(<SemanticPaletteProposalModal proposal={proposal(true)} onAdd={vi.fn()} onSettingsChange={vi.fn()} onReset={vi.fn()} onCancel={vi.fn()} />)
    expect(screen.getByRole('alert').textContent).toContain('maximum of 10 palettes')
    expect(screen.getByRole('button', { name: 'Add and sync' }).hasAttribute('disabled')).toBe(true)
  })
})
