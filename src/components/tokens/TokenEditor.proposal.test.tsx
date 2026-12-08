// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { Project } from '../../types/project'
import { generatePaletteForMode } from '../../lib/generatePalette'
import { serializeProject } from '../../lib/serialization'
import { deriveMissingRoles, suggestTheme } from '../../lib/tokenSuggest'
import { TokenEditor } from './TokenEditor'

afterEach(cleanup)

describe('TokenEditor semantic proposals', () => {
  it('explains a missing role and opens/cancels a proposal without changing the project', () => {
    const backgrounds = { light: '#ffffff', dark: '#000000' }
    const palettes = [
      generatePaletteForMode('#737373', 6, backgrounds, [], 'dark'),
      generatePaletteForMode('#7c3aed', 6, backgrounds, [], 'dark'),
    ]
    const theme = suggestTheme(palettes).theme
    const project: Project = {
      id: 'project', name: 'Proposal', previewMode: 'dark', stepCount: 6,
      backgrounds, lightnessRange: { lightest: 0.98, darkest: 0.12 }, palettes, theme,
      createdAt: 1, updatedAt: 1,
    }
    const before = serializeProject(project)
    const add = vi.fn()
    render(<TokenEditor
      project={project}
      theme={theme}
      palettes={palettes}
      missingRoles={deriveMissingRoles(palettes, theme)}
      onSuggest={vi.fn()}
      onAssign={vi.fn()}
      onAssignRole={vi.fn()}
      onApplyProposal={() => { add(); return true }}
    />)

    expect(screen.getAllByText(/affected tokens/).length).toBeGreaterThan(0)
    fireEvent.click(screen.getAllByRole('button', { name: 'Generate suggestion' })[0]!)
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(serializeProject(project)).toBe(before)
    fireEvent.click(screen.getByRole('button', { name: 'Customize' }))
    const lightRamp = screen.getByRole('img', { name: /light color ramp/ })
    const beforeRamp = lightRamp.innerHTML
    fireEvent.change(screen.getByLabelText('Hue'), { target: { value: '210' } })
    fireEvent.change(screen.getByLabelText('Chroma'), { target: { value: '0.3' } })
    fireEvent.change(screen.getByLabelText('Curve'), { target: { value: '1.2' } })
    fireEvent.change(screen.getByLabelText('Tonal distribution'), { target: { value: 'perceptual' } })
    expect(screen.getByRole('img', { name: /light color ramp/ }).innerHTML).not.toBe(beforeRamp)
    expect(serializeProject(project)).toBe(before)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(serializeProject(project)).toBe(before)
    expect(add).not.toHaveBeenCalled()
  })
})
