import { useLayoutEffect, useRef, useState } from 'react'
import { definePlayground } from '../../playground/types'
import { cx } from '../cx'
import { COLOR_TOKENS, channelsToHex, utilityFor } from './tokens'
import type { ColorToken, TokenGroup } from './tokens'

const GROUP_LABELS: Record<TokenGroup, string> = {
  surface: 'Surface',
  foreground: 'Foreground',
  border: 'Border',
}

/** One token rendered inside a light- or dark-scoped cell, with its resolved hex. */
function ThemeSwatch({ token, theme }: { token: ColorToken; theme: 'light' | 'dark' }) {
  const ref = useRef<HTMLDivElement>(null)
  const [hex, setHex] = useState('')
  useLayoutEffect(() => {
    if (ref.current) setHex(channelsToHex(getComputedStyle(ref.current).getPropertyValue(`--${token.name}`)))
  }, [token.name])

  const color = `rgb(var(--${token.name}))`
  return (
    <div ref={ref} className={cx(theme, 'flex items-center gap-2 rounded-lg bg-surface-page p-2')}>
      {token.group === 'surface' && (
        <span className="h-8 w-12 flex-shrink-0 rounded-md border border-bd-base" style={{ backgroundColor: color }} />
      )}
      {token.group === 'foreground' && (
        <span
          className="flex h-8 w-12 flex-shrink-0 items-center justify-center rounded-md border border-bd-base text-sm font-semibold"
          style={{
            color,
            backgroundColor: token.name === 'fg-inverted' ? 'rgb(var(--surface-neutral-strong-rest))' : 'rgb(var(--surface-base))',
          }}
        >
          Aa
        </span>
      )}
      {token.group === 'border' && (
        <span className="h-8 w-12 flex-shrink-0 rounded-md border-2 bg-surface-base" style={{ borderColor: color }} />
      )}
      <span className="font-mono text-[11px] text-fg-muted">{hex}</span>
    </div>
  )
}

function TokenRow({ token }: { token: ColorToken }) {
  const [copied, setCopied] = useState(false)
  const utility = utilityFor(token)
  async function copy() {
    try {
      await navigator.clipboard.writeText(utility)
      setCopied(true)
      setTimeout(() => setCopied(false), 1200)
    } catch { /* clipboard unavailable: nothing to do */ }
  }
  return (
    <tr className="border-t border-bd-base align-middle">
      <td className="py-2 pr-4">
        <div className="break-words text-sm font-medium text-fg-base">{token.name}</div>
        <div className="text-xs text-fg-muted">{token.description}</div>
        <code className="mt-0.5 block break-all font-mono text-[10px] text-fg-placeholder lg:hidden">{utility}</code>
      </td>
      <td className="hidden py-2 pr-4 lg:table-cell">
        <button
          type="button"
          onClick={copy}
          title="Copy class name"
          className="rounded px-1 font-mono text-[11px] text-fg-subtle hover:bg-surface-neutral-subtle-hover"
        >
          {copied ? 'Copied ✓' : utility}
        </button>
        <div className="px-1 font-mono text-[10px] text-fg-placeholder">--{token.name}</div>
      </td>
      <td className="py-2 pr-2"><ThemeSwatch token={token} theme="light" /></td>
      <td className="py-2"><ThemeSwatch token={token} theme="dark" /></td>
    </tr>
  )
}

function ColorsPage({ group }: { group: string }) {
  const groups = (Object.keys(GROUP_LABELS) as TokenGroup[]).filter((g) => group === 'all' || g === group)
  return (
    <div className="w-full">
      <p className="mb-4 text-xs text-fg-muted">
        Each class works in both themes: values swap under <code className="font-mono">.dark</code>. Click a class name to copy it.
      </p>
      {groups.map((g) => (
        <section key={g} className="mb-6 last:mb-0" aria-labelledby={`tokens-${g}`}>
          <h3 id={`tokens-${g}`} className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-fg-placeholder">{GROUP_LABELS[g]}</h3>
          <table className="w-full min-w-[420px] table-fixed border-collapse text-left">
            <colgroup>
              <col />
              <col className="hidden w-[260px] lg:table-column" />
              <col className="w-[140px]" />
              <col className="w-[140px]" />
            </colgroup>
            <thead>
              <tr className="text-[10px] text-fg-placeholder">
                <th className="pb-1 font-normal">Token</th>
                <th className="hidden pb-1 font-normal lg:table-cell">Class / variable</th>
                <th className="pb-1 font-normal">Light</th>
                <th className="pb-1 font-normal">Dark</th>
              </tr>
            </thead>
            <tbody>
              {COLOR_TOKENS.filter((t) => t.group === g).map((t) => <TokenRow key={t.name} token={t} />)}
            </tbody>
          </table>
        </section>
      ))}
    </div>
  )
}

export default definePlayground({
  name: 'Colors',
  group: 'Foundations',
  description: 'Semantic color tokens, shown in light and dark side by side.',
  controls: {
    group: { type: 'select', options: ['all', 'surface', 'foreground', 'border'], default: 'all' },
  },
  render: (v) => <ColorsPage group={v.group} />,
})
