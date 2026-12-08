// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LibraryScreen } from './components/library/LibraryScreen'
import { ThemeProvider } from './contexts/ThemeContext'
import { useAutoSave } from './hooks/useAutoSave'
import { generatePalette } from './lib/generatePalette'
import { planProjectStepCount } from './lib/structuralChangePlanner'
import { useProjectStore } from './store/useProjectStore'

const backgrounds = { light: '#ffffff', dark: '#000000' }
const store = () => useProjectStore.getState()
const project = () => store().activeProject!

function applyStepCount(count: number) {
  const plan = planProjectStepCount(project(), count)
  if ('code' in plan) throw new Error(plan.message)
  expect(store().applyStructuralPlan(plan)).toBe(true)
  return plan
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  useProjectStore.setState({ libraryProjects: [], pendingDeletion: null, saveBlocked: false, isDirty: false })
  store().createNewProject([
    generatePalette('#2563eb', 10, backgrounds, []),
    generatePalette('#dc2626', 10, backgrounds, []),
  ])
})

afterEach(() => {
  cleanup()
  store().closeProject()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('unreadable projects', () => {
  it('keeps the stored data when a project cannot be loaded or opened', () => {
    localStorage.setItem('kulay_project_bad', '{bad')
    store().loadLibrary()
    store().openProject('bad')
    expect(store().corruptedCount).toBe(1)
    expect(localStorage.getItem('kulay_project_bad')).toBe('{bad')
  })
})

describe('undo history', () => {
  it('undoes the latest edit first instead of erasing it with an older snapshot', () => {
    applyStepCount(11)
    store().renamePalette(project().palettes[0]!.id, 'Renamed')
    store().undoCurveEdit()
    expect(project().stepCount).toBe(11)
    expect(project().palettes[0]!.name).not.toBe('Renamed')
    store().redoCurveEdit()
    expect(project().palettes[0]!.name).toBe('Renamed')
  })

  it('groups a rapid burst but keeps separate edits separate', () => {
    const id = project().palettes[0]!.id
    store().renamePalette(id, 'A')
    vi.advanceTimersByTime(100)
    store().renamePalette(id, 'B')
    vi.advanceTimersByTime(1000)
    store().renamePalette(id, 'C')
    store().undoCurveEdit()
    expect(project().palettes[0]!.name).toBe('B')
    store().undoCurveEdit()
    expect(['A', 'B']).not.toContain(project().palettes[0]!.name)
  })

  it('does not record saves', () => {
    store().markSaved(Date.now() + 1)
    expect(store().curveHistoryPast).toHaveLength(0)
  })

  it('does not duplicate a palette when history undo precedes delete undo', () => {
    applyStepCount(11)
    store().deletePalette(project().palettes[0]!.id)
    store().undoCurveEdit()
    store().undoDeletePalette()
    expect(project().palettes).toHaveLength(2)
    expect(store().saveBlocked).toBe(false)
  })
})

describe('locked colors', () => {
  it('reports preserved only for locks whose exact color survives any step count', () => {
    for (let index = 0; index < 10; index++) {
      for (let count = 2; count <= 20; count++) {
        const source = structuredClone(project())
        const step = source.palettes[0]!.modes.light[index]!
        if (step.isBase) continue
        Object.assign(step, { locked: true, hex: '#a0c4f0' })
        const plan = planProjectStepCount(source, count)
        if ('code' in plan) throw new Error(plan.message)
        const preserved = plan.impact.preserved.some((item) => item.kind === 'anchor')
        const result = plan.palettes[0]!.modes.light
        expect(result.some((item) => item.locked && item.hex === '#a0c4f0')).toBe(preserved)
        expect(result.filter((item) => item.isBase).map((item) => item.hex)).toEqual([source.palettes[0]!.baseHex])
        if (count >= 12) expect(preserved).toBe(true)
      }
    }
  })
})

describe('autosave', () => {
  it('retries after a failed write', () => {
    renderHook(() => useAutoSave())
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => { throw new Error('quota') })
    act(() => store().renamePalette(project().palettes[0]!.id, 'Saved later'))
    act(() => { vi.advanceTimersByTime(1500) })
    expect(store().isDirty).toBe(true)
    act(() => { vi.advanceTimersByTime(5000) })
    expect(write).toHaveBeenCalledTimes(2)
    expect(store().isDirty).toBe(false)
    expect(localStorage.getItem(`kulay_project_${project().id}`)).toContain('Saved later')
  })
})

describe('project deletion', () => {
  it('requires confirmation', () => {
    const key = `kulay_project_${project().id}`
    store().closeProject()
    render(<ThemeProvider><LibraryScreen /></ThemeProvider>)
    fireEvent.click(screen.getByTitle('Remove'))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(localStorage.getItem(key)).not.toBeNull()
    fireEvent.click(screen.getByTitle('Remove'))
    fireEvent.click(screen.getByRole('button', { name: 'Delete project' }))
    expect(localStorage.getItem(key)).toBeNull()
  })
})
