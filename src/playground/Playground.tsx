import { useEffect, useMemo, useState } from 'react'
import { useTheme } from '../contexts/ThemeContext'
import type { AppearanceMode } from '../contexts/ThemeContext'
import { SegmentedControl, Select, TextInput, cx } from '../ui'
import type { Control, Controls, PlaygroundEntry, PlaygroundGroup } from './types'

/** Control values as the shell stores them; each entry's render narrows them. */
type Values = Record<string, string | boolean>

const modules = import.meta.glob<{ default: PlaygroundEntry }>('../ui/**/*.playground.tsx', { eager: true })
const GROUPS: PlaygroundGroup[] = ['Foundations', 'Components']
const groupOf = (entry: PlaygroundEntry): PlaygroundGroup => entry.group ?? 'Components'
const entries = Object.values(modules)
  .map((module) => module.default)
  .sort((a, b) => GROUPS.indexOf(groupOf(a)) - GROUPS.indexOf(groupOf(b)) || a.name.localeCompare(b.name))

const APPEARANCE = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
] as const

function defaults(controls: Controls): Values {
  return Object.fromEntries(Object.entries(controls).map(([key, control]) => [key, control.default]))
}

function currentName(): string {
  const hash = decodeURIComponent(window.location.hash.slice(1))
  return entries.some((entry) => entry.name === hash) ? hash : entries[0]?.name ?? ''
}

export function Playground() {
  const { appearance, setAppearance } = useTheme()
  const [name, setName] = useState(currentName)
  const entry = entries.find((e) => e.name === name)

  useEffect(() => {
    const onHash = () => setName(currentName())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  return (
    <div className="flex h-screen text-fg-base">
      <nav aria-label="Playground" className="w-40 flex-shrink-0 overflow-y-auto border-r md:w-52 border-bd-base bg-surface-sunken p-3">
        <h1 className="mb-4 px-2 text-sm font-semibold text-fg-base">Kulay UI</h1>
        {GROUPS.map((group) => {
          const items = entries.filter((e) => groupOf(e) === group)
          if (items.length === 0) return null
          return (
            <div key={group} className="mb-4">
              <h2 className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-wide text-fg-placeholder">{group}</h2>
              <ul className="flex flex-col gap-0.5">
                {items.map((e) => (
                  <li key={e.name}>
                    <a
                      href={`#${encodeURIComponent(e.name)}`}
                      aria-current={e.name === name ? 'page' : undefined}
                      className={cx(
                        'block rounded-md px-2 py-1.5 text-sm transition-colors',
                        e.name === name ? 'bg-surface-neutral-subtle-active text-fg-base' : 'text-fg-muted hover:bg-surface-neutral-subtle-hover hover:text-fg-base',
                      )}
                    >
                      {e.name}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </nav>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-bd-base bg-surface-base px-6 py-3">
          <div>
            <h2 className="text-sm font-semibold">{entry?.name ?? 'No components found'}</h2>
            {entry?.description && <p className="mt-0.5 text-xs text-fg-muted">{entry.description}</p>}
          </div>
          <SegmentedControl
            aria-label="Appearance"
            prefix="Appearance"
            options={APPEARANCE}
            value={appearance}
            onChange={(value: AppearanceMode) => setAppearance(value)}
          />
        </header>
        {entry && <EntryView key={entry.name} entry={entry} />}
      </div>
    </div>
  )
}

function EntryView({ entry }: { entry: PlaygroundEntry }) {
  const initial = useMemo(() => defaults(entry.controls), [entry])
  const [values, setValues] = useState<Values>(initial)
  const set = (key: string, value: string | boolean) => setValues((prev) => ({ ...prev, [key]: value }))

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden">
      <main className="min-w-0 flex-1 p-6 lg:overflow-y-auto">
        <section aria-label="Preview" className="flex min-h-48 items-center justify-center overflow-x-auto rounded-xl border border-bd-base bg-surface-base p-8">
          {entry.render(values as Parameters<PlaygroundEntry['render']>[0])}
        </section>
        {entry.gallery && (
          <section aria-label="All variants" className="mt-6">
            <h3 className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-fg-placeholder">All variants</h3>
            <div className="overflow-x-auto rounded-xl border border-bd-base bg-surface-base p-6">{entry.gallery()}</div>
          </section>
        )}
      </main>

      <aside aria-label="Controls" className="flex-shrink-0 border-t border-bd-base bg-surface-sunken p-4 lg:w-64 lg:overflow-y-auto lg:border-l lg:border-t-0">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-[10px] font-semibold uppercase tracking-wide text-fg-placeholder">Props</h3>
          <button type="button" onClick={() => setValues(initial)} className="text-[10px] text-fg-muted hover:text-fg-base">Reset</button>
        </div>
        <div className="flex flex-col gap-3">
          {Object.entries(entry.controls).map(([key, control]) => (
            <ControlField key={key} name={key} control={control} value={values[key]!} onChange={(value) => set(key, value)} />
          ))}
        </div>
      </aside>
    </div>
  )
}

function ControlField({ name, control, value, onChange }: {
  name: string
  control: Control
  value: string | boolean
  onChange: (value: string | boolean) => void
}) {
  if (control.type === 'boolean') {
    return (
      <label className="flex items-center justify-between gap-2 text-xs text-fg-subtle">
        {name}
        <input type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} className="accent-bd-primary" />
      </label>
    )
  }
  if (control.type === 'select') {
    return (
      <Select
        size="sm"
        label={name}
        value={String(value)}
        onChange={(e) => onChange(e.target.value)}
        options={control.options.map((option) => ({ value: option, label: option }))}
      />
    )
  }
  return <TextInput size="sm" label={name} value={String(value)} onChange={(e) => onChange(e.target.value)} />
}
