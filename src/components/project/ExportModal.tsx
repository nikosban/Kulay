import { useState } from 'react'
import { Button, Modal, SegmentedControl } from '../../ui'
import { useProjectStore } from '../../store/useProjectStore'
import type { Palette } from '../../types/project'
import { exportProjectKulay, exportPaletteKulay, projectKulayJson, paletteKulayJson } from '../../lib/export/kulayJson'
import { exportProjectTailwind } from '../../lib/export/tailwindConfig'
import { exportProjectCss, exportProjectW3c } from '../../lib/export/tokenFiles'
import { buildCssVariables, buildTokenModel, buildW3cTokens } from '../../lib/export/designTokens'
import { exportPaletteSvg, exportProjectSvgZip, buildSvgRamp } from '../../lib/export/svgRamp'
import { projectToMarkdown, paletteToMarkdown } from '../../lib/export/markdown'

// ── Types ─────────────────────────────────────────────────────────────────────

type Tab = 'export' | 'copy'
const TABS = [
  { value: 'export', label: 'Export' },
  { value: 'copy', label: 'Copy' },
] as const satisfies readonly { value: Tab; label: string }[]
type ExportFormat = 'json' | 'css' | 'tailwind' | 'w3c' | 'svg'
type CopyFormat = 'json' | 'css' | 'w3c' | 'markdown' | 'svg'

const EXPORT_FORMATS: { id: ExportFormat; label: string; desc: string }[] = [
  { id: 'json',     label: 'Kulay JSON',      desc: 'Complete project, can be imported back into Kulay' },
  { id: 'css',      label: 'CSS Variables',    desc: 'Palettes and tokens, with a .dark block' },
  { id: 'tailwind', label: 'Tailwind Config',  desc: 'Config and CSS variables for light and dark' },
  { id: 'w3c',      label: 'Design Tokens',    desc: 'W3C token JSON for Figma and Style Dictionary' },
  { id: 'svg',      label: 'SVG Ramp',         desc: 'Horizontal color swatch strip' },
]

const COPY_FORMATS: { id: CopyFormat; label: string; desc: string }[] = [
  { id: 'json',     label: 'JSON',     desc: 'Kulay palette data as JSON' },
  { id: 'css',      label: 'CSS',      desc: 'CSS variables for light and dark' },
  { id: 'w3c',      label: 'Design Tokens', desc: 'W3C token JSON' },
  { id: 'markdown', label: 'Markdown', desc: 'Color table for docs or Notion' },
  { id: 'svg',      label: 'SVG',      desc: 'SVG ramp markup for embedding' },
]

// ── Props ─────────────────────────────────────────────────────────────────────

interface Props {
  scope: 'project' | 'palette'
  palette?: Palette
  onClose: () => void
}

// ── Component ─────────────────────────────────────────────────────────────────

export function ExportModal({ scope, palette, onClose }: Props) {
  const project = useProjectStore((s) => s.activeProject)
  const [tab, setTab] = useState<Tab>('export')
  const [exportFormat, setExportFormat] = useState<ExportFormat>('json')
  const [copyFormat, setCopyFormat] = useState<CopyFormat>('json')
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!project) return null

  const title = scope === 'palette' && palette ? palette.name : project.name

  // ── Export (download) ──────────────────────────────────────────────────────

  async function handleExport() {
    if (!project) return
    setLoading(true)
    setError(null)
    try {
      if (scope === 'project') {
        if (exportFormat === 'json')     exportProjectKulay(project)
        if (exportFormat === 'css')      exportProjectCss(project)
        if (exportFormat === 'tailwind') await exportProjectTailwind(project)
        if (exportFormat === 'w3c')      exportProjectW3c(project)
        if (exportFormat === 'svg')      await exportProjectSvgZip(project.name, project.palettes)
      } else if (palette) {
        const single = { ...project, name: palette.name, palettes: [palette], theme: undefined }
        if (exportFormat === 'json')     exportPaletteKulay(project, palette)
        if (exportFormat === 'css')      exportProjectCss(single)
        if (exportFormat === 'tailwind') await exportProjectTailwind(single)
        if (exportFormat === 'w3c')      exportProjectW3c(single)
        if (exportFormat === 'svg')      exportPaletteSvg(palette)
      }
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed')
    } finally {
      setLoading(false)
    }
  }

  // ── Copy (clipboard) ───────────────────────────────────────────────────────

  function buildCopyText(): string {
    if (!project) return ''
    if (copyFormat === 'json') {
      return scope === 'palette' && palette
        ? paletteKulayJson(project, palette)
        : projectKulayJson(project)
    }
    if (copyFormat === 'css' || copyFormat === 'w3c') {
      const model = buildTokenModel(scope === 'palette' && palette ? { palettes: [palette] } : project)
      return copyFormat === 'css' ? buildCssVariables(model) : buildW3cTokens(model)
    }
    if (copyFormat === 'markdown') {
      return scope === 'palette' && palette
        ? paletteToMarkdown(palette)
        : projectToMarkdown(project)
    }
    if (copyFormat === 'svg') {
      if (scope === 'palette' && palette) return buildSvgRamp(palette)
      return buildProjectSvgStack(project.palettes)
    }
    return ''
  }

  async function handleCopy() {
    const text = buildCopyText()
    if (!text) return
    setError(null)
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text)
      } else {
        const el = document.createElement('textarea')
        el.value = text
        el.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none'
        document.body.appendChild(el)
        el.focus()
        el.select()
        const ok = document.execCommand('copy')
        document.body.removeChild(el)
        if (!ok) throw new Error('execCommand failed')
      }
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setError('Clipboard access denied. Try allowing clipboard permissions for this site.')
    }
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <Modal title={title} size="sm" onClose={onClose}>
      <SegmentedControl
        aria-label="Mode"
        variant="strong"
        fullWidth
        options={TABS}
        value={tab}
        onChange={(t) => { setTab(t); setError(null) }}
      />

      {/* Format options */}
      <div className="mt-3 flex flex-col gap-1.5">
        {tab === 'export'
          ? EXPORT_FORMATS.map((f) => (
              <FormatOption
                key={f.id}
                label={f.label}
                desc={f.desc}
                selected={exportFormat === f.id}
                onSelect={() => setExportFormat(f.id)}
              />
            ))
          : COPY_FORMATS.map((f) => (
              <FormatOption
                key={f.id}
                label={f.label}
                desc={f.desc}
                selected={copyFormat === f.id}
                onSelect={() => setCopyFormat(f.id)}
              />
            ))
        }

        {error && (
          <p className="mt-1 text-xs text-fg-danger">{error}</p>
        )}

        <Button
          variant="primary"
          fullWidth
          className="mt-2"
          onClick={tab === 'export' ? handleExport : handleCopy}
          disabled={loading}
        >
          {tab === 'export'
            ? (loading ? 'Exporting…' : 'Download')
            : (copied ? 'Copied ✓' : 'Copy to clipboard')
          }
        </Button>
      </div>
    </Modal>
  )
}

// ── Format option row ─────────────────────────────────────────────────────────

function FormatOption({
  label, desc, selected, onSelect,
}: {
  label: string
  desc: string
  selected: boolean
  onSelect: () => void
}) {
  return (
    <label
      className={[
        'flex items-start gap-3 rounded-lg border p-3 cursor-pointer transition-colors',
        selected
          ? 'border-bd-primary bg-surface-neutral-subtle-hover'
          : 'border-bd-base hover:border-bd-hover',
      ].join(' ')}
    >
      <input
        type="radio"
        name="format"
        checked={selected}
        onChange={onSelect}
        className="mt-0.5 flex-shrink-0 accent-bd-primary"
      />
      <div className="min-w-0">
        <p className="text-sm font-medium text-fg-base leading-tight">{label}</p>
        <p className="text-xs text-fg-placeholder mt-0.5">{desc}</p>
      </div>
    </label>
  )
}

// ── Project SVG stack (all palettes in one SVG) ───────────────────────────────

function buildProjectSvgStack(palettes: Palette[]): string {
  if (palettes.length === 0) return ''
  const GAP = 8
  const TILE_W = 80
  const TILE_H = 120
  let y = 0
  const groups: string[] = []

  for (const p of palettes) {
    const svg = buildSvgRamp(p)
    const inner = svg.replace(/<svg[^>]*>/, '').replace('</svg>', '')
    groups.push(`<g transform="translate(0, ${y})">${inner}</g>`)
    y += TILE_H + GAP
  }

  const maxSteps = Math.max(...palettes.map((p) => p.modes.light.length))
  const totalW = TILE_W * maxSteps
  const totalH = y - GAP

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}">\n${groups.join('\n')}\n</svg>`
}
