// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import JSZip from 'jszip'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LibraryScreen } from './components/library/LibraryScreen'
import { ThemeProvider } from './contexts/ThemeContext'
import { generatePalette } from './lib/generatePalette'
import { buildCssVariables, buildTokenModel, buildW3cTokens } from './lib/export/designTokens'
import { buildTailwindZip } from './lib/export/tailwindConfig'
import { projectKulayJson } from './lib/export/kulayJson'
import { importProjectJson, ProjectImportError } from './lib/serialization'
import { hexToOklch } from './lib/color'
import { useProjectStore } from './store/useProjectStore'
import type { Project } from './types/project'
import { DEFAULT_TOKEN_GROUPS } from './types/tokens'

const backgrounds = { light: '#ffffff', dark: '#000000' }
const store = () => useProjectStore.getState()

const [darkL, darkC, darkH] = hexToOklch('#101010')

function makeProject(): Project {
  const blue = generatePalette('#2563eb', 10, backgrounds, [])
  const dark = blue.modes.light.map((step) => ({ ...step, hex: '#101010', oklch: { l: darkL, c: darkC, h: darkH } }))
  const palettes = [{ ...blue, name: 'Brand Blue', modes: { light: blue.modes.light, dark } }]
  store().createNewProject(palettes)
  const project = store().activeProject!
  const [light500, dark200] = [project.palettes[0]!.modes.light[5]!, project.palettes[0]!.modes.dark![1]!]
  const groups = structuredClone(DEFAULT_TOKEN_GROUPS)
  const token = groups.find((group) => group.id === 'surface')!.tokens.find((t) => t.id === 'surface/brand/strong')!
  token.light = { paletteId: project.palettes[0]!.id, stepId: light500.id, stepLabel: light500.label }
  token.dark = { paletteId: project.palettes[0]!.id, stepId: dark200.id, stepLabel: dark200.label }
  return { ...project, theme: { groups } }
}

beforeEach(() => {
  localStorage.clear()
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))
  useProjectStore.setState({ libraryProjects: [], activeProject: null, isDirty: false })
})

afterEach(() => {
  cleanup()
  store().closeProject()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('token exports', () => {
  it('writes palettes and tokens for both modes as CSS variables', () => {
    const project = makeProject()
    const step = project.palettes[0]!.modes.light[5]!
    const css = buildCssVariables(buildTokenModel(project))
    const [light, dark] = css.split('.dark {')

    expect(light).toContain(`--brand-blue-${step.label}: ${step.hex};`)
    expect(light).toContain(`--surface-brand-strong: var(--brand-blue-${step.label});`)
    expect(dark).toContain(`--brand-blue-${step.label}: #101010;`)
    expect(dark).toContain(`--surface-brand-strong: var(--brand-blue-${project.palettes[0]!.modes.dark![1]!.label});`)
    expect(css).not.toContain('surface-neutral-base')
  })

  it('leaves the dark block out when nothing differs', () => {
    const project = makeProject()
    const lightOnly = { palettes: project.palettes.map((p) => ({ ...p, modes: { ...p.modes, dark: null } })) }
    expect(buildCssVariables(buildTokenModel(lightOnly))).not.toContain('.dark')
  })

  it('writes W3C tokens with theme tokens as aliases', () => {
    const project = makeProject()
    const label = String(project.palettes[0]!.modes.light[5]!.label)
    const tokens = JSON.parse(buildW3cTokens(buildTokenModel(project)))

    expect(tokens.light.palette['brand-blue'][label]).toEqual({ $type: 'color', $value: project.palettes[0]!.modes.light[5]!.hex })
    expect(tokens.light.theme.surface.brand.strong.$value).toBe(`{light.palette.brand-blue.${label}}`)
    expect(tokens.dark.palette['brand-blue'][label].$value).toBe('#101010')
  })

  it('exports Tailwind as a config plus the CSS variables it uses', async () => {
    const zip = await JSZip.loadAsync(await buildTailwindZip(makeProject()))
    const config = await zip.file('tailwind.config.js')!.async('string')

    expect(Object.keys(zip.files).sort()).toEqual(['colors.css', 'tailwind.config.js'])
    expect(config).toContain(`"500": 'var(--brand-blue-500)'`)
    expect(config).toContain(`"surface-brand-strong": 'var(--surface-brand-strong)'`)
  })
})

describe('project import', () => {
  it('reads an exported project back as a new copy', () => {
    const original = makeProject()
    const imported = importProjectJson(projectKulayJson(original))

    expect(imported.id).not.toBe(original.id)
    expect(imported.palettes).toEqual(original.palettes)
    expect(imported.theme).toEqual(original.theme)
    expect('savedAt' in imported).toBe(false)
  })

  it('rejects files that are not Kulay projects', () => {
    expect(() => importProjectJson('{bad')).toThrow(ProjectImportError)
    expect(() => importProjectJson('{"name":"x"}')).toThrow(ProjectImportError)
  })

  it('imports a file from the library and keeps the original', async () => {
    const original = makeProject()
    store().closeProject()
    render(<ThemeProvider><LibraryScreen /></ThemeProvider>)

    const file = new File([projectKulayJson(original)], 'kulay.json', { type: 'application/json' })
    fireEvent.change(screen.getByLabelText('Import project file'), { target: { files: [file] } })

    await waitFor(() => expect(store().activeProject).not.toBeNull())
    expect(store().activeProject!.id).not.toBe(original.id)
    expect(store().libraryProjects).toHaveLength(2)
    expect(localStorage.getItem(`kulay_project_${original.id}`)).not.toBeNull()
    expect(localStorage.getItem(`kulay_project_${store().activeProject!.id}`)).not.toBeNull()
  })
})
