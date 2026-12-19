// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { CurveEditor } from './CurveEditor'
import { IsolatedCurveEditor } from './IsolatedCurveEditor'
import { CurveLibrary } from './CurveLibrary'
import { generatePaletteForMode } from '../../lib/generatePalette'
import { getActiveSteps, type Project } from '../../types/project'
import { captureCurve, curveSemanticPosition, realizeCurvePreview } from '../../lib/savedCurves'
import { useProjectStore } from '../../store/useProjectStore'
import { toast } from 'sonner'

const backgrounds = { light: '#ffffff', dark: '#000000' }

beforeAll(() => {
  Object.defineProperty(SVGElement.prototype, 'setPointerCapture', { configurable: true, value: vi.fn() })
  Object.defineProperty(SVGElement.prototype, 'releasePointerCapture', { configurable: true, value: vi.fn() })
  Object.defineProperty(SVGElement.prototype, 'hasPointerCapture', { configurable: true, value: () => true })
})

afterEach(cleanup)

function setChartBounds(top = 0) {
  const chart = screen.getByRole('img')
  vi.spyOn(chart, 'getBoundingClientRect').mockReturnValue({
    x: 0, y: top, top, left: 0, right: 1000, bottom: top + 600, width: 1000, height: 600,
    toJSON: () => ({}),
  })
  return chart
}

describe('curve editor interactions', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
  })

  it('commits the intent value from a pointer drag', () => {
    const palette = generatePaletteForMode('#2563eb', 10, backgrounds, [], 'light')
    const step = getActiveSteps(palette).find((candidate) => !candidate.isBase)!
    const update = vi.fn()
    render(<CurveEditor palette={palette} onUpdateCurveStep={update} onUpdateCurveStrategy={vi.fn()} onSelectStep={vi.fn()} />)
    setChartBounds(60)
    const control = screen.getByRole('button', { name: new RegExp(`step ${step.label}, L`) })
    const swatch = screen.getByRole('button', { name: `Select step ${step.label}` })
    const colorBeforeDrag = swatch.getAttribute('fill')

    fireEvent.pointerDown(control, { pointerId: 7, clientY: 100 })
    fireEvent.pointerMove(control, { pointerId: 7, clientX: 200, clientY: 500 })

    expect(swatch.getAttribute('fill')).not.toBe(colorBeforeDrag)
    expect(update).not.toHaveBeenCalled()

    fireEvent.pointerUp(control, { pointerId: 7, clientX: 200, clientY: 500 })

    expect(update).toHaveBeenCalledWith(palette.id, step.id, 'lightness', expect.closeTo(0.25))
  })

  it('routes a keyboard edit on the base through the same curve interaction', () => {
    const palette = generatePaletteForMode('#b45309', 10, backgrounds, [], 'light')
    const base = getActiveSteps(palette).find((step) => step.isBase)!
    const update = vi.fn()
    render(<CurveEditor palette={palette} onUpdateCurveStep={update} onUpdateCurveStrategy={vi.fn()} onSelectStep={vi.fn()} />)
    const control = screen.getByRole('button', { name: new RegExp(`Base, step ${base.label}, L`) })

    fireEvent.keyDown(control, { key: 'ArrowUp' })

    expect(update).toHaveBeenCalledWith(palette.id, base.id, 'lightness', base.curveValues.lightness + 0.01)
  })

  it('plots dark-mode columns in visual order while retaining semantic curve order', () => {
    const palette = generatePaletteForMode('#0f766e', 10, backgrounds, [], 'dark')
    render(<CurveEditor palette={palette} onUpdateCurveStep={vi.fn()} onUpdateCurveStrategy={vi.fn()} onSelectStep={vi.fn()} />)
    const lightnessLine = document.querySelector('polyline')!
    const points = lightnessLine.getAttribute('points')!.split(' ').map((point) => Number(point.split(',')[1]))

    expect(points[0]).toBeGreaterThan(points[points.length - 1]!)
    expect(getActiveSteps(palette)[0]!.position).toBe(0)
  })

  it('labels local overrides and exposes channel and palette reset actions', () => {
    const generated = generatePaletteForMode('#0f766e', 10, backgrounds, [], 'light')
    const step = getActiveSteps(generated).find((candidate) => !candidate.isBase)!
    const palette = {
      ...generated,
      curveBindings: { chroma: 'shared-chroma' },
      curveCorrections: {
        chroma: {
          light: [{ id: 'local', position: curveSemanticPosition(step, 'light'), value: 0.08 }],
          dark: [],
        },
      },
    }
    const clearChannel = vi.fn()
    const clearAll = vi.fn()
    render(
      <CurveEditor
        palette={palette}
        onUpdateCurveStep={vi.fn()}
        onUpdateCurveStrategy={vi.fn()}
        onSelectStep={vi.fn()}
        onClearOverrides={clearChannel}
        onClearAllOverrides={clearAll}
      />,
    )

    expect(screen.getByRole('button', { name: new RegExp(`Local override, step ${step.label},`) })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Clear Chroma overrides' }))
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }))
    expect(clearChannel).toHaveBeenCalledWith(palette.id, 'chroma')
    expect(clearAll).toHaveBeenCalledWith(palette.id)
  })

  it('edits the shared curve without detaching linked palettes', () => {
    const source = generatePaletteForMode('#b45309', 10, backgrounds, [], 'light')
    const target = generatePaletteForMode('#2563eb', 10, backgrounds, [], 'dark')
    const project: Project = {
      id: 'interaction-project', name: 'Interactions', previewMode: 'light', stepCount: 10, backgrounds,
      lightnessRange: { lightest: 0.97, darkest: 0.12 }, palettes: [source, target], createdAt: 1, updatedAt: 1,
    }
    useProjectStore.setState({ activeProject: project, libraryProjects: [project], curvePreview: null, curvePreviewKind: null })
    const curveId = useProjectStore.getState().saveCurve(source.id, 'chroma', 'Shared')!
    useProjectStore.getState().applySavedCurve([target.id], curveId)
    const state = useProjectStore.getState().activeProject!
    const curve = state.savedCurves!.find((candidate) => candidate.id === curveId)!
    const linkedSource = state.palettes.find((palette) => palette.id === source.id)!
    const curveBefore = curve.points[4]!.value
    const updateLinked = vi.fn((pointId: string, value: number) => useProjectStore.getState().updateSavedCurvePoint(curveId, pointId, value))
    render(
      <IsolatedCurveEditor
        curve={curve}
        preview={realizeCurvePreview(linkedSource, curve, backgrounds)}
        selectedPointId={null}
        onSelectPoint={vi.fn()}
        onPreviewPoint={updateLinked}
        onCommitPreview={() => {}}
        onCancelPreview={() => useProjectStore.getState().cancelCurvePreview()}
      />,
    )
    const control = screen.getByRole('button', { name: /^Curve point 5,/ })

    fireEvent.keyDown(control, { key: 'ArrowDown' })

    expect(updateLinked).toHaveBeenCalled()
    expect(useProjectStore.getState().activeProject!.savedCurves!.find((candidate) => candidate.id === curveId)!.points[4]!.value).not.toBe(curveBefore)
    expect(useProjectStore.getState().activeProject!.palettes.every((palette) => palette.curveBindings?.chroma === curveId)).toBe(true)
    expect(useProjectStore.getState().curvePreview).toBeNull()
  })

  it('explains a shared curve once and shows its reach', () => {
    const palette = generatePaletteForMode('#b45309', 10, backgrounds, [], 'light')
    const curve = captureCurve(palette, 'chroma', 'Shared')
    const props = {
      curve,
      preview: realizeCurvePreview(palette, curve, backgrounds),
      selectedPointId: null,
      onSelectPoint: vi.fn(),
      onPreviewPoint: vi.fn(),
      onCommitPreview: vi.fn(),
      onCancelPreview: vi.fn(),
      linkedPaletteCount: 3,
      overrideCount: 2,
    }
    const { unmount } = render(<IsolatedCurveEditor {...props} />)

    expect(screen.getByRole('dialog', { name: 'About shared curves' })).toBeTruthy()
    expect(screen.getByText('Changes affect 3 palettes.')).toBeTruthy()
    expect(screen.getByText('Linked 3')).toBeTruthy()
    expect(screen.getByText('2 overrides')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Got it' }))
    expect(localStorage.getItem('kulay-shared-curve-education-dismissed')).toBe('1')

    unmount()
    render(<IsolatedCurveEditor {...props} />)
    expect(screen.queryByRole('dialog', { name: 'About shared curves' })).toBeNull()
  })

  it('shows shared reach and confirms replacing an existing binding', () => {
    const palette = generatePaletteForMode('#b45309', 10, backgrounds, [], 'light')
    const oldCurve = captureCurve(palette, 'chroma', 'Old relationship')
    const newCurve = captureCurve(palette, 'chroma', 'New relationship')
    const linkedPalette = { ...palette, curveBindings: { chroma: oldCurve.id } }
    const project: Project = {
      id: 'replacement-project', name: 'Replacement', previewMode: 'light', stepCount: 10, backgrounds,
      lightnessRange: { lightest: 0.97, darkest: 0.12 }, palettes: [linkedPalette],
      savedCurves: [oldCurve, newCurve], curveSets: [], createdAt: 1, updatedAt: 1,
    }
    useProjectStore.setState({ activeProject: project, libraryProjects: [project], curvePreview: null, curvePreviewKind: null })
    render(<CurveLibrary palette={linkedPalette} />)

    fireEvent.click(screen.getByRole('button', { name: 'Apply New relationship' }))
    fireEvent.click(screen.getByRole('button', { name: 'Apply to 1' }))

    expect(screen.getByRole('alert').textContent).toContain('Replace shared curve?')
    expect(useProjectStore.getState().activeProject!.palettes[0]!.curveBindings?.chroma).toBe(oldCurve.id)

    fireEvent.click(screen.getByRole('button', { name: 'Replace' }))
    expect(useProjectStore.getState().activeProject!.palettes[0]!.curveBindings?.chroma).toBe(newCurve.id)
  })
  it('says how many locked steps kept their color when a curve is applied', () => {
    const palette = generatePaletteForMode('#b45309', 10, backgrounds, [], 'light')
    const curve = captureCurve(palette, 'chroma', 'Muted')
    const steps = palette.modes.light.map((step, index) => (index === 1 || index === 7 ? { ...step, locked: true } : step))
    const lockedPalette = { ...palette, modes: { ...palette.modes, light: steps } }
    const project: Project = {
      id: 'kept-locks-project', name: 'Kept locks', previewMode: 'light', stepCount: 10, backgrounds,
      lightnessRange: { lightest: 0.97, darkest: 0.12 }, palettes: [lockedPalette],
      savedCurves: [curve], curveSets: [], createdAt: 1, updatedAt: 1,
    }
    useProjectStore.setState({ activeProject: project, libraryProjects: [project], curvePreview: null, curvePreviewKind: null })
    const success = vi.spyOn(toast, 'success')
    render(<CurveLibrary palette={lockedPalette} />)

    fireEvent.click(screen.getByRole('button', { name: 'Apply Muted' }))
    fireEvent.click(screen.getByRole('button', { name: 'Apply to 1' }))

    expect(success).toHaveBeenCalledWith('Muted applied and linked to 1 color.', {
      description: '2 locked steps kept their color. Unlock them to follow the curve.',
    })
  })
})
