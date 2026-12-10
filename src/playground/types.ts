import type { ReactNode } from 'react'

export type Control =
  | { type: 'boolean'; default: boolean }
  | { type: 'text'; default: string }
  | { type: 'select'; options: readonly string[]; default: string }

export type Controls = Record<string, Control>

/** Maps each control to the value type it produces. */
export type ControlValues<C extends Controls> = {
  [K in keyof C]: C[K] extends { type: 'boolean' } ? boolean : string
}

export type PlaygroundGroup = 'Foundations' | 'Components'

export interface PlaygroundEntry<C extends Controls = Controls> {
  name: string
  /** Sidebar section. Defaults to 'Components'. */
  group?: PlaygroundGroup
  description?: string
  controls: C
  /** Live preview driven by the control values. */
  render: (values: ControlValues<C>) => ReactNode
  /** Optional static grid of every variant, shown under the live preview. */
  gallery?: () => ReactNode
}

/** Typed helper for `*.playground.tsx` files: `export default definePlayground({...})`. */
export function definePlayground<C extends Controls>(entry: PlaygroundEntry<C>): PlaygroundEntry<C> {
  return entry
}
