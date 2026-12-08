import type { Palette, PaletteStep, Project } from '../types/project'
import { DEFAULT_LABEL_SCALE } from '../types/project'
import type { Theme } from '../types/tokens'
import { DEFAULT_TOKEN_GROUPS } from '../types/tokens'
import { maxChromaInGamut, oklchToHex } from './color'
import { generatePaletteForMode, relabelPalette } from './generatePalette'
import { getBrandHueFromPalettes, getTargetHueForRole, type PaletteRole } from './tokenSuggest'

export const PROJECT_PALETTE_LIMIT = 10

export interface ProposalContrastSummary {
  mode: 'light' | 'dark'
  background: string
  passingTextSteps: number
  totalSteps: number
  strongestRatio: number
}

export interface ProposalWarning {
  code: 'palette-limit' | 'gamut-mapping' | 'contrast'
  severity: 'warning' | 'blocking'
  message: string
}

export interface SemanticPaletteProposal {
  sourceProjectId: string
  sourceUpdatedAt: number
  role: PaletteRole
  roleLabel: string
  explanation: string
  representativeUses: string[]
  affectedTokenIds: string[]
  seedHex: string
  targetHue: number
  brandHue: number | null
  brandHueRelationship: string
  palette: Palette
  contrast: ProposalContrastSummary[]
  warnings: ProposalWarning[]
  canAdd: boolean
  settings: SemanticPaletteProposalSettings
}

export interface SemanticPaletteProposalSettings {
  lightness: number
  hue: number
  chroma: number
  envelopeExponent: number
  lightnessDistribution: 'linear' | 'perceptual'
}

const ROLE_COPY: Partial<Record<PaletteRole, { label: string; explanation: string }>> = {
  danger: { label: 'Danger', explanation: 'Communicates destructive actions, errors, and states that need immediate attention.' },
  success: { label: 'Success', explanation: 'Communicates completed actions, healthy states, and positive confirmation.' },
  warning: { label: 'Warning', explanation: 'Communicates caution and conditions that may require intervention.' },
  informative: { label: 'Informative', explanation: 'Communicates neutral guidance, status, and contextual information.' },
  discovery: { label: 'Discovery', explanation: 'Provides a contrasting accent for exploration, novelty, and secondary emphasis.' },
  brand: { label: 'Brand', explanation: 'Carries primary product identity and high-emphasis actions.' },
  neutral: { label: 'Neutral', explanation: 'Supports surfaces, text, borders, and structural UI states.' },
}

export function getSemanticRoleCopy(role: PaletteRole): { label: string; explanation: string } {
  return ROLE_COPY[role] ?? { label: role, explanation: `Adds the ${role} semantic role.` }
}

function stableHash(value: string): string {
  let hash = 2166136261
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(36)
}

function deterministicIds(palette: Palette, key: string): Palette {
  const paletteId = `proposal-${key}`
  const mode = (steps: PaletteStep[], name: 'light' | 'dark') => steps.map((step, index) => ({
    ...step,
    id: `${paletteId}-${name}-${index}`,
  }))
  return {
    ...palette,
    id: paletteId,
    modes: {
      light: mode(palette.modes.light, 'light'),
      dark: palette.modes.dark ? mode(palette.modes.dark, 'dark') : null,
    },
  }
}

export function affectedTokensForRole(theme: Theme | undefined, role: PaletteRole): string[] {
  const groups = theme?.groups ?? DEFAULT_TOKEN_GROUPS
  return groups
    .flatMap((group) => group.tokens)
    .filter((token) => token.id.split('/').includes(role))
    .map((token) => token.id)
}

function summarizeContrast(palette: Palette, project: Project): ProposalContrastSummary[] {
  return (['light', 'dark'] as const).map((mode) => {
    const steps = mode === 'dark' ? palette.modes.dark ?? palette.modes.light : palette.modes.light
    const ratios = steps.map((step) => mode === 'dark' ? step.contrast.onDark : step.contrast.onLight)
    return {
      mode,
      background: project.backgrounds[mode],
      passingTextSteps: ratios.filter((ratio) => ratio >= 4.5).length,
      totalSteps: steps.length,
      strongestRatio: Math.max(...ratios),
    }
  })
}

export function buildSemanticPaletteProposal(
  project: Project,
  role: PaletteRole,
  customization: Partial<SemanticPaletteProposalSettings> = {},
): SemanticPaletteProposal {
  const copy = getSemanticRoleCopy(role)
  const brandHue = getBrandHueFromPalettes(project.palettes)
  const settings: SemanticPaletteProposalSettings = {
    lightness: Math.max(0.2, Math.min(0.9, customization.lightness ?? 0.58)),
    hue: ((customization.hue ?? getTargetHueForRole(role, brandHue)) % 360 + 360) % 360,
    chroma: Math.max(0, Math.min(0.35, customization.chroma ?? 0.2)),
    envelopeExponent: Math.max(0.4, Math.min(1.4, customization.envelopeExponent ?? project.envelopeExponent ?? 0.75)),
    lightnessDistribution: customization.lightnessDistribution ?? project.lightnessDistribution ?? 'linear',
  }
  const availableChroma = maxChromaInGamut(settings.lightness, settings.hue)
  const seedHex = oklchToHex(settings.lightness, Math.min(settings.chroma, availableChroma * 0.98), settings.hue)
  const options = {
    envelopeExponent: settings.envelopeExponent,
    lightChromaFalloff: settings.envelopeExponent,
    darkChromaFalloff: settings.envelopeExponent,
    lightnessDistribution: settings.lightnessDistribution,
  }
  const generated = generatePaletteForMode(
    seedHex,
    project.stepCount,
    project.backgrounds,
    project.palettes,
    'dark',
    project.lightnessRange,
    options,
  )
  const named = relabelPalette({ ...generated, name: copy.label }, project.lightnessRange, project.labelScale ?? DEFAULT_LABEL_SCALE)
  const key = stableHash(JSON.stringify({
    projectId: project.id,
    role,
    settings,
    stepCount: project.stepCount,
    backgrounds: project.backgrounds,
    lightnessRange: project.lightnessRange,
    labelScale: project.labelScale,
  }))
  const palette = deterministicIds(named, key)
  const affectedTokenIds = affectedTokensForRole(project.theme, role)
  const tokenDescriptions = (project.theme?.groups ?? DEFAULT_TOKEN_GROUPS)
    .flatMap((group) => group.tokens)
    .filter((token) => affectedTokenIds.includes(token.id))
    .map((token) => token.description)
  const contrast = summarizeContrast(palette, project)
  const warnings: ProposalWarning[] = []

  if (project.palettes.length >= PROJECT_PALETTE_LIMIT) {
    warnings.push({
      code: 'palette-limit', severity: 'blocking',
      message: `This project already has the maximum of ${PROJECT_PALETTE_LIMIT} palettes. Remove one before adding this suggestion.`,
    })
  }
  if (availableChroma < settings.chroma) {
    warnings.push({
      code: 'gamut-mapping', severity: 'warning',
      message: 'The requested colorfulness exceeds sRGB at this hue, so the seed and ramp are gamut-mapped.',
    })
  }
  for (const summary of contrast) {
    if (summary.passingTextSteps === 0) {
      warnings.push({
        code: 'contrast', severity: 'warning',
        message: `No ${summary.mode}-mode step reaches 4.5:1 against ${summary.background}. Review text-token use before adding.`,
      })
    }
  }

  const relationship = brandHue == null
    ? 'Uses the default semantic hue because no chromatic brand palette is available.'
    : `${Math.round(Math.min(Math.abs(settings.hue - brandHue), 360 - Math.abs(settings.hue - brandHue)))}° from the detected brand hue.`

  return {
    sourceProjectId: project.id, sourceUpdatedAt: project.updatedAt,
    role, roleLabel: copy.label, explanation: copy.explanation,
    representativeUses: tokenDescriptions.slice(0, 3), affectedTokenIds,
    seedHex, targetHue: settings.hue, brandHue, brandHueRelationship: relationship,
    palette, contrast, warnings,
    canAdd: !warnings.some((warning) => warning.severity === 'blocking'),
    settings,
  }
}
