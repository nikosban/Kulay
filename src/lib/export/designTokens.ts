import type { Palette, PaletteStep, Project } from '../../types/project'
import type { TokenRef } from '../../types/tokens'
import { uniqueNames } from './uniqueNames'

export type ColorMode = 'light' | 'dark'

const MODES: ColorMode[] = ['light', 'dark']

export function slugify(name: string): string {
  return name.toLowerCase().trim().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '') || 'color'
}

/** A step label as it appears in a name: `12.5` becomes `12_5`. */
function labelKey(step: PaletteStep): string {
  return String(step.label).replace('.', '_')
}

function stepsFor(palette: Palette, mode: ColorMode): PaletteStep[] {
  return (mode === 'dark' ? palette.modes.dark : null) ?? palette.modes.light
}

interface NamedPalette {
  palette: Palette
  slug: string
}

interface ResolvedToken {
  /** Path segments, e.g. ['surface', 'neutral', 'base']. */
  path: string[]
  paletteSlug: string
  label: string
}

/**
 * The palettes and semantic tokens of a project, with stable unique names,
 * resolved for both light and dark mode. Every format is built from this.
 */
export interface TokenModel {
  palettes: NamedPalette[]
  tokens: Record<ColorMode, ResolvedToken[]>
  /** True when dark mode differs from light anywhere. */
  hasDarkMode: boolean
}

export function buildTokenModel(project: Pick<Project, 'palettes' | 'theme'>): TokenModel {
  const slugs = uniqueNames(project.palettes.map((palette) => slugify(palette.name)))
  const palettes = project.palettes.map((palette, index) => ({ palette, slug: slugs[index]! }))
  const byId = new Map(palettes.map((entry) => [entry.palette.id, entry]))

  function resolve(ref: TokenRef | null, mode: ColorMode): Omit<ResolvedToken, 'path'> | null {
    const entry = ref && byId.get(ref.paletteId)
    if (!ref || !entry) return null
    const steps = stepsFor(entry.palette, mode)
    const step = (ref.stepId && steps.find((s) => s.id === ref.stepId)) || steps.find((s) => s.label === ref.stepLabel)
    return step ? { paletteSlug: entry.slug, label: labelKey(step) } : null
  }

  const tokens: Record<ColorMode, ResolvedToken[]> = { light: [], dark: [] }
  for (const group of project.theme?.groups ?? []) {
    for (const token of group.tokens) {
      const path = token.id.split('/').map(slugify)
      for (const mode of MODES) {
        const target = resolve(token[mode], mode)
        if (target) tokens[mode].push({ path, ...target })
      }
    }
  }

  const hasDarkMode = tokens.dark.length > 0 || project.palettes.some((palette) => palette.modes.dark !== null)
  return { palettes, tokens, hasDarkMode }
}

// ── CSS custom properties ─────────────────────────────────────────────────────

function cssBlock(model: TokenModel, mode: ColorMode): string[] {
  const lines: string[] = []
  for (const { palette, slug } of model.palettes) {
    for (const step of stepsFor(palette, mode)) lines.push(`  --${slug}-${labelKey(step)}: ${step.hex};`)
  }
  if (model.tokens[mode].length) lines.push('')
  for (const token of model.tokens[mode]) {
    lines.push(`  --${token.path.join('-')}: var(--${token.paletteSlug}-${token.label});`)
  }
  return lines
}

export function buildCssVariables(model: TokenModel): string {
  const out = [':root {', ...cssBlock(model, 'light'), '}']
  if (model.hasDarkMode) out.push('', '.dark {', ...cssBlock(model, 'dark'), '}')
  return out.join('\n') + '\n'
}

// ── W3C Design Tokens (DTCG) ──────────────────────────────────────────────────

type TokenTree = { [key: string]: TokenTree | { $type: 'color'; $value: string } }

function setPath(tree: TokenTree, path: string[], value: string): void {
  let node = tree
  for (const key of path.slice(0, -1)) {
    const next = node[key]
    if (next && '$value' in next) return
    node = (node[key] ??= {}) as TokenTree
  }
  const leaf = path[path.length - 1]!
  if (!(leaf in node)) node[leaf] = { $type: 'color', $value: value }
}

export function buildW3cTokens(model: TokenModel): string {
  const output: TokenTree = {}
  for (const mode of model.hasDarkMode ? MODES : (['light'] as ColorMode[])) {
    const tree: TokenTree = {}
    for (const { palette, slug } of model.palettes) {
      for (const step of stepsFor(palette, mode)) setPath(tree, ['palette', slug, labelKey(step)], step.hex)
    }
    for (const token of model.tokens[mode]) {
      setPath(tree, ['theme', ...token.path], `{${mode}.palette.${token.paletteSlug}.${token.label}}`)
    }
    output[mode] = tree
  }
  return JSON.stringify(output, null, 2) + '\n'
}

// ── Tailwind ──────────────────────────────────────────────────────────────────

/** A Tailwind config whose colors point at the CSS variables, so both modes work. */
export function buildTailwindConfig(model: TokenModel): string {
  const lines: string[] = []
  for (const { palette, slug } of model.palettes) {
    lines.push(`        ${JSON.stringify(slug)}: {`)
    for (const step of stepsFor(palette, 'light')) {
      lines.push(`          ${JSON.stringify(labelKey(step))}: 'var(--${slug}-${labelKey(step)})',`)
    }
    lines.push('        },')
  }
  const tokenNames = [...new Set(model.tokens.light.concat(model.tokens.dark).map((token) => token.path.join('-')))]
  for (const name of tokenNames) lines.push(`        ${JSON.stringify(name)}: 'var(--${name})',`)

  return `// Import colors.css in your global stylesheet so these variables exist.
// Dark mode values apply inside an element with the "dark" class.
module.exports = {
  theme: {
    extend: {
      colors: {
${lines.join('\n')}
      },
    },
  },
}
`
}
