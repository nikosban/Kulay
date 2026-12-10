// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import JSZip from 'jszip'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LibraryScreen } from './components/library/LibraryScreen'
import { ProjectScreen } from './components/project/ProjectScreen'
import { ThemeProvider } from './contexts/ThemeContext'
import { useAutoSave } from './hooks/useAutoSave'
import { generatePalette, relabelPalette } from './lib/generatePalette'
import { buildTailwindConfig, buildTokenModel } from './lib/export/designTokens'
import { exportProjectSvgZip } from './lib/export/svgRamp'
import * as download from './lib/export/download'
import { deserializeProject } from './lib/serialization'
import { sortPalettes } from './lib/paletteSort'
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
  useProjectStore.setState({ libraryProjects: [], pendingDeletion: null, isDirty: false })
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
    const deleted = project().palettes[0]!.id
    store().deletePalette(deleted)
    store().undoCurveEdit()
    store().undoDeletePalette(deleted)
    expect(project().palettes).toHaveLength(2)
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

describe('palette deletion', () => {
  it('counts as unsaved and is saved without waiting for the undo window', () => {
    renderHook(() => useAutoSave())
    const { id } = project()
    act(() => store().deletePalette(project().palettes[0]!.id))
    expect(store().isDirty).toBe(true)
    act(() => { vi.advanceTimersByTime(1500) })
    act(() => { store().closeProject(); store().openProject(id) })
    expect(project().palettes).toHaveLength(1)
  })

  it('restores and saves the palette in its original position after an autosave', () => {
    renderHook(() => useAutoSave())
    const { id } = project()
    const order = project().palettes.map((palette) => palette.id)
    act(() => store().deletePalette(order[0]!))
    act(() => { vi.advanceTimersByTime(1500) })
    act(() => store().undoDeletePalette(order[0]!))
    act(() => { vi.advanceTimersByTime(1500) })
    act(() => { store().closeProject(); store().openProject(id) })
    expect(project().palettes.map((palette) => palette.id)).toEqual(order)
  })
})

describe('step-count plans', () => {
  it('survive an autosave but not an edit', () => {
    const plan = planProjectStepCount(project(), 11)
    if ('code' in plan) throw new Error(plan.message)
    vi.advanceTimersByTime(1500)
    store().saveNow()
    store().markSaved(Date.now())
    expect(store().applyStructuralPlan(plan)).toBe(true)

    const stale = planProjectStepCount(project(), 12)
    if ('code' in stale) throw new Error(stale.message)
    vi.advanceTimersByTime(10)
    store().renamePalette(project().palettes[0]!.id, 'Edited')
    expect(store().applyStructuralPlan(stale)).toBe(false)
  })

  it('keep manual role assignments', () => {
    store().suggestTokenTheme()
    const paletteId = project().palettes[0]!.id
    store().assignRolePalette('success', paletteId)
    applyStepCount(11)
    expect(project().theme?.roleOverrides?.success).toBe(paletteId)
  })
})

describe('palette order', () => {
  it('keeps a manual order but still sorts an untouched one', () => {
    const sorted = sortPalettes(project().palettes).map((palette) => palette.id)
    const green = generatePalette('#16a34a', 10, backgrounds, [])
    store().reorderPalettes([...sorted].reverse())
    store().addPalette(green)
    expect(project().palettes.map((palette) => palette.id)).toEqual([...sorted].reverse().concat(green.id))

    store().reorderPalettes(sortPalettes(project().palettes).map((palette) => palette.id))
    store().addPalette(generatePalette('#f59e0b', 10, backgrounds, []))
    expect(project().palettes).toEqual(sortPalettes(project().palettes))
  })
})

describe('discarding changes', () => {
  it('shows the saved project in the library', () => {
    const name = project().palettes[0]!.name
    store().renamePalette(project().palettes[0]!.id, 'Discarded')
    store().closeProject()
    expect(store().libraryProjects[0]!.palettes[0]!.name).toBe(name)
  })
})

describe('inserting steps', () => {
  it('works at every position with tightly spaced custom labels', () => {
    const labels = Array.from({ length: 10 }, (_, index) => 50 + index)
    store().setLabelScale({ end: 59, labels })
    const initial = project()
    for (let index = 0; index <= 10; index++) {
      useProjectStore.setState({ activeProject: initial })
      const palette = initial.palettes[0]!
      const steps = palette.modes.light
      store().insertStep(palette.id, steps[index - 1]?.id ?? null, steps[index]?.id ?? null)
      const result = project().palettes[0]!.modes.light
      expect(result).toHaveLength(11)
      expect(new Set(result.map((step) => step.label)).size).toBe(11)
      expect(new Set(result.map((step) => step.id)).size).toBe(11)
    }
  })
})

describe('50-1000 labels', () => {
  it('includes 500 at the default step count and stays increasing at every count', () => {
    for (let count = 2; count <= 20; count++) {
      const labels = relabelPalette(generatePalette('#2563eb', count, backgrounds, []), '50-1000').modes.light.map((step) => step.label)
      expect(labels[0]).toBe(50)
      expect(labels[count - 1]).toBe(1000)
      expect(labels.every((label, index) => index === 0 || label > labels[index - 1]!)).toBe(true)
      if (count === 10) expect(labels).toEqual([50, 200, 300, 400, 500, 600, 700, 800, 900, 1000])
    }
  })

  it('updates labels stored by an earlier version', () => {
    const stored = structuredClone(project())
    stored.palettes[0]!.modes.light[4]!.label = 450
    expect(deserializeProject(JSON.stringify(stored), stored.id).palettes[0]!.modes.light[4]!.label).toBe(500)
  })
})

describe('exports with duplicate names', () => {
  it('keeps every palette', async () => {
    const palettes = ['Blue', 'blue', 'Blue'].map((name) => ({ ...project().palettes[0]!, name }))
    const config = buildTailwindConfig(buildTokenModel({ palettes }))
    for (const key of ['"blue":', '"blue-2":', '"blue-3":']) expect(config).toContain(key)

    vi.useRealTimers()
    const save = vi.spyOn(download, 'triggerDownload').mockImplementation(() => {})
    const files = vi.spyOn(JSZip.prototype, 'file')
    await exportProjectSvgZip('Project', palettes)
    expect(save).toHaveBeenCalledOnce()
    expect(files.mock.calls.map(([name]) => name)).toEqual(['blue.svg', 'blue-2.svg', 'blue-3.svg'])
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

describe('undo after quick deletions', () => {
  it('only lets the latest deletion toast restore a palette', () => {
    const [first, second] = project().palettes.map((palette) => palette.id)
    store().deletePalette(first!)
    store().deletePalette(second!)

    store().undoDeletePalette(first!)
    expect(project().palettes).toHaveLength(0)

    store().undoDeletePalette(second!)
    expect(project().palettes.map((palette) => palette.id)).toEqual([second])

    vi.advanceTimersByTime(1000)
    store().undoCurveEdit()
    store().undoCurveEdit()
    expect(project().palettes.map((palette) => palette.id)).toEqual([first, second])
  })
})

describe('label scale history', () => {
  it('undoes and redoes a label scale change, then earlier edits', () => {
    const name = project().palettes[0]!.name
    const labels = () => project().palettes[0]!.modes.light.map((step) => step.label)
    const original = labels()
    store().renamePalette(project().palettes[0]!.id, 'Renamed')
    vi.advanceTimersByTime(1000)
    store().setLabelScale('50-100')
    const changed = labels()
    expect(changed).not.toEqual(original)

    store().undoCurveEdit()
    expect(labels()).toEqual(original)
    expect(project().labelScale).toBe('50-1000')
    store().redoCurveEdit()
    expect(labels()).toEqual(changed)

    store().undoCurveEdit()
    store().undoCurveEdit()
    expect(labels()).toEqual(original)
    expect(project().palettes[0]!.name).toBe(name)
  })
})

describe('undo controls', () => {
  it('are always on screen and work from the keyboard without a curve selected', () => {
    render(<ThemeProvider><ProjectScreen /></ThemeProvider>)
    const undo = screen.getByRole('button', { name: 'Undo' }) as HTMLButtonElement
    expect(undo.disabled).toBe(true)

    act(() => store().renamePalette(project().palettes[0]!.id, 'Renamed'))
    expect(undo.disabled).toBe(false)
    fireEvent.keyDown(document, { key: 'z', metaKey: true })
    expect(project().palettes[0]!.name).not.toBe('Renamed')
    fireEvent.keyDown(document, { key: 'z', metaKey: true, shiftKey: true })
    expect(project().palettes[0]!.name).toBe('Renamed')
  })
})
