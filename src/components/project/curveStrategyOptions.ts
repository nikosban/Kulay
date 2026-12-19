import type { CurveConstraintStrategy } from '../../types/project'

export const CURVE_STRATEGY_OPTIONS = [
  { value: 'free', label: 'Free' },
  { value: 'monotonic', label: 'Monotonic' },
  { value: 'smooth', label: 'Smooth' },
  { value: 'anchored', label: 'Anchored' },
] as const satisfies readonly { value: CurveConstraintStrategy; label: string }[]
