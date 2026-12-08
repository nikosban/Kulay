import type { CurveType, Palette, PalettePreset, PaletteStep, Project } from '../types/project'
import { DEFAULT_LABEL_SCALE, PALETTE_PRESETS } from '../types/project'
import { generatePaletteForMode, relabelPalette } from './generatePalette'
import { contrastRatio } from './wcag'
import { applySavedCurve, curveSemanticPosition } from './savedCurves'

export type StructuralChangeRequest =
  | { kind: 'step-count'; paletteId: string; count: number; strategy?: RemappingStrategy }
  | { kind: 'insert'; paletteId: string; leftStepId: string | null; rightStepId: string | null }
  | { kind: 'remove'; paletteId: string; stepId: string }
  | { kind: 'relabel'; paletteId: string; labels: number[] }
  | { kind: 'distribution'; paletteId: string; distribution: 'linear' | 'perceptual' }
  | { kind: 'preset'; paletteId: string; preset: Exclude<PalettePreset, 'manual'> }
  | { kind: 'recalibrate-base'; paletteId: string; stepId: string }

export type StructuralReferenceKind = 'token' | 'anchor' | 'curve-correction' | 'shared-curve'
export type StructuralReferenceCategory = 'preserved' | 'remapped' | 'released' | 'broken'
export type RemappingStrategy = 'semantic-position' | 'stable-id'

export interface StructuralReferenceImpact {
  id: string
  kind: StructuralReferenceKind
  category: StructuralReferenceCategory
  paletteId: string
  mode?: 'light' | 'dark'
  channel?: CurveType
  sourceStepId?: string
  targetStepId?: string
  semanticPosition?: number
  context: string
}

export interface StructuralImpactReport {
  preserved: StructuralReferenceImpact[]
  remapped: StructuralReferenceImpact[]
  released: StructuralReferenceImpact[]
  broken: StructuralReferenceImpact[]
  counts: Record<StructuralReferenceCategory, number>
}

export interface StructuralPlan {
  request: StructuralChangeRequest
  project: Project
  palette: Palette
  impact: StructuralImpactReport
}

export interface StructuralProjectPlan {
  request: { kind: 'project-step-count'; count: number; strategy: RemappingStrategy }
  sourceProjectId: string
  sourceUpdatedAt: number
  project: Project
  palettes: Palette[]
  impact: StructuralImpactReport
}

export interface StructuralPlanError {
  code: 'palette-not-found' | 'invalid-count' | 'step-not-found' | 'invalid-neighbors' | 'invalid-labels' | 'cannot-remove-base'
  message: string
  context: Record<string, unknown>
}

export type StructuralPlanResult =
  | { ok: true; plan: StructuralPlan }
  | { ok: false; error: StructuralPlanError }

const MODES = ['light', 'dark'] as const
const CHANNELS: CurveType[] = ['lightness', 'chroma', 'hue']

function stepsFor(palette: Palette, mode: 'light' | 'dark'): PaletteStep[] {
  return mode === 'dark' ? (palette.modes.dark ?? []) : palette.modes.light
}

function nearestStep(steps: PaletteStep[], mode: 'light' | 'dark', position: number): PaletteStep | undefined {
  return [...steps].sort((a, b) => {
    const distance = Math.abs(curveSemanticPosition(a, mode) - position) - Math.abs(curveSemanticPosition(b, mode) - position)
    if (Math.abs(distance) > 1e-9) return distance
    const semantic = curveSemanticPosition(a, mode) - curveSemanticPosition(b, mode)
    return Math.abs(semantic) > 1e-9 ? semantic : a.id.localeCompare(b.id)
  })[0]
}

function optimalStepPairs(source: PaletteStep[], candidate: PaletteStep[], mode: 'light' | 'dark'): Array<[number, number]> {
  const sourcePositions = source.map((step) => curveSemanticPosition(step, mode))
  const candidatePositions = candidate.map((step) => curveSemanticPosition(step, mode))
  const sourceIsSmaller = source.length <= candidate.length
  const smaller = sourceIsSmaller ? sourcePositions : candidatePositions
  const larger = sourceIsSmaller ? candidatePositions : sourcePositions
  const memo = new Map<string, { cost: number; indexes: number[] }>()
  function solve(smallIndex: number, largeIndex: number): { cost: number; indexes: number[] } {
    if (smallIndex === smaller.length) return { cost: 0, indexes: [] }
    const key = `${smallIndex}:${largeIndex}`
    const cached = memo.get(key)
    if (cached) return cached
    let best = { cost: Infinity, indexes: [] as number[] }
    const lastStart = larger.length - (smaller.length - smallIndex)
    for (let index = largeIndex; index <= lastStart; index++) {
      const rest = solve(smallIndex + 1, index + 1)
      const candidateResult = { cost: Math.abs(smaller[smallIndex]! - larger[index]!) + rest.cost, indexes: [index, ...rest.indexes] }
      if (candidateResult.cost < best.cost - 1e-9
        || (Math.abs(candidateResult.cost - best.cost) <= 1e-9 && candidateResult.indexes.join(',') < best.indexes.join(','))) best = candidateResult
    }
    memo.set(key, best)
    return best
  }
  const indexes = solve(0, 0).indexes
  return indexes.map((largeIndex, smallIndex) => sourceIsSmaller ? [smallIndex, largeIndex] : [largeIndex, smallIndex])
}

function segmentedStepPairs(source: PaletteStep[], candidate: PaletteStep[], mode: 'light' | 'dark'): Array<[number, number]> {
  const sourceBase = source.findIndex((step) => step.isBase)
  const candidateBase = candidate.findIndex((step) => step.isBase)
  if (sourceBase < 0 || candidateBase < 0) return []
  const before = optimalStepPairs(source.slice(0, sourceBase), candidate.slice(0, candidateBase), mode)
  const after = optimalStepPairs(source.slice(sourceBase + 1), candidate.slice(candidateBase + 1), mode)
    .map(([from, to]) => [from + sourceBase + 1, to + candidateBase + 1] as [number, number])
  return [...before, [sourceBase, candidateBase], ...after]
}

function keepsLock(source: PaletteStep, target: PaletteStep): boolean {
  return source.locked && source.isBase === target.isBase
}

function semanticStepPairs(source: PaletteStep[], candidate: PaletteStep[], mode: 'light' | 'dark'): Array<[number, number]> {
  const keptLocks = (pairs: Array<[number, number]>) =>
    pairs.filter(([from, to]) => !source[from]!.isBase && keepsLock(source[from]!, candidate[to]!)).length
  const nearest = optimalStepPairs(source, candidate, mode)
  // A locked color cannot replace the generated base, so pair around the base when that keeps more locks.
  const segmented = segmentedStepPairs(source, candidate, mode)
  return keptLocks(segmented) > keptLocks(nearest) ? segmented : nearest
}

function restoreLockedColors(source: Palette, candidate: Palette, backgrounds: Project['backgrounds']): Palette {
  const restore = (mode: 'light' | 'dark') => {
    const originals = new Map(stepsFor(source, mode).map((step) => [step.id, step]))
    return stepsFor(candidate, mode).map((step) => {
      const original = originals.get(step.id)
      if (!original || step.isBase || !keepsLock(original, step)) return step
      const { hex, oklch, curveValues } = original
      return {
        ...step, hex, oklch, curveValues, locked: true,
        contrast: { onLight: contrastRatio(hex, backgrounds.light), onDark: contrastRatio(hex, backgrounds.dark) },
      }
    })
  }
  return { ...candidate, modes: { light: restore('light'), dark: candidate.modes.dark ? restore('dark') : null } }
}

function normalizeStepIds(
  source: Palette,
  candidate: Palette,
  excludedStepId?: string,
  strategy: RemappingStrategy = 'semantic-position',
  excludedSemanticPosition?: number,
): Palette {
  const modes = Object.fromEntries(MODES.map((mode) => {
    const sourceSteps = stepsFor(source, mode).filter((step) => step.id !== excludedStepId
      && (excludedSemanticPosition === undefined || Math.abs(curveSemanticPosition(step, mode) - excludedSemanticPosition) > 0.000001))
      .sort((a, b) => curveSemanticPosition(a, mode) - curveSemanticPosition(b, mode))
    const originalCandidateSteps = stepsFor(candidate, mode)
    const candidateSteps = originalCandidateSteps.map((step, originalIndex) => ({ step, originalIndex }))
      .sort((a, b) => curveSemanticPosition(a.step, mode) - curveSemanticPosition(b.step, mode))
    const pairs = strategy === 'stable-id'
      ? Array.from({ length: Math.min(sourceSteps.length, candidateSteps.length) }, (_, index) => [index, index] as [number, number])
      : semanticStepPairs(sourceSteps, candidateSteps.map((item) => item.step), mode)
    const sourceByCandidate = new Map(pairs
      .map(([sourceIndex, candidateIndex]) => [candidateSteps[candidateIndex]!.originalIndex, sourceSteps[sourceIndex]!]))
    const normalized = originalCandidateSteps.map((step, index) => {
      const position = curveSemanticPosition(step, mode)
      const match = sourceByCandidate.get(index)
      return {
        ...step,
        id: match?.id ?? `struct:${source.id}:${mode}:${Math.round(position * 1_000_000)}:${index}`,
        locked: match ? keepsLock(match, step) : step.locked,
      }
    })
    return [mode, mode === 'dark' && candidate.modes.dark === null ? null : normalized]
  })) as Palette['modes']
  return { ...candidate, modes }
}

function generationOptions(palette: Palette, project: Project) {
  return {
    lightnessDistribution: palette.lightnessDistribution ?? project.lightnessDistribution ?? 'linear',
    envelopeExponent: palette.envelopeExponent ?? project.envelopeExponent ?? 0.75,
    lightChromaFalloff: palette.lightChromaFalloff ?? palette.envelopeExponent ?? project.envelopeExponent ?? 0.75,
    darkChromaFalloff: palette.darkChromaFalloff ?? palette.envelopeExponent ?? project.envelopeExponent ?? 0.75,
    lightHueShift: palette.lightHueShift ?? 0,
    darkHueShift: palette.darkHueShift ?? 0,
  }
}

function generatedStructure(source: Palette, project: Project, count: number, changes: Partial<Palette> = {}): Palette {
  const configured = { ...source, ...changes }
  const range = configured.lightnessRange ?? project.lightnessRange
  const generated = generatePaletteForMode(
    configured.baseHex,
    count,
    project.backgrounds,
    project.palettes.filter((palette) => palette.id !== source.id),
    'dark',
    range,
    generationOptions(configured, project),
  )
  return relabelPalette({
    ...configured,
    modes: generated.modes,
    activeMode: source.activeMode,
  }, project.labelScale ?? DEFAULT_LABEL_SCALE)
}

function failure(code: StructuralPlanError['code'], message: string, context: Record<string, unknown>): StructuralPlanResult {
  return { ok: false, error: { code, message, context } }
}

function candidateFor(project: Project, source: Palette, request: StructuralChangeRequest): StructuralPlanResult | Palette {
  const count = source.modes.light.length
  if (request.kind === 'step-count') {
    if (!Number.isInteger(request.count) || request.count < 2 || request.count > 20) return failure('invalid-count', 'Step count must be an integer from 2 through 20.', { count: request.count })
    return normalizeStepIds(source, generatedStructure(source, project, request.count), undefined, request.strategy)
  }
  if (request.kind === 'insert') {
    if (count >= 20) return failure('invalid-count', 'A palette cannot contain more than 20 steps.', { count })
    const ids = new Set(stepsFor(source, source.activeMode).map((step) => step.id))
    if ((!request.leftStepId && !request.rightStepId) || (request.leftStepId && !ids.has(request.leftStepId)) || (request.rightStepId && !ids.has(request.rightStepId))) {
      return failure('invalid-neighbors', 'Insertion neighbors must identify existing steps.', { leftStepId: request.leftStepId, rightStepId: request.rightStepId })
    }
    return normalizeStepIds(source, generatedStructure(source, project, count + 1))
  }
  if (request.kind === 'remove') {
    const step = stepsFor(source, source.activeMode).find((candidate) => candidate.id === request.stepId)
    if (!step) return failure('step-not-found', 'The step to remove does not exist.', { stepId: request.stepId })
    if (step.isBase) return failure('cannot-remove-base', 'The base step cannot be removed.', { stepId: request.stepId })
    if (count <= 2) return failure('invalid-count', 'A palette must retain at least two steps.', { count })
    return normalizeStepIds(
      source,
      generatedStructure(source, project, count - 1),
      request.stepId,
      'semantic-position',
      curveSemanticPosition(step, source.activeMode),
    )
  }
  if (request.kind === 'relabel') {
    if (request.labels.length !== count || new Set(request.labels).size !== request.labels.length) {
      return failure('invalid-labels', 'Relabeling requires one unique label per step.', { labels: request.labels, count })
    }
    const modes = Object.fromEntries(MODES.map((mode) => [mode, source.modes[mode]?.map((step, index) => ({ ...step, label: request.labels[index]! })) ?? null])) as Palette['modes']
    return { ...source, modes }
  }
  if (request.kind === 'distribution') {
    return normalizeStepIds(source, generatedStructure(source, project, count, { preset: 'manual', lightnessDistribution: request.distribution }))
  }
  if (request.kind === 'preset') {
    const preset = PALETTE_PRESETS[request.preset]
    return normalizeStepIds(source, generatedStructure(source, project, count, {
      preset: request.preset,
      lightnessRange: preset.lightnessRange,
      envelopeExponent: preset.envelopeExponent,
      lightChromaFalloff: preset.envelopeExponent,
      darkChromaFalloff: preset.envelopeExponent,
      lightnessDistribution: preset.lightnessDistribution,
    }))
  }
  const step = stepsFor(source, source.activeMode).find((candidate) => candidate.id === request.stepId)
  if (!step) return failure('step-not-found', 'The new base step does not exist.', { stepId: request.stepId })
  return normalizeStepIds(source, generatedStructure(source, project, count, { baseHex: step.hex }))
}

function createReport(): StructuralImpactReport {
  return { preserved: [], remapped: [], released: [], broken: [], counts: { preserved: 0, remapped: 0, released: 0, broken: 0 } }
}

function addImpact(report: StructuralImpactReport, impact: StructuralReferenceImpact) {
  report[impact.category].push(impact)
  report.counts[impact.category] += 1
}

function buildImpact(project: Project, source: Palette, candidate: Palette): StructuralImpactReport {
  const report = createReport()
  for (const mode of MODES) {
    const sourceSteps = stepsFor(source, mode)
    const targetSteps = stepsFor(candidate, mode)
    for (const step of sourceSteps.filter((item) => item.locked)) {
      const position = curveSemanticPosition(step, mode)
      const target = targetSteps.find((item) => item.id === step.id)
      addImpact(report, {
        id: `anchor:${mode}:${step.id}`, kind: 'anchor', category: target && keepsLock(step, target) ? 'preserved' : 'released', paletteId: source.id,
        mode, sourceStepId: step.id, targetStepId: target?.id, semanticPosition: position, context: `Locked ${mode} step ${step.label}`,
      })
    }
    for (const type of CHANNELS) {
      for (const correction of source.curveCorrections?.[type]?.[mode] ?? []) {
        const target = nearestStep(targetSteps, mode, correction.position)
        const exact = target && Math.abs(curveSemanticPosition(target, mode) - correction.position) <= 0.000001
        addImpact(report, {
          id: `correction:${type}:${mode}:${correction.id}`, kind: 'curve-correction', category: !target ? 'broken' : exact ? 'preserved' : 'remapped',
          paletteId: source.id, mode, channel: type, targetStepId: target?.id, semanticPosition: correction.position,
          context: `${type} correction at ${correction.position.toFixed(3)} in ${mode} mode`,
        })
      }
    }
  }
  for (const type of CHANNELS) {
    const curveId = source.curveBindings?.[type]
    if (!curveId) continue
    const exists = project.savedCurves?.some((curve) => curve.id === curveId && curve.type === type) ?? false
    addImpact(report, {
      id: `shared-curve:${type}:${curveId}`, kind: 'shared-curve', category: exists ? 'preserved' : 'broken', paletteId: source.id,
      channel: type, context: `${type} shared curve ${curveId}`,
    })
  }
  for (const group of project.theme?.groups ?? []) {
    for (const token of group.tokens) {
      for (const mode of MODES) {
        const ref = token[mode]
        if (!ref || ref.paletteId !== source.id) continue
        const sourceStep = ref.stepId
          ? stepsFor(source, mode).find((step) => step.id === ref.stepId)
          : stepsFor(source, mode).find((step) => step.label === ref.stepLabel)
        const position = sourceStep ? curveSemanticPosition(sourceStep, mode) : undefined
        const preserved = sourceStep && stepsFor(candidate, mode).find((step) => step.id === sourceStep.id)
        const target = preserved ?? (position === undefined ? undefined : nearestStep(stepsFor(candidate, mode), mode, position))
        addImpact(report, {
          id: `token:${group.id}:${token.id}:${mode}`, kind: 'token', category: !sourceStep || !target ? 'broken' : preserved ? 'preserved' : 'remapped',
          paletteId: source.id, mode, sourceStepId: sourceStep?.id ?? ref.stepId, targetStepId: target?.id, semanticPosition: position,
          context: `Token ${token.name} (${token.id}) in ${mode} mode`,
        })
      }
    }
  }
  return report
}

function remapTheme(project: Project, impact: StructuralImpactReport, candidate: Palette): Project['theme'] {
  if (!project.theme) return undefined
  const impacts = new Map([...impact.preserved, ...impact.remapped].filter((item) => item.kind === 'token').map((item) => [item.id, item]))
  return {
    ...project.theme,
    groups: project.theme.groups.map((group) => ({ ...group, tokens: group.tokens.map((token) => ({
      ...token,
      ...Object.fromEntries(MODES.map((mode) => {
        const current = token[mode]
        const item = impacts.get(`token:${group.id}:${token.id}:${mode}`)
        const target = item?.targetStepId ? stepsFor(candidate, mode).find((step) => step.id === item.targetStepId) : undefined
        return [mode, current?.paletteId === candidate.id && target ? { ...current, paletteId: candidate.id, stepId: target.id, stepLabel: target.label } : current]
      })),
    })) })),
  }
}

function remapCorrections(candidate: Palette, impact: StructuralImpactReport): Palette {
  const mappings = new Map(impact.remapped.filter((item) => item.kind === 'curve-correction').map((item) => [item.id, item]))
  const curveCorrections = Object.fromEntries(CHANNELS.flatMap((type) => {
    const modes = candidate.curveCorrections?.[type]
    if (!modes) return []
    return [[type, Object.fromEntries(MODES.map((mode) => [mode, modes[mode].map((point) => {
      const mapping = mappings.get(`correction:${type}:${mode}:${point.id}`)
      const target = mapping?.targetStepId ? stepsFor(candidate, mode).find((step) => step.id === mapping.targetStepId) : undefined
      return target ? { ...point, position: curveSemanticPosition(target, mode) } : point
    })]))]]
  })) as Palette['curveCorrections']
  return { ...candidate, curveCorrections: Object.keys(curveCorrections ?? {}).length > 0 ? curveCorrections : undefined }
}

function materializeSharedCurves(candidate: Palette, project: Project): Palette {
  const preset = candidate.preset
  const materialized = CHANNELS.reduce((palette, type) => {
    const curveId = palette.curveBindings?.[type]
    const curve = project.savedCurves?.find((item) => item.id === curveId && item.type === type)
    return curve ? applySavedCurve(palette, curve, project.backgrounds) : palette
  }, candidate)
  return { ...materialized, preset }
}

export function planStructuralChange(project: Project, request: StructuralChangeRequest): StructuralPlanResult {
  const source = project.palettes.find((palette) => palette.id === request.paletteId)
  if (!source) return failure('palette-not-found', 'The requested palette does not exist.', { paletteId: request.paletteId })
  const result = candidateFor(project, source, request)
  if ('ok' in result) return result
  const impact = buildImpact(project, source, result)
  const materialized = materializeSharedCurves(remapCorrections(result, impact), project)
  const changesStepCount = request.kind === 'step-count' || request.kind === 'insert' || request.kind === 'remove'
  const palette = changesStepCount ? restoreLockedColors(source, materialized, project.backgrounds) : materialized
  const candidateProject: Project = {
    ...project,
    stepCount: request.kind === 'step-count' ? request.count : project.stepCount,
    palettes: project.palettes.map((item) => item.id === source.id ? palette : item),
  }
  candidateProject.theme = remapTheme(candidateProject, impact, palette)
  return { ok: true, plan: { request, project: candidateProject, palette, impact } }
}

export function planProjectStepCount(project: Project, count: number, strategy: RemappingStrategy = 'semantic-position'): StructuralProjectPlan | StructuralPlanError {
  if (!Number.isInteger(count) || count < 2 || count > 20) {
    return { code: 'invalid-count', message: 'Step count must be an integer from 2 through 20.', context: { count } }
  }
  let candidate = project
  const impact = createReport()
  for (const palette of project.palettes) {
    const result = planStructuralChange(candidate, { kind: 'step-count', paletteId: palette.id, count, strategy })
    if (!result.ok) return result.error
    candidate = result.plan.project
    for (const category of ['preserved', 'remapped', 'released', 'broken'] as StructuralReferenceCategory[]) {
      impact[category].push(...result.plan.impact[category])
      impact.counts[category] += result.plan.impact.counts[category]
    }
  }
  return {
    request: { kind: 'project-step-count', count, strategy }, sourceProjectId: project.id, sourceUpdatedAt: project.updatedAt,
    project: { ...candidate, stepCount: count }, palettes: candidate.palettes, impact,
  }
}
