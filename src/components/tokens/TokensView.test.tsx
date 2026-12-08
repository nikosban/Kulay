// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { TokenComponentsInspector, TokensView } from './TokensView'
import { generatePaletteForMode } from '../../lib/generatePalette'
import { createProject } from '../../lib/projectFactory'
import type { Theme } from '../../types/tokens'
import { useProjectStore } from '../../store/useProjectStore'

afterEach(cleanup)

describe('token components inspector', () => {
  it('uses the shared inspector navigation to select a component or return to overview', () => {
    const onSelect = vi.fn()
    const { rerender } = render(<TokenComponentsInspector selected={null} onSelect={onSelect} />)

    fireEvent.click(screen.getByRole('button', { name: 'Button' }))
    expect(onSelect).toHaveBeenCalledWith('button')

    rerender(<TokenComponentsInspector selected="button" onSelect={onSelect} />)
    expect(screen.getByRole('button', { name: 'Button' }).className).toContain('font-medium')
    fireEvent.click(screen.getByRole('button', { name: 'Overview' }))
    expect(onSelect).toHaveBeenLastCalledWith(null)
  })
})

describe('system preview mode', () => {
  it.each([
    { selected: null, buttonName: 'Primary' },
    { selected: 'button' as const, buttonName: 'Button' },
  ])('updates token and component previews together for $selected', ({ selected, buttonName }) => {
    const backgrounds = { light: '#ffffff', dark: '#000000' }
    const palette = generatePaletteForMode('#2563eb', 10, backgrounds, [], 'dark')
    const lightStep = palette.modes.light[0]!
    const darkStep = palette.modes.dark![palette.modes.dark!.length - 1]!
    const theme: Theme = {
      groups: [{
        id: 'interactive',
        name: 'Interactive',
        description: 'Test tokens',
        tokens: [{
          id: 'interactive/brand/rest',
          name: 'interactive/brand/rest',
          description: 'Brand rest',
          light: { paletteId: palette.id, stepId: lightStep.id, stepLabel: lightStep.label },
          dark: { paletteId: palette.id, stepId: darkStep.id, stepLabel: darkStep.label },
        }],
      }],
    }
    const project = { ...createProject([palette]), theme }
    useProjectStore.setState({ activeProject: project, libraryProjects: [project], isDirty: false })

    render(<TokensView selected={selected} />)
    const button = screen.getAllByRole('button', { name: buttonName })[0]!
    const lightBackground = button.style.backgroundColor

    act(() => useProjectStore.getState().switchProjectPaletteMode('dark'))

    expect(useProjectStore.getState().activeProject?.previewMode).toBe('dark')
    expect(button.style.backgroundColor).not.toBe(lightBackground)
  })
})
