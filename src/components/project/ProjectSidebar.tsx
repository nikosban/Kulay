import { useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { IconPlus, IconTrash, IconGripVertical } from '@tabler/icons-react'
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useProjectStore } from '../../store/useProjectStore'
import type { Palette } from '../../types/project'
import { getActiveSteps } from '../../types/project'
import { generatePaletteForMode, validateBasePosition, type GenOpts } from '../../lib/generatePalette'
import { generateDiverseColor } from '../../lib/randomColor'
import { sanitizeHex } from '../../lib/hexInput'
import { TokenEditor } from '../tokens/TokenEditor'
import { deriveMissingRoles } from '../../lib/tokenSuggest'
import { CurveLibrary } from './CurveLibrary'
import { applySavedCurve as applyCurvePreview } from '../../lib/savedCurves'

const PALETTE_LIMIT = 10

function SortablePaletteRow({
  palette,
  isSelected,
  isAffected,
  onSelect,
  onDelete,
}: {
  palette: Palette
  isSelected: boolean
  isAffected: boolean
  onSelect: () => void
  onDelete: (e: React.MouseEvent) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: palette.id })
  const steps = getActiveSteps(palette)

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 }}
      onClick={onSelect}
      role="button"
      tabIndex={0}
      aria-label={isAffected ? `${palette.name}, affected by shared curve edit` : palette.name}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onSelect() }}
      className={`group flex items-center gap-1 px-2 py-2 cursor-pointer transition-colors ${isAffected
        ? 'ring-2 ring-inset ring-bd-strong'
        : ''} ${
        isSelected
          ? 'bg-surface-neutral-subtle-active dark:bg-surface-neutral-subtle-active/80'
          : 'hover:bg-surface-neutral-subtle-active/60 dark:hover:bg-surface-neutral-subtle-active/40'
      }`}
    >
      {/* Drag handle */}
      <button
        {...attributes}
        {...listeners}
        onClick={(e) => e.stopPropagation()}
        tabIndex={-1}
        aria-label="Drag to reorder"
        className="flex-shrink-0 w-4 flex items-center justify-center text-fg-placeholder opacity-0 group-hover:opacity-100 cursor-grab active:cursor-grabbing transition-opacity touch-none"
      >
        <IconGripVertical size={12} stroke={1.75} />
      </button>

      <span className={`flex-1 min-w-0 truncate text-[12px] leading-none ${
        isSelected
          ? 'text-fg-base font-medium'
          : 'text-fg-subtle'
      }`}>
        {palette.name}
      </span>

      <div className="flex items-center gap-[2px] flex-shrink-0">
        {steps.map((step) => (
          <div
            key={step.label}
            className="w-[7px] h-[7px] rounded-full flex-shrink-0"
            style={{ backgroundColor: step.hex }}
          />
        ))}
      </div>

      <div className="w-0 overflow-hidden group-hover:w-6 transition-[width] duration-150 ease-in flex-shrink-0">
        <button
          onClick={onDelete}
          title="Delete palette"
          className="w-6 h-6 flex items-center justify-center rounded text-fg-placeholder hover:text-fg-danger hover:bg-surface-danger-subtle-rest transition-colors"
        >
          <IconTrash size={12} stroke={1.75} />
        </button>
      </div>
    </div>
  )
}

interface Props {
  onBack: () => void
  activeTab: 'colors' | 'tokens'
  onTabChange: (tab: 'colors' | 'tokens') => void
  selectedPaletteId: string | null
  onSelectPalette: (id: string | null) => void
  selectedCurveId: string | null
  onSelectCurve: (id: string) => void
}

export function ProjectSidebar({ onBack, activeTab, onTabChange, selectedPaletteId, onSelectPalette, selectedCurveId, onSelectCurve }: Props) {
  const activeProject = useProjectStore((s) => s.activeProject)
  const addPalette = useProjectStore((s) => s.addPalette)
  const reorderPalettes = useProjectStore((s) => s.reorderPalettes)
  const deletePalette = useProjectStore((s) => s.deletePalette)
  const undoDeletePalette = useProjectStore((s) => s.undoDeletePalette)
  const projectName = useProjectStore((s) => s.activeProject?.name ?? '')
  const updateProjectName = useProjectStore((s) => s.updateProjectName)
  const theme = useProjectStore((s) => s.activeProject?.theme ?? null)
  const missingRoles = useMemo(
    () => deriveMissingRoles(activeProject?.palettes ?? [], activeProject?.theme),
    [activeProject?.palettes, activeProject?.theme],
  )
  const suggestTokenTheme = useProjectStore((s) => s.suggestTokenTheme)
  const assignToken = useProjectStore((s) => s.assignToken)
  const assignRolePalette = useProjectStore((s) => s.assignRolePalette)
  const applySemanticPaletteProposal = useProjectStore((s) => s.applySemanticPaletteProposal)
  const curvePreview = useProjectStore((s) => s.curvePreview)
  const curvePreviewKind = useProjectStore((s) => s.curvePreviewKind)

  const [sidebarWidth, setSidebarWidth] = useState(240)
  const isResizing = useRef(false)

  function startResize(e: React.MouseEvent) {
    e.preventDefault()
    isResizing.current = true
    const startX = e.clientX
    const startW = sidebarWidth

    function onMove(ev: MouseEvent) {
      if (!isResizing.current) return
      setSidebarWidth(Math.min(480, Math.max(180, startW + ev.clientX - startX)))
    }
    function onUp() {
      isResizing.current = false
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mouseup', onUp)
    }
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
  }

  const [editingName, setEditingName] = useState(false)
  const [nameValue, setNameValue] = useState('')
  const prevName = useRef('')

  const [showAdder, setShowAdder] = useState(false)
  const [adderValue, setAdderValue] = useState('')
  const adderRef = useRef<HTMLInputElement>(null)

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }))

  if (!activeProject) return null

  const palettes = curvePreview
    ? activeProject.palettes.map((palette) => palette.curveBindings?.[curvePreview.type] === curvePreview.id
      ? applyCurvePreview(palette, curvePreview, activeProject.backgrounds)
      : palette)
    : activeProject.palettes
  const atLimit = palettes.length >= PALETTE_LIMIT

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const oldIndex = palettes.findIndex((p) => p.id === active.id)
    const newIndex = palettes.findIndex((p) => p.id === over.id)
    const reordered = arrayMove(palettes, oldIndex, newIndex)
    reorderPalettes(reordered.map((p) => p.id))
  }

  function commitAdd(hex: string) {
    const result = sanitizeHex(hex)
    if (!result) { toast.error('Enter a valid hex color.'); return }
    if (result.alphaStripped) toast.info('Alpha value removed. Kulay works with solid colors only.')
    const opts: GenOpts = {
      envelopeExponent: activeProject!.envelopeExponent,
      lightnessDistribution: activeProject!.lightnessDistribution,
    }
    const mode = activeProject!.previewMode
    const err = validateBasePosition(result.hex, activeProject!.stepCount, activeProject!.lightnessRange, opts, mode)
    if (err === 'too-light') { toast.error('Color is too light for this scale.'); return }
    if (err === 'too-dark')  { toast.error('Color is too dark for this scale.'); return }
    const palette = generatePaletteForMode(
      result.hex,
      activeProject!.stepCount,
      activeProject!.backgrounds,
      activeProject!.palettes,
      mode,
      activeProject!.lightnessRange,
      opts,
    )
    addPalette(palette)
    onSelectPalette(palette.id)
    setShowAdder(false)
    setAdderValue('')
  }

  function handleRandom() {
    if (atLimit) return
    const opts: GenOpts = {
      envelopeExponent: activeProject!.envelopeExponent,
      lightnessDistribution: activeProject!.lightnessDistribution,
    }
    const hex = generateDiverseColor({
      existingHexes: activeProject!.palettes.map((palette) => palette.baseHex),
      stepCount: activeProject!.stepCount,
      lightnessRange: activeProject!.lightnessRange,
      genOpts: opts,
      mode: activeProject!.previewMode,
    })
    if (!hex) { toast.error('Could not generate a valid random color. Try again.'); return }
    commitAdd(hex)
  }

  function openAdder() {
    if (atLimit) return
    setAdderValue('')
    setShowAdder(true)
    setTimeout(() => adderRef.current?.focus(), 0)
  }

  function closeAdder() {
    setShowAdder(false)
    setAdderValue('')
  }

  function handleDelete(e: React.MouseEvent, paletteId: string, paletteName: string) {
    e.stopPropagation()
    if (selectedPaletteId === paletteId) onSelectPalette(null)
    deletePalette(paletteId)
    // One shared id: a new deletion replaces the previous toast, whose Undo would no longer apply.
    toast(`${paletteName} deleted.`, {
      id: 'palette-deleted',
      duration: 10_000,
      action: { label: 'Undo', onClick: () => { undoDeletePalette(paletteId); toast.dismiss('palette-deleted') } },
    })
  }

  function startEditName() {
    prevName.current = projectName
    setNameValue(projectName)
    setEditingName(true)
  }

  function commitName() {
    const trimmed = nameValue.trim()
    if (!trimmed) setNameValue(prevName.current)
    else updateProjectName(trimmed.slice(0, 64))
    setEditingName(false)
  }

  return (
    <div
      className="relative flex-shrink-0 flex flex-col border-r border-bd-base bg-surface-sunken overflow-hidden"
      style={{ width: sidebarWidth }}
    >
      {/* Resize handle */}
      <div
        onMouseDown={startResize}
        className="absolute right-0 top-0 bottom-0 w-1 cursor-col-resize z-20 hover:bg-bd-strong/30 transition-colors"
      />

      {/* ── Nav ── */}
      <div className="flex flex-col gap-2 p-3 border-b border-bd-base flex-shrink-0">
        <button
          onClick={onBack}
          className="flex items-center gap-1 text-[11px] text-fg-placeholder hover:text-fg-subtle transition-colors w-fit"
        >
          ← Library
        </button>

        {editingName ? (
          <input
            autoFocus
            value={nameValue}
            maxLength={64}
            onChange={(e) => setNameValue(e.target.value)}
            onBlur={commitName}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
              if (e.key === 'Escape') { setNameValue(prevName.current); setEditingName(false) }
            }}
            className="text-[13px] font-semibold text-fg-base bg-transparent border-b border-bd-strong outline-none w-full"
          />
        ) : (
          <button
            onClick={startEditName}
            className="text-[13px] font-semibold text-fg-base hover:text-fg-muted dark:hover:text-fg-subtle transition-colors text-left truncate w-full"
            title="Click to rename"
          >
            {projectName}
          </button>
        )}
      </div>

      {/* ── Tab bar ── */}
      <div className="flex border-b border-bd-base flex-shrink-0">
        {(['colors', 'tokens'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => onTabChange(tab)}
            className={`flex-1 py-2 text-[11px] font-medium capitalize transition-colors ${
              activeTab === tab
                ? 'text-fg-base border-b-2 border-fg-base -mb-px'
                : 'text-fg-placeholder hover:text-fg-muted'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* ── Colors ── */}
      {activeTab === 'colors' && <div className="flex flex-col flex-1 overflow-hidden">

        <div className="flex-1 overflow-y-auto py-1">

          {/* All colors — deselects and shows the full grid */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => onSelectPalette(null)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') onSelectPalette(null) }}
            className={`flex items-center px-3 py-2 cursor-pointer transition-colors ${
              selectedPaletteId === null
                ? 'bg-surface-neutral-subtle-active dark:bg-surface-neutral-subtle-active/80'
                : 'hover:bg-surface-neutral-subtle-active/60 dark:hover:bg-surface-neutral-subtle-active/40'
            }`}
          >
            <span className={`text-[12px] leading-none ${
              selectedPaletteId === null
                ? 'text-fg-base font-medium'
                : 'text-fg-muted'
            }`}>
              All colors
            </span>
          </div>

          {palettes.length === 0 && !showAdder && (
            <p className="text-[11px] text-fg-placeholder px-3 py-2">
              No colors yet.
            </p>
          )}

          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={palettes.map((p) => p.id)} strategy={verticalListSortingStrategy}>
              {palettes.map((palette) => (
                <SortablePaletteRow
                  key={palette.id}
                  palette={palette}
                  isSelected={palette.id === selectedPaletteId}
                  isAffected={curvePreviewKind === 'drag' && palette.curveBindings?.[curvePreview?.type ?? 'lightness'] === curvePreview?.id}
                  onSelect={() => onSelectPalette(palette.id)}
                  onDelete={(e) => handleDelete(e, palette.id, palette.name)}
                />
              ))}
            </SortableContext>
          </DndContext>

          {/* Inline hex adder */}
          {showAdder && (
            <div className="px-2 py-1.5">
              <div className="flex items-center gap-1 rounded-md border border-bd-strong bg-surface-base px-2 h-8">
                <label
                  className="relative w-4 h-4 rounded-sm flex-shrink-0 overflow-hidden border border-bd-base cursor-pointer"
                  style={{ backgroundColor: sanitizeHex(adderValue)?.hex ?? '#808080' }}
                  title="Choose a color"
                >
                  <input
                    type="color"
                    value={sanitizeHex(adderValue)?.hex ?? '#808080'}
                    onChange={(e) => commitAdd(e.target.value)}
                    className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
                    aria-label="Choose a color"
                  />
                </label>
                <span className="text-[11px] text-fg-placeholder select-none">#</span>
                <input
                  ref={adderRef}
                  type="text"
                  placeholder="e.g. 3B82F6"
                  maxLength={8}
                  spellCheck={false}
                  value={adderValue}
                  onChange={(e) => setAdderValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitAdd(adderValue)
                    if (e.key === 'Escape') closeAdder()
                  }}
                  className="flex-1 min-w-0 text-[11px] font-mono text-fg-base bg-transparent outline-none placeholder:text-fg-placeholder"
                />
                <button
                  onMouseDown={(e) => { e.preventDefault(); handleRandom() }}
                  className="text-[10px] text-fg-muted hover:text-fg-base transition-colors flex-shrink-0"
                >
                  Random
                </button>
              </div>
            </div>
          )}

          {/* Add color row */}
          {!showAdder && (
            <button
              onClick={openAdder}
              disabled={atLimit}
              title={atLimit ? `Maximum of ${PALETTE_LIMIT} palettes reached` : undefined}
              className="flex items-center gap-1.5 w-full px-3 py-2 text-[12px] text-fg-placeholder hover:text-fg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              <IconPlus size={12} stroke={2} />
              Add color
            </button>
          )}

          {palettes.length > 0 && (
            <CurveLibrary
              palette={palettes.find((palette) => palette.id === selectedPaletteId) ?? palettes[0]!}
              selectedCurveId={selectedCurveId}
              onSelectCurve={onSelectCurve}
            />
          )}
        </div>
      </div>}

      {/* ── Tokens tab ── */}
      {activeTab === 'tokens' && (
        <TokenEditor
          project={activeProject}
          theme={theme}
          palettes={palettes}
          missingRoles={missingRoles}
          onSuggest={suggestTokenTheme}
          onAssign={(tokenId, mode, ref) => assignToken(tokenId, mode, ref)}
          onAssignRole={(role, paletteId) => assignRolePalette(role, paletteId)}
          onApplyProposal={applySemanticPaletteProposal}
        />
      )}

    </div>
  )
}
