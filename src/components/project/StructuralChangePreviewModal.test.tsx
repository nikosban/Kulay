// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import type { Project } from '../../types/project'
import { generatePaletteForMode } from '../../lib/generatePalette'
import { planProjectStepCount, type StructuralProjectPlan } from '../../lib/structuralChangePlanner'
import { StructuralChangePreviewModal } from './StructuralChangePreviewModal'

afterEach(cleanup)

function makePlan(strategy: 'semantic-position' | 'stable-id' = 'semantic-position'): StructuralProjectPlan {
  const backgrounds = { light: '#ffffff', dark: '#000000' }
  const palette = generatePaletteForMode('#2563eb', 4, backgrounds, [], 'dark')
  const project: Project = {
    id: 'project', name: 'Preview', previewMode: 'dark', stepCount: 4, backgrounds,
    lightnessRange: { lightest: 0.96, darkest: 0.12 }, palettes: [palette],
    theme: { groups: [{ id: 'group', name: 'Group', description: '', tokens: [{
      id: 'broken', name: 'Broken token', description: '',
      light: { paletteId: palette.id, stepId: 'missing', stepLabel: 9999 }, dark: null,
    }] }] }, createdAt: 1, updatedAt: 1,
  }
  const result = planProjectStepCount(project, 5, strategy)
  if ('code' in result) throw new Error(result.message)
  return result
}

function Harness({ onApply }: { onApply: () => void }) {
  const [plan, setPlan] = useState<StructuralProjectPlan | null>(null)
  return <>
    <button type="button" onClick={() => setPlan(makePlan())}>Change steps</button>
    {plan && <StructuralChangePreviewModal plan={plan} previousCount={4} onCancel={() => setPlan(null)} onApply={() => { onApply(); setPlan(null) }} onStrategyChange={(strategy) => setPlan(makePlan(strategy))} />}
  </>
}

describe('structural change preview', () => {
  it('shows exact impact, exposes advanced strategy selection, and applies explicitly', () => {
    const apply = vi.fn()
    render(<Harness onApply={apply} />)
    fireEvent.click(screen.getByRole('button', { name: 'Change steps' }))

    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByText(/Number of colors:/).textContent).toContain('4 → 5')
    expect(screen.getByRole('alert').textContent).toContain('cannot be repaired automatically')
    fireEvent.click(screen.getByText('Advanced remapping strategy'))
    fireEvent.change(screen.getByLabelText('Reference remapping'), { target: { value: 'stable-id' } })
    expect(screen.getByText(/Prioritizes surviving stable IDs/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Apply update' }))

    expect(apply).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('cancels with Escape and restores focus without applying', () => {
    const apply = vi.fn()
    render(<Harness onApply={apply} />)
    const opener = screen.getByRole('button', { name: 'Change steps' })
    opener.focus()
    fireEvent.click(opener)
    expect(screen.getByRole('button', { name: 'Cancel' })).toBe(document.activeElement)

    fireEvent.keyDown(document, { key: 'Escape' })

    expect(screen.queryByRole('dialog')).toBeNull()
    expect(opener).toBe(document.activeElement)
    expect(apply).not.toHaveBeenCalled()
  })
})
