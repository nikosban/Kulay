import type { CurveValues, Palette, PaletteStep, LightnessRange, LabelScale, Project } from '../types/project'
import { DEFAULT_LIGHTNESS_RANGE, DEFAULT_PRESET, LABEL_SCALE_START, PALETTE_PRESETS } from '../types/project'
import type { TokenRef } from '../types/tokens'
import { hexToOklch, clampToGamut, oklchToHex } from './color'
import { computeLightnesses, harmonize } from './harmonize'
import { contrastRatio } from './wcag'
import { inferPaletteName } from './paletteName'
import { curveValuesFromOklch } from './curveEngine'

export interface GenOpts {
  envelopeExponent?: number
  lightChromaFalloff?: number
  darkChromaFalloff?: number
  lightHueShift?: number
  darkHueShift?: number
  lightnessDistribution?: 'linear' | 'perceptual'
}

// Resolves generation opts for a single palette:
// named preset → preset config; manual → palette's own values; fallback → project values
export function paletteGenOpts(palette: Palette, project: Project): { opts: GenOpts; lRange: LightnessRange } {
  const preset = palette.preset ?? DEFAULT_PRESET
  if (preset !== 'manual') {
    const cfg = PALETTE_PRESETS[preset]
    return {
      opts: {
        envelopeExponent: cfg.envelopeExponent,
        lightChromaFalloff: palette.lightChromaFalloff ?? cfg.envelopeExponent,
        darkChromaFalloff: palette.darkChromaFalloff ?? cfg.envelopeExponent,
        lightHueShift: palette.lightHueShift ?? 0,
        darkHueShift: palette.darkHueShift ?? 0,
        lightnessDistribution: cfg.lightnessDistribution,
      },
      lRange: cfg.lightnessRange,
    }
  }
  return {
    opts: {
      envelopeExponent: palette.envelopeExponent ?? project.envelopeExponent ?? 0.75,
      lightChromaFalloff: palette.lightChromaFalloff ?? palette.envelopeExponent ?? project.envelopeExponent ?? 0.75,
      darkChromaFalloff: palette.darkChromaFalloff ?? palette.envelopeExponent ?? project.envelopeExponent ?? 0.75,
      lightHueShift: palette.lightHueShift ?? 0,
      darkHueShift: palette.darkHueShift ?? 0,
      lightnessDistribution: palette.lightnessDistribution ?? project.lightnessDistribution ?? 'linear',
    },
    lRange: palette.lightnessRange ?? project.lightnessRange ?? DEFAULT_LIGHTNESS_RANGE,
  }
}

export function computeStepLabels(n: number): number[] {
  return Array.from({ length: n }, (_, i) => Math.round((i * 1000) / (n - 1)))
}

export type GenerateError = 'too-light' | 'too-dark'

function stepColorCount(stepCount: number): number {
  return Math.max(2, Math.round(stepCount))
}

export function findBaseIndex(
  inputL: number,
  stepCount: number,
  mode: 'light' | 'dark' = 'light',
  lRange: LightnessRange = DEFAULT_LIGHTNESS_RANGE,
  inputH = 0,
  opts: GenOpts = {},
): number {
  const n = stepColorCount(stepCount)
  const lightnesses = computeLightnesses(
    n,
    mode,
    lRange,
    inputH,
    opts.lightnessDistribution ?? 'linear',
  )
  let baseIndex = 0
  let minDiff = Infinity
  for (let i = 0; i < n; i++) {
    const diff = Math.abs(lightnesses[i]! - inputL)
    if (diff < minDiff || (diff === minDiff && i < baseIndex)) {
      minDiff = diff
      baseIndex = i
    }
  }
  return baseIndex
}

export function validateBasePosition(
  inputHex: string,
  stepCount: number,
  lRange: LightnessRange = DEFAULT_LIGHTNESS_RANGE,
  opts: GenOpts = {},
  mode: 'light' | 'dark' = 'light',
): GenerateError | null {
  const [L, , H] = hexToOklch(inputHex)
  const baseIndex = findBaseIndex(L, stepCount, mode, lRange, H, opts)
  const n = stepColorCount(stepCount)
  if (baseIndex === 0) return mode === 'light' ? 'too-light' : 'too-dark'
  if (baseIndex === n - 1) return mode === 'light' ? 'too-dark' : 'too-light'
  return null
}

function makeStep(
  hex: string,
  label: number,
  isBase: boolean,
  locked: boolean,
  backgrounds: { light: string; dark: string },
  position: number,
  id: string = crypto.randomUUID(),
  curveValues?: CurveValues,
  mappedOklch?: PaletteStep['oklch'],
): PaletteStep {
  const [parsedL, parsedC, parsedH] = hexToOklch(hex)
  const { l, c, h } = mappedOklch ?? { l: parsedL, c: parsedC, h: parsedH }
  return {
    id,
    position,
    label,
    hex,
    isBase,
    locked,
    curveValues: curveValues ?? curveValuesFromOklch(l, c, h, h),
    oklch: { l, c, h },
    contrast: {
      onLight: contrastRatio(hex, backgrounds.light),
      onDark: contrastRatio(hex, backgrounds.dark),
    },
  }
}

export function generateModeSteps(
  inputHex: string,
  stepCount: number,
  backgrounds: { light: string; dark: string },
  mode: 'light' | 'dark',
  lRange: LightnessRange = DEFAULT_LIGHTNESS_RANGE,
  opts: GenOpts = {},
): PaletteStep[] {
  const n = stepColorCount(stepCount)
  const [inputL, inputC, inputH] = hexToOklch(inputHex)
  const harmonizedSteps = harmonize(inputL, inputC, inputH, n, mode, lRange, opts)
  const baseIndex = findBaseIndex(inputL, stepCount, mode, lRange, inputH, opts)
  const stepLabels = computeStepLabels(n)

  return harmonizedSteps.map((hs, i) => {
    const [L, C, H] = clampToGamut(hs.L, hs.C, hs.H)
    const hex = i === baseIndex ? inputHex : oklchToHex(L, C, H)
    const isBase = i === baseIndex
    // The base keeps the input hex, so its stored color must describe that hex
    // rather than the boosted, hue-shifted value the ramp passes through.
    const curveValues = isBase
      ? curveValuesFromOklch(inputL, inputC, inputH, inputH)
      : curveValuesFromOklch(hs.L, hs.C, hs.H, inputH)
    return makeStep(
      hex,
      stepLabels[i] ?? Math.round((i * 100) / (n - 1)),
      isBase,
      false,
      backgrounds,
      i / (n - 1),
      undefined,
      curveValues,
      isBase ? { l: inputL, c: inputC, h: inputH } : { l: L, c: C, h: H },
    )
  })
}

export function generatePalette(
  inputHex: string,
  stepCount: number,
  backgrounds: { light: string; dark: string },
  existingPalettes: Palette[],
  lRange: LightnessRange = DEFAULT_LIGHTNESS_RANGE,
  opts: GenOpts = {},
): Palette {
  const [inputL, inputC, inputH] = hexToOklch(inputHex)
  const lightSteps = generateModeSteps(inputHex, stepCount, backgrounds, 'light', lRange, opts)
  const name = inferPaletteName(inputH, inputC, inputL, existingPalettes)

  return {
    id: crypto.randomUUID(),
    name,
    baseHex: inputHex,
    preset: 'manual',
    lightnessRange: { ...lRange },
    envelopeExponent: opts.envelopeExponent ?? 0.75,
    lightChromaFalloff: opts.lightChromaFalloff ?? opts.envelopeExponent ?? 0.75,
    darkChromaFalloff: opts.darkChromaFalloff ?? opts.envelopeExponent ?? 0.75,
    lightHueShift: opts.lightHueShift ?? 0,
    darkHueShift: opts.darkHueShift ?? 0,
    lightnessDistribution: opts.lightnessDistribution ?? 'linear',
    activeMode: 'light',
    modes: { light: lightSteps, dark: null },
  }
}

export function generateDarkMode(
  palette: Palette,
  backgrounds: { light: string; dark: string },
  lRange: LightnessRange = DEFAULT_LIGHTNESS_RANGE,
  opts: GenOpts = {},
): Palette {
  const stepCount = palette.modes.light.length
  const darkSteps = generateModeSteps(palette.baseHex, stepCount, backgrounds, 'dark', lRange, opts)
  return { ...palette, modes: { ...palette.modes, dark: darkSteps } }
}

export function generatePaletteForMode(
  inputHex: string,
  stepCount: number,
  backgrounds: { light: string; dark: string },
  existingPalettes: Palette[],
  mode: 'light' | 'dark',
  lRange: LightnessRange = DEFAULT_LIGHTNESS_RANGE,
  opts: GenOpts = {},
): Palette {
  const palette = generatePalette(inputHex, stepCount, backgrounds, existingPalettes, lRange, opts)
  if (mode === 'light') return palette

  return {
    ...generateDarkMode(palette, backgrounds, lRange, opts),
    activeMode: 'dark',
  }
}

export function regeneratePalette(
  palette: Palette,
  stepCount: number,
  backgrounds: { light: string; dark: string },
  lRange: LightnessRange = DEFAULT_LIGHTNESS_RANGE,
  opts: GenOpts = {},
): Palette {
  const n = stepColorCount(stepCount)
  const newLabels = computeStepLabels(n)

  function remapMode(currentSteps: PaletteStep[], mode: 'light' | 'dark'): PaletteStep[] {
    // isBase steps are placed by generateModeSteps at the correct new position;
    // snapping them separately would create a duplicate at two indices.
    const lockedSteps = currentSteps.filter((s) => s.locked && !s.isBase)

    const freshSteps = generateModeSteps(palette.baseHex, stepCount, backgrounds, mode, lRange, opts)
    const baseIndex = freshSteps.findIndex((step) => step.isBase)

    // Build candidates sorted by distance for one-to-one greedy matching. The
    // generated base is reserved: an old anchor must never replace it.
    const candidates: Array<{ dist: number; newIdx: number; locked: PaletteStep }> = []
    for (const locked of lockedSteps) {
      for (let i = 0; i < n; i++) {
        if (i === baseIndex) continue
        const oldPosition = locked.position ?? currentSteps.indexOf(locked) / Math.max(1, currentSteps.length - 1)
        const dist = Math.abs(oldPosition - i / (n - 1))
        candidates.push({ dist, newIdx: i, locked })
      }
    }
    candidates.sort((a, b) => a.dist - b.dist)

    const usedNewIdx = new Set<number>()
    const usedLocked = new Set<PaletteStep>()
    const assignments = new Map<number, PaletteStep>()

    for (const { newIdx, locked } of candidates) {
      if (!usedNewIdx.has(newIdx) && !usedLocked.has(locked)) {
        usedNewIdx.add(newIdx)
        usedLocked.add(locked)
        assignments.set(newIdx, locked)
      }
    }

    // Drop anchors whose lightness conflicts with their position relative to
    // the exact base. Such anchors cannot coexist with a monotonic ramp.
    const direction = mode === 'dark' ? 1 : -1
    const baseL = freshSteps[baseIndex]!.oklch.l
    const minGap = 0.001
    const compatible = new Map<number, PaletteStep>()
    let boundaryIndex = baseIndex
    let boundaryL = baseL
    for (const [index, locked] of [...assignments.entries()].filter(([index]) => index < baseIndex).sort((a, b) => b[0] - a[0])) {
      const [l] = hexToOklch(locked.hex)
      const followsBase = direction * (boundaryL - l) > minGap * (boundaryIndex - index)
      const followsEndpoint = index === 0
        || direction * (l - freshSteps[0]!.oklch.l) > minGap * index
      if (followsBase && followsEndpoint) {
        compatible.set(index, locked)
        boundaryIndex = index
        boundaryL = l
      }
    }
    boundaryIndex = baseIndex
    boundaryL = baseL
    for (const [index, locked] of [...assignments.entries()].filter(([index]) => index > baseIndex).sort((a, b) => a[0] - b[0])) {
      const [l] = hexToOklch(locked.hex)
      const followsBase = direction * (l - boundaryL) > minGap * (index - boundaryIndex)
      const followsEndpoint = index === n - 1
        || direction * (freshSteps[n - 1]!.oklch.l - l) > minGap * (n - 1 - index)
      if (followsBase && followsEndpoint) {
        compatible.set(index, locked)
        boundaryIndex = index
        boundaryL = l
      }
    }
    assignments.clear()
    for (const [index, locked] of compatible) assignments.set(index, locked)

    const knotMap = new Map<number, { index: number; freshL: number; targetL: number; dc: number; dh: number }>()
    const zeroKnot = (index: number) => {
      const fresh = freshSteps[index]!
      knotMap.set(index, { index, freshL: fresh.oklch.l, targetL: fresh.oklch.l, dc: 0, dh: 0 })
    }
    zeroKnot(0)
    zeroKnot(n - 1)
    for (const [index, locked] of assignments) {
      const fresh = freshSteps[index]!
      const [l, c, h] = hexToOklch(locked.hex)
      let dh = h - fresh.oklch.h
      if (dh > 180) dh -= 360
      if (dh < -180) dh += 360
      knotMap.set(index, { index, freshL: fresh.oklch.l, targetL: l, dc: c - fresh.oklch.c, dh })
    }
    // The base is an immutable zero-correction knot, even when an old locked
    // step previously occupied the same normalized position.
    zeroKnot(baseIndex)
    const correctionKnots = [...knotMap.values()].sort((a, b) => a.index - b.index)

    function correctedStep(step: PaletteStep, index: number): PaletteStep {
      if (step.isBase) return step
      if (assignments.has(index)) return step
      let left = correctionKnots[0]!
      let right = correctionKnots[correctionKnots.length - 1]!
      for (const knot of correctionKnots) {
        if (knot.index <= index) left = knot
        if (knot.index >= index) { right = knot; break }
      }
      const span = Math.max(1, right.index - left.index)
      const t = (index - left.index) / span
      const mix = (a: number, b: number) => a + (b - a) * t
      const freshLSpan = right.freshL - left.freshL
      const lightnessT = Math.abs(freshLSpan) < 1e-9
        ? t
        : (step.oklch.l - left.freshL) / freshLSpan
      const [l, c, h] = clampToGamut(
        left.targetL + lightnessT * (right.targetL - left.targetL),
        Math.max(0, step.oklch.c + mix(left.dc, right.dc)),
        (step.oklch.h + mix(left.dh, right.dh) + 360) % 360,
      )
      return makeStep(
        oklchToHex(l, c, h),
        step.label,
        step.isBase,
        false,
        backgrounds,
        step.position,
        step.id,
        curveValuesFromOklch(l, c, h, hexToOklch(palette.baseHex)[2]),
        { l, c, h },
      )
    }
    const curvedSteps = freshSteps.map(correctedStep)
    const preservedIds = new Map<number, string>()
    const usedOldIds = new Set([...assignments.values()].map((step) => step.id))
    const usedIndexes = new Set(assignments.keys())
    const idCandidates = currentSteps.flatMap((step, oldIndex) => {
      if (usedOldIds.has(step.id)) return []
      const oldPosition = step.position ?? oldIndex / Math.max(1, currentSteps.length - 1)
      return curvedSteps.map((freshStep, newIdx) => ({
        distance: Math.abs(oldPosition - freshStep.position),
        newIdx,
        step,
      }))
    }).sort((a, b) => a.distance - b.distance)
    for (const candidate of idCandidates) {
      if (usedOldIds.has(candidate.step.id) || usedIndexes.has(candidate.newIdx)) continue
      usedOldIds.add(candidate.step.id)
      usedIndexes.add(candidate.newIdx)
      preservedIds.set(candidate.newIdx, candidate.step.id)
    }
    return curvedSteps.map((freshStep, i) => {
      const locked = assignments.get(i)
      if (locked) {
        return makeStep(
          locked.hex,
          newLabels[i]!,
          false,
          true,
          backgrounds,
          freshStep.position,
          locked.id,
          locked.curveValues,
          locked.oklch,
        )
      }
      return { ...freshStep, id: preservedIds.get(i) ?? freshStep.id }
    })
  }

  const lightSteps = remapMode(palette.modes.light, 'light')
  const darkSteps = palette.modes.dark ? remapMode(palette.modes.dark, 'dark') : null

  return { ...palette, modes: { light: lightSteps, dark: darkSteps } }
}

export function autoUpdatePalette(
  palette: Palette,
  backgrounds: { light: string; dark: string },
  lRange: LightnessRange = DEFAULT_LIGHTNESS_RANGE,
  opts: GenOpts = {},
): Palette {
  const stepCount = palette.modes.light.length
  return regeneratePalette(palette, stepCount, backgrounds, lRange, opts)
}

export function recalcContrast(
  palette: Palette,
  backgrounds: { light: string; dark: string },
): Palette {
  function recalcSteps(steps: PaletteStep[]): PaletteStep[] {
    return steps.map((step) => ({
      ...step,
      contrast: {
        onLight: contrastRatio(step.hex, backgrounds.light),
        onDark: contrastRatio(step.hex, backgrounds.dark),
      },
    }))
  }
  return {
    ...palette,
    modes: {
      light: recalcSteps(palette.modes.light),
      dark: palette.modes.dark ? recalcSteps(palette.modes.dark) : null,
    },
  }
}

// ── Step label assignment ────────────────────────────────────────────────────

export function relabelPalette(palette: Palette, scale: LabelScale): Palette {
  const end = typeof scale === 'object' ? scale.end : scale === '50-100' ? 100 : 1000
  const span = end - LABEL_SCALE_START
  const presetSnap = scale === '50-1000' ? 50 : scale === '50-100' ? 5 : 1

  function relabelSteps(steps: PaletteStep[]): PaletteStep[] {
    const intervals = Math.max(1, steps.length - 1)
    const manual = typeof scale === 'object' ? scale.labels : undefined
    if (manual?.length === steps.length) {
      return steps.map((step, index) => ({ ...step, label: manual[index]! }))
    }

    if (manual) {
      // Sample the custom scale at the new column positions when the step count changes.
      const labels = steps.map((_, index) => {
        if (index === 0) return LABEL_SCALE_START
        if (index === intervals) return end
        const position = (index / intervals) * (manual.length - 1)
        const left = Math.floor(position)
        const start = manual[left]!
        return start + (manual[left + 1]! - start) * (position - left)
      })
      const rounded = labels.map((label, index) => index > 0 && index < intervals ? Number(label.toPrecision(15)) : label)
      const stepLabels = rounded.every((label, index) => index === 0 || label > rounded[index - 1]!) ? rounded : labels
      return steps.map((step, index) => ({ ...step, label: stepLabels[index]! }))
    }

    // Whole hundreds keep familiar labels such as 500 on the scale.
    if (scale === '50-1000' && steps.length <= 11) {
      return steps.map((step, index) => ({
        ...step,
        label: index === 0 ? LABEL_SCALE_START : Math.round((LABEL_SCALE_START + (index / intervals) * span) / 100) * 100,
      }))
    }

    // Use a finer grid when the requested range has too few preset slots.
    const snap = intervals <= span / presetSnap ? presetSnap : intervals <= span ? 1 : 0.001
    return steps.map((step, index) => {
      const offset = Math.round((index / intervals) * (span / snap)) * snap
      return { ...step, label: Number((LABEL_SCALE_START + offset).toFixed(snap < 1 ? 3 : 0)) }
    })
  }

  return {
    ...palette,
    modes: {
      light: relabelSteps(palette.modes.light),
      dark: palette.modes.dark ? relabelSteps(palette.modes.dark) : null,
    },
  }
}

export function relabelProject(project: Project, scale: LabelScale): Project {
  const palettes = project.palettes.map((palette) => relabelPalette(palette, scale))

  function relabelRef(ref: TokenRef | null, mode: 'light' | 'dark'): TokenRef | null {
    if (!ref) return ref
    const paletteIndex = project.palettes.findIndex((palette) => palette.id === ref.paletteId)
    if (paletteIndex < 0) return ref
    const previous = project.palettes[paletteIndex]!
    const steps = previous.modes[mode] ?? previous.modes.light
    const index = steps.findIndex((step) => ref.stepId ? step.id === ref.stepId : step.label === ref.stepLabel)
    const palette = palettes[paletteIndex]!
    const step = (palette.modes[mode] ?? palette.modes.light)[index]
    return step ? { ...ref, stepId: step.id, stepLabel: step.label } : ref
  }

  const theme = project.theme && {
    ...project.theme,
    groups: project.theme.groups.map((group) => ({
      ...group,
      tokens: group.tokens.map((token) => ({
        ...token,
        light: relabelRef(token.light, 'light'),
        dark: relabelRef(token.dark, 'dark'),
      })),
    })),
  }

  const customLabelScale = typeof scale === 'object'
    ? undefined
    : typeof project.labelScale === 'object' ? project.labelScale : project.customLabelScale
  return { ...project, labelScale: scale, customLabelScale, palettes, ...(theme && { theme }) }
}

// ── Legacy Tailwind label normalization (kept for internal use) ───────────────

const TAILWIND_LABELS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]

export function normalizeTailwindLabels(
  palette: Palette,
  backgrounds: { light: string; dark: string },
  lRange: LightnessRange = DEFAULT_LIGHTNESS_RANGE,
): Palette {
  const stepCount = TAILWIND_LABELS.length - 1 // 10 → generates 11 steps

  function normalizeMode(mode: 'light' | 'dark'): PaletteStep[] {
    const freshSteps = generateModeSteps(palette.baseHex, stepCount, backgrounds, mode, lRange)
    return freshSteps.map((step, i) => ({ ...step, label: TAILWIND_LABELS[i]! }))
  }

  return {
    ...palette,
    modes: {
      light: normalizeMode('light'),
      dark: palette.modes.dark ? normalizeMode('dark') : null,
    },
  }
}
