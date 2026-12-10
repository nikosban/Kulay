import { useLayoutEffect, useRef, useState } from 'react'
import { definePlayground } from '../../playground/types'
import { cx } from '../cx'
import { FONT_FAMILIES, FONT_SIZES, FONT_WEIGHTS, TEXT_STYLES } from './typography'

/** Shows the rendered size / line height / weight of the element it measures. */
function useMetrics<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [metrics, setMetrics] = useState('')
  useLayoutEffect(() => {
    if (!ref.current) return
    const style = getComputedStyle(ref.current)
    const lineHeight = style.lineHeight === 'normal' ? 'normal' : style.lineHeight
    setMetrics(`${style.fontSize} / ${lineHeight} · ${style.fontWeight}`)
  }, [])
  return [ref, metrics] as const
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-8 last:mb-0">
      <h3 className="mb-3 text-[10px] font-semibold uppercase tracking-wide text-fg-placeholder">{title}</h3>
      {children}
    </section>
  )
}

function StyleRow({ name, className, usage, sample }: { name: string; className: string; usage: string; sample: string }) {
  const [ref, metrics] = useMetrics<HTMLParagraphElement>()
  return (
    <div className="grid grid-cols-[140px_1fr] gap-4 border-t border-bd-base py-3">
      <div>
        <div className="text-xs font-medium text-fg-base">{name}</div>
        <div className="text-[10px] text-fg-placeholder">{usage}</div>
        <div className="mt-1 font-mono text-[10px] text-fg-muted">{metrics}</div>
      </div>
      <div className="min-w-0">
        <p ref={ref} className={cx('truncate', className)}>{sample}</p>
        <code className="mt-1 block font-mono text-[10px] text-fg-placeholder">{className}</code>
      </div>
    </div>
  )
}

function SizeRow({ className, sample }: { className: string; sample: string }) {
  const [ref, metrics] = useMetrics<HTMLSpanElement>()
  return (
    <div className="flex items-baseline gap-4 border-t border-bd-base py-2">
      <code className="w-24 flex-shrink-0 font-mono text-[10px] text-fg-muted">{className}</code>
      <span className="w-36 flex-shrink-0 whitespace-nowrap font-mono text-[10px] text-fg-placeholder">{metrics}</span>
      <span ref={ref} className={cx('truncate text-fg-base', className)}>{sample}</span>
    </div>
  )
}

function TypographyPage({ sample, section }: { sample: string; section: string }) {
  const show = (s: string) => section === 'all' || section === s
  return (
    <div className="w-full">
      {show('styles') && (
        <Section title="Text styles">
          {TEXT_STYLES.map((s) => <StyleRow key={s.name} {...s} sample={s.name === 'Value' ? '#3B82F6 · oklch(0.62 0.19 260)' : s.name === 'Metric' ? '1,024' : sample} />)}
        </Section>
      )}
      {show('families') && (
        <Section title="Families">
          <div className="grid gap-3 sm:grid-cols-3">
            {FONT_FAMILIES.map((f) => (
              <div key={f.name} className="rounded-lg border border-bd-base p-4">
                <div className={cx('text-2xl text-fg-base', f.className)}>Aa 0123</div>
                <div className="mt-2 text-xs font-medium text-fg-base">{f.name}</div>
                <div className="text-[10px] text-fg-placeholder">{f.usage} · <code className="font-mono">{f.className}</code></div>
              </div>
            ))}
          </div>
        </Section>
      )}
      {show('sizes') && (
        <Section title="Size scale in use">
          {FONT_SIZES.map((size) => <SizeRow key={size} className={size} sample={sample} />)}
        </Section>
      )}
      {show('weights') && (
        <Section title="Weights">
          <div className="flex flex-wrap gap-6">
            {FONT_WEIGHTS.map((w) => (
              <div key={w.name}>
                <div className={cx('text-xl text-fg-base', w.className)}>{w.name}</div>
                <code className="font-mono text-[10px] text-fg-placeholder">{w.className}</code>
              </div>
            ))}
          </div>
        </Section>
      )}
    </div>
  )
}

export default definePlayground({
  name: 'Typography',
  group: 'Foundations',
  description: 'Text styles, font families, sizes and weights used in Kulay.',
  controls: {
    sample: { type: 'text', default: 'Perceptual palettes for design systems' },
    section: { type: 'select', options: ['all', 'styles', 'families', 'sizes', 'weights'], default: 'all' },
  },
  render: (v) => <TypographyPage sample={v.sample} section={v.section} />,
})
