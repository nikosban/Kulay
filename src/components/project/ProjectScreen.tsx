import { useRef, useState, useEffect } from "react";
import { IconArrowBackUp, IconArrowForwardUp, IconChevronLeft, IconChevronRight, IconLayoutGrid, IconTable } from "@tabler/icons-react";
import { useProjectStore } from "../../store/useProjectStore";
import { DEFAULT_LABEL_SCALE, LABEL_SCALE_PRESETS, getActiveSteps } from "../../types/project";
import type { Palette } from "../../types/project";
import { useTheme } from "../../contexts/ThemeContext";
import { useAutoSave } from "../../hooks/useAutoSave";
import { useBeforeUnload } from "../../hooks/useBeforeUnload";
import { ConfirmLeaveModal } from "../ui/ConfirmLeaveModal";
import { StepDetailPanel } from "./StepDetailPanel";
import { ExportModal } from "./ExportModal";
import { ThemeToggle } from "../ui/ThemeToggle";
import { ProjectSidebar } from "./ProjectSidebar";
import { CurveEditor } from "./CurveEditor";
import { IsolatedCurveEditor } from "./IsolatedCurveEditor";
import { CurveDetailPanel } from "./CurveDetailPanel";
import { StructuralChangePreviewModal } from "./StructuralChangePreviewModal";
import { TokenComponentsInspector, TokensView } from "../tokens/TokensView";
import type { ComponentType } from "../tokens/ComponentDetail";
import { relativeLuminance } from "../../lib/wcag";
import { sanitizeHex } from "../../lib/hexInput";
import { relabelPalette } from "../../lib/generatePalette";
import { applySavedCurve as applyCurvePreview, realizeCurvePreview } from "../../lib/savedCurves";
import { curveOverrideCount, linkedPalettesForCurve } from "../../lib/projectSelectors";
import { toast } from "sonner";
import { planProjectStepCount, type RemappingStrategy, type StructuralProjectPlan } from "../../lib/structuralChangePlanner";

const MIN_STEPS = 2;
const MAX_STEPS = 20;

// ── Compact background picker for the header ─────────────────────────────────

function CompactBgInput({ value, label, onCommit }: {
  value: string
  label: string
  onCommit: (hex: string) => void
}) {
  const [editing, setEditing] = useState(false);
  const [inputVal, setInputVal] = useState(value.slice(1));

  function commit(raw: string) {
    const result = sanitizeHex(raw);
    if (!result) { setEditing(false); setInputVal(value.slice(1)); return; }
    if (result.alphaStripped) toast.info("Alpha value removed. Kulay works with solid colors only.");
    setEditing(false);
    setInputVal(result.hex.slice(1));
    onCommit(result.hex);
  }

  return (
    <div className="flex items-center gap-1.5">
      <span className="text-[10px] text-fg-placeholder dark:text-fg-placeholder-dark select-none">{label}</span>
      <div
        className="relative w-4 h-4 rounded flex-shrink-0 overflow-hidden cursor-pointer border border-bd-base dark:border-bd-hover-dark"
        style={{ backgroundColor: value }}
      >
        <input
          type="color"
          value={value}
          onChange={(e) => onCommit(e.target.value)}
          className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
          title={label}
        />
      </div>
      <div className="flex items-center">
        <span className="text-[10px] text-fg-placeholder dark:text-fg-placeholder-dark select-none mr-0.5">#</span>
        <input
          type="text"
          className="w-14 text-[11px] font-mono text-fg-subtle dark:text-fg-subtle-dark bg-transparent outline-none"
          value={editing ? inputVal : value.slice(1).toUpperCase()}
          maxLength={8}
          spellCheck={false}
          onFocus={(e) => { setInputVal(value.slice(1)); setEditing(true); e.target.select(); }}
          onChange={(e) => setInputVal(e.target.value)}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") { setEditing(false); setInputVal(value.slice(1)); }
          }}
        />
      </div>
    </div>
  );
}

// ── Color table (expanded + collapsed) ───────────────────────────────────────

function EditableColumnLabel({ index, label, previous, next, onChange }: {
  index: number
  label: number
  previous: number
  next?: number
  onChange: (value: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const editing = draft !== null;
  const name = `Edit column ${index + 1} label`;

  useEffect(() => {
    if (!editing && restoreFocus.current) {
      buttonRef.current?.focus();
      restoreFocus.current = false;
    }
  }, [editing]);

  function finishEditing(keyboard: boolean, input: HTMLInputElement) {
    const value = Number(input.value);
    if (value > previous && value <= Number.MAX_SAFE_INTEGER && (next === undefined || value < next)) {
      if (value !== label) onChange(value);
    } else {
      const message = next === undefined ? `Enter a label greater than ${previous}.` : `Enter a label between ${previous} and ${next}.`;
      if (keyboard) {
        input.setCustomValidity(message);
        input.reportValidity();
        return;
      }
      toast.error(message);
    }
    restoreFocus.current = keyboard;
    setDraft(null);
  }

  if (!editing) {
    return (
      <button
        ref={buttonRef}
        type="button"
        aria-label={`${name} (currently ${label})`}
        className="w-full truncate rounded py-2 hover:bg-surface-neutral-subtle-hover hover:text-fg-base dark:hover:bg-surface-neutral-subtle-hover-dark dark:hover:text-fg-base-dark"
        onClick={() => setDraft(String(label))}
      >
        {label}
      </button>
    );
  }

  return (
    <input
      autoFocus
      aria-label={name}
      type="number"
      step="any"
      value={draft}
      className="w-full rounded border border-bd-base bg-surface-base py-[7px] text-center text-fg-base [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none dark:border-bd-base-dark dark:bg-surface-base-dark dark:text-fg-base-dark"
      onFocus={(event) => event.currentTarget.select()}
      onChange={(event) => {
        event.currentTarget.setCustomValidity("");
        setDraft(event.currentTarget.value);
      }}
      onBlur={(event) => finishEditing(false, event.currentTarget)}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          finishEditing(true, event.currentTarget);
        } else if (event.key === "Escape") {
          event.preventDefault();
          restoreFocus.current = true;
          setDraft(null);
        }
      }}
    />
  );
}

function ColorTable({ palettes, collapsed, onSelectPalette, onSelectAndOpenStep, onEditLabel, paletteRefs, highlightedPaletteIds }: {
  palettes: Palette[]
  collapsed: boolean
  onSelectPalette: (id: string) => void
  onSelectAndOpenStep: (paletteId: string, stepLabel: number) => void
  onEditLabel?: (labels: number[]) => void
  paletteRefs: React.MutableRefObject<Map<string, HTMLDivElement>>
  highlightedPaletteIds?: Set<string>
}) {
  const columnLabels = palettes[0] ? getActiveSteps(palettes[0]).map((s) => s.label) : [];
  const minWidth = `calc(9rem + ${columnLabels.length * 2.25}rem)`;

  function attachRef(el: HTMLDivElement | null, paletteId: string) {
    if (el) paletteRefs.current.set(paletteId, el);
    else paletteRefs.current.delete(paletteId);
  }

  // ── Collapsed: tight color strips ──────────────────────────────────────────
  if (collapsed) {
    return (
      <div className="flex-1 overflow-y-auto">
        {palettes.map((palette) => {
          const steps = getActiveSteps(palette);
          return (
            <div
              key={palette.id}
              ref={(el) => attachRef(el, palette.id)}
              className={`flex ${highlightedPaletteIds?.has(palette.id) ? 'ring-2 ring-inset ring-white/80' : ''}`}
              title={palette.name}
              aria-label={highlightedPaletteIds?.has(palette.id) ? `${palette.name}, affected by shared curve edit` : palette.name}
            >
              {steps.map((step) => (
                <div
                  key={step.label}
                  className="flex-1 cursor-pointer"
                  style={{ backgroundColor: step.hex, height: 28 }}
                  onClick={() => onSelectAndOpenStep(palette.id, step.label)}
                />
              ))}
            </div>
          );
        })}
      </div>
    );
  }

  // ── Expanded: table with name column + labelled step cells ─────────────────
  return (
    <div className="flex-1 overflow-auto">
      {/* Sticky header row */}
      <div className="flex sticky top-0 z-10 bg-surface-page dark:bg-surface-page-dark border-b border-bd-base dark:border-bd-base-dark" style={{ minWidth }}>
        <div className="w-36 flex-shrink-0" />
        {columnLabels.map((label, index) => (
          <div
            key={index}
            className="min-w-0 flex-1 text-center text-[10px] font-mono text-fg-placeholder dark:text-fg-placeholder-dark"
          >
            {onEditLabel && index > 0 ? (
              <EditableColumnLabel
                index={index}
                label={label}
                previous={columnLabels[index - 1]!}
                next={columnLabels[index + 1]}
                onChange={(value) => onEditLabel(columnLabels.map((current, position) => position === index ? value : current))}
              />
            ) : <span className="block truncate py-2 select-none">{label}</span>}
          </div>
        ))}
      </div>

      {/* Palette rows */}
      {palettes.map((palette) => {
        const steps = getActiveSteps(palette);
        return (
          <div
            key={palette.id}
            ref={(el) => attachRef(el, palette.id)}
            className={`flex items-stretch border-b border-bd-base dark:border-bd-base-dark group ${highlightedPaletteIds?.has(palette.id) ? 'ring-2 ring-inset ring-fg-base/30 dark:ring-fg-base-dark/40' : ''}`}
            style={{ minWidth }}
            aria-label={highlightedPaletteIds?.has(palette.id) ? `${palette.name}, affected by shared curve edit` : palette.name}
          >
            {/* Name cell */}
            <div
              className="w-36 flex-shrink-0 flex items-center px-4 cursor-pointer hover:bg-surface-neutral-subtle-hover dark:hover:bg-surface-neutral-subtle-hover-dark transition-colors"
              onClick={() => onSelectPalette(palette.id)}
            >
              <span className="text-[12px] font-medium text-fg-subtle dark:text-fg-subtle-dark truncate">
                {palette.name}
              </span>
            </div>

            {/* Step cells */}
            {steps.map((step) => {
              const lum = relativeLuminance(step.hex);
              const textColor = lum > 0.18 ? "#111111" : "#ffffff";
              return (
                <div
                  key={step.label}
                  className="min-w-0 flex-1 cursor-pointer relative flex items-end justify-center pb-1.5 group/cell"
                  style={{ backgroundColor: step.hex, height: 44 }}
                  onClick={() => onSelectAndOpenStep(palette.id, step.label)}
                >
                  <span
                    className="truncate text-[9px] font-mono select-none opacity-0 group-hover/cell:opacity-60 transition-opacity"
                    style={{ color: textColor }}
                  >
                    {step.hex.slice(1).toUpperCase()}
                  </span>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

// ── Main screen ───────────────────────────────────────────────────────────────

export function ProjectScreen() {
  const activeProject = useProjectStore((s) => s.activeProject);
  const isDirty = useProjectStore((s) => s.isDirty);
  const closeProject = useProjectStore((s) => s.closeProject);
  const saveNow = useProjectStore((s) => s.saveNow);
  const palettes = useProjectStore((s) => s.activeProject?.palettes ?? []);
  const savedCurves = useProjectStore((s) => s.activeProject?.savedCurves ?? []);
  const stepCount = useProjectStore((s) => s.activeProject?.stepCount ?? 10);
  const backgrounds = useProjectStore((s) => s.activeProject?.backgrounds);
  const previewMode = useProjectStore((s) => s.activeProject?.previewMode ?? 'light');
  const updateBackgrounds = useProjectStore((s) => s.updateBackgrounds);
  const applyStructuralPlan = useProjectStore((s) => s.applyStructuralPlan);
  const switchProjectPaletteMode = useProjectStore((s) => s.switchProjectPaletteMode);
  const labelScale = useProjectStore((s) => s.activeProject?.labelScale ?? DEFAULT_LABEL_SCALE);
  const setLabelScale = useProjectStore((s) => s.setLabelScale);
  const insertStep = useProjectStore((s) => s.insertStep);
  const updateCurveStep = useProjectStore((s) => s.updateCurveStep);
  const updateCurveStrategy = useProjectStore((s) => s.updateCurveStrategy);
  const clearCurveOverrides = useProjectStore((s) => s.clearCurveOverrides);
  const clearAllCurveOverrides = useProjectStore((s) => s.clearAllCurveOverrides);
  const updateSavedCurvePoint = useProjectStore((s) => s.updateSavedCurvePoint);
  const updateSavedCurveStrategy = useProjectStore((s) => s.updateSavedCurveStrategy);
  const previewSavedCurvePoint = useProjectStore((s) => s.previewSavedCurvePoint);
  const detachSavedCurve = useProjectStore((s) => s.detachSavedCurve);
  const curvePreview = useProjectStore((s) => s.curvePreview);
  const curvePreviewKind = useProjectStore((s) => s.curvePreviewKind);
  const curveHistoryPast = useProjectStore((s) => s.curveHistoryPast);
  const curveHistoryFuture = useProjectStore((s) => s.curveHistoryFuture);
  const previewCurveShapePreset = useProjectStore((s) => s.previewCurveShapePreset);
  const commitCurvePreview = useProjectStore((s) => s.commitCurvePreview);
  const cancelCurvePreview = useProjectStore((s) => s.cancelCurvePreview);
  const undoCurveEdit = useProjectStore((s) => s.undoCurveEdit);
  const redoCurveEdit = useProjectStore((s) => s.redoCurveEdit);

  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [structuralPlan, setStructuralPlan] = useState<StructuralProjectPlan | null>(null);
  const [activeTab, setActiveTab] = useState<'colors' | 'tokens'>('colors');
  const [tableCollapsed, setTableCollapsed] = useState(false);
  const [inspectorCollapsed, setInspectorCollapsed] = useState(false);
  const [openPanelKey, setOpenPanelKey] = useState<{ paletteId: string; stepLabel: number } | null>(null);
  const [selectedPaletteId, setSelectedPaletteId] = useState<string | null>(null);
  const [selectedCurveId, setSelectedCurveId] = useState<string | null>(null);
  const [selectedCurvePointId, setSelectedCurvePointId] = useState<string | null>(null);
  const [selectedTokenComponent, setSelectedTokenComponent] = useState<ComponentType | null>(null);

  const paletteRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  function handleOpenStep(paletteId: string, stepLabel: number | null) {
    setOpenPanelKey(stepLabel === null ? null : { paletteId, stepLabel });
    if (stepLabel !== null) setInspectorCollapsed(false);
  }

  function handleSelectPalette(id: string | null) {
    cancelCurvePreview();
    setSelectedCurveId(null);
    setSelectedCurvePointId(null);
    setSelectedPaletteId(id);
    setOpenPanelKey(null);
    if (id) {
      const el = paletteRefs.current.get(id);
      el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function handleSelectCurve(id: string) {
    cancelCurvePreview();
    setActiveTab('colors');
    setSelectedCurveId(id);
    setSelectedCurvePointId(null);
    setOpenPanelKey(null);
    setInspectorCollapsed(false);
  }

  function handleSelectAndOpenStep(paletteId: string, stepLabel: number) {
    setSelectedPaletteId(paletteId);
    setOpenPanelKey({ paletteId, stepLabel });
    const el = paletteRefs.current.get(paletteId);
    el?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function handleInsertStep(paletteId: string, leftStepId: string | null, rightStepId: string | null) {
    if (!selectedPalette) return
    const oldStepIds = new Set(getActiveSteps(selectedPalette).map((step) => step.id))
    insertStep(paletteId, leftStepId, rightStepId)
    const updated = useProjectStore.getState().activeProject?.palettes.find((p) => p.id === paletteId)
    if (!updated) return
    const newStep = getActiveSteps(updated).find((step) => !oldStepIds.has(step.id))
    if (newStep) handleOpenStep(paletteId, newStep.label)
  }

  const selectedPalette = selectedPaletteId
    ? (palettes.find((p) => p.id === selectedPaletteId) ?? null)
    : null;
  const selectedCurve = selectedCurveId
    ? (savedCurves.find((curve) => curve.id === selectedCurveId) ?? null)
    : null;
  const linkedReferencePalette = selectedCurve
    ? (selectedPalette?.curveBindings?.[selectedCurve.type] === selectedCurve.id
        ? selectedPalette
        : palettes.find((palette) => palette.curveBindings?.[selectedCurve.type] === selectedCurve.id) ?? null)
    : null;
  const referencePalette = linkedReferencePalette ?? selectedPalette ?? palettes[0] ?? null;
  const displayedCurve = selectedCurve && curvePreview?.id === selectedCurve.id ? curvePreview : selectedCurve;
  const displayedCurvePreview = displayedCurve && referencePalette && backgrounds
    ? realizeCurvePreview(referencePalette, displayedCurve, backgrounds)
    : null;
  const linkedPalettes = selectedCurve ? linkedPalettesForCurve(palettes, selectedCurve) : [];
  const selectedCurveOverrideCount = selectedCurve ? curveOverrideCount(palettes, selectedCurve) : 0;
  const previewPalettes = curvePreview && backgrounds
    ? palettes.map((palette) => palette.curveBindings?.[curvePreview.type] === curvePreview.id
      ? applyCurvePreview(palette, curvePreview, backgrounds)
      : palette)
    : palettes;
  const highlightedPaletteIds = new Set(
    curvePreviewKind === 'drag' ? linkedPalettes.map((palette) => palette.id) : [],
  );

  const openPalette = openPanelKey
    ? (palettes.find((p) => p.id === openPanelKey.paletteId) ?? null)
    : null;
  const openStep =
    openPalette && openPanelKey
      ? (getActiveSteps(openPalette).find((s) => s.label === openPanelKey.stepLabel) ?? null)
      : null;

  const { appearance, setAppearance } = useTheme();
  const swatchCount = stepCount;

  function previewStepCount(count: number, strategy: RemappingStrategy = 'semantic-position') {
    if (!activeProject) return;
    const result = planProjectStepCount(activeProject, count, strategy);
    if ('code' in result) {
      toast.error(result.message);
      return;
    }
    setStructuralPlan(result);
  }

  function commitStructuralPlan() {
    if (!structuralPlan) return;
    if (applyStructuralPlan(structuralPlan)) {
      setStructuralPlan(null);
      toast.success(`Updated project to ${structuralPlan.request.count} colors.`);
    } else {
      toast.error(useProjectStore.getState().lastDomainError?.message ?? 'Could not apply the structural update.');
      setStructuralPlan(null);
    }
  }

  useAutoSave();
  useBeforeUnload();

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'e' && palettes.length > 0) {
        e.preventDefault();
        setShowExport(true);
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [palettes.length]);

  useEffect(() => {
    function onCurveHistoryKeyDown(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'z') return;
      const target = event.target;
      if (target instanceof Element && target.matches('input, textarea, select, [contenteditable="true"]')) return;
      event.preventDefault();
      if (event.shiftKey) redoCurveEdit();
      else undoCurveEdit();
    }
    document.addEventListener('keydown', onCurveHistoryKeyDown);
    return () => document.removeEventListener('keydown', onCurveHistoryKeyDown);
  }, [redoCurveEdit, undoCurveEdit]);

  function handleBack() {
    if (isDirty) setShowLeaveModal(true);
    else closeProject();
  }

  return (
    <div className="h-screen flex overflow-hidden bg-surface-page dark:bg-surface-page-dark">

      {/* ── Left sidebar ── */}
      <ProjectSidebar
        onBack={handleBack}
        activeTab={activeTab}
        onTabChange={(tab) => { cancelCurvePreview(); setActiveTab(tab); }}
        selectedPaletteId={selectedPaletteId}
        onSelectPalette={(id) => { setActiveTab('colors'); handleSelectPalette(id); }}
        selectedCurveId={selectedCurveId}
        onSelectCurve={handleSelectCurve}
      />

      {/* ── Main area ── */}
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">

        {/* Content */}
        <div className="flex flex-1 overflow-hidden">
          {activeTab === 'tokens' && <TokensView selected={selectedTokenComponent} />}

          {/* ── Colors tab content ── */}
          {activeTab === 'colors' && displayedCurve ? (
            <IsolatedCurveEditor
              curve={displayedCurve}
              preview={displayedCurvePreview}
              selectedPointId={selectedCurvePointId}
              onSelectPoint={(pointId) => { setSelectedCurvePointId(pointId); setInspectorCollapsed(false); }}
              onPreviewPoint={(pointId, value) => previewSavedCurvePoint(displayedCurve.id, pointId, value)}
              onCommitPreview={commitCurvePreview}
              onCancelPreview={cancelCurvePreview}
              linkedPaletteCount={linkedPalettes.length}
              overrideCount={selectedCurveOverrideCount}
            />
          ) : activeTab === 'colors' && selectedPalette ? (
            <CurveEditor
              palette={selectedPalette}
              onUpdateCurveStep={updateCurveStep}
              onUpdateCurveStrategy={updateCurveStrategy}
              onClearOverrides={clearCurveOverrides}
              onClearAllOverrides={clearAllCurveOverrides}
              onSelectStep={(stepLabel) => handleOpenStep(selectedPalette.id, stepLabel)}
              onInsertStep={(leftStepId, rightStepId) => handleInsertStep(selectedPalette.id, leftStepId, rightStepId)}
            />
          ) : activeTab === 'colors' ? (
            /* ── All colors view ── */
            <main className="flex-1 overflow-hidden flex flex-col">

              {palettes.length === 0 ? (
                <div className="flex-1 flex items-center justify-center">
                  <p className="text-sm text-fg-placeholder dark:text-fg-placeholder-dark">
                    Add a color from the sidebar to get started.
                  </p>
                </div>
              ) : (
                <>
                  {/* Toolbar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b border-bd-base dark:border-bd-base-dark flex-shrink-0">

                    {/* Label scale selector */}
                    <div role="group" aria-label="Label scale" className="flex items-center rounded-md border border-bd-base dark:border-bd-base-dark overflow-hidden">
                      {LABEL_SCALE_PRESETS.map((scale) => (
                        <button
                          key={scale}
                          aria-pressed={labelScale === scale}
                          onClick={() => setLabelScale(scale)}
                          className={`px-2.5 h-7 text-[11px] font-mono transition-colors ${
                            labelScale === scale
                              ? "bg-surface-neutral-subtle-active dark:bg-surface-neutral-subtle-active-dark text-fg-base dark:text-fg-base-dark"
                              : "text-fg-placeholder dark:text-fg-placeholder-dark hover:text-fg-subtle dark:hover:text-fg-subtle-dark"
                          }`}
                        >
                          {scale.replace("-", "–")}
                        </button>
                      ))}
                      <button
                        aria-pressed={typeof labelScale === "object"}
                        title="Edit the column labels in the table"
                        onClick={() => {
                          setTableCollapsed(false);
                          if (typeof labelScale === "object") return;
                          const labels = getActiveSteps(relabelPalette(palettes[0]!, labelScale)).map((step) => step.label);
                          const end = labels[labels.length - 1];
                          setLabelScale(activeProject?.customLabelScale ?? (end && labels.length > 1
                            ? { end, labels }
                            : { end: labelScale === "50-100" ? 100 : 1000 }));
                        }}
                        className={`px-2.5 h-7 text-[11px] transition-colors ${
                          typeof labelScale === "object"
                            ? "bg-surface-neutral-subtle-active dark:bg-surface-neutral-subtle-active-dark text-fg-base dark:text-fg-base-dark"
                            : "text-fg-placeholder dark:text-fg-placeholder-dark hover:text-fg-subtle dark:hover:text-fg-subtle-dark"
                        }`}
                      >
                        Custom
                      </button>
                    </div>

                    {/* View toggle */}
                    <div className="flex items-center rounded-md border border-bd-base dark:border-bd-base-dark overflow-hidden">
                      <button
                        onClick={() => setTableCollapsed(false)}
                        title="Expanded"
                        className={`w-7 h-7 flex items-center justify-center transition-colors ${
                          !tableCollapsed
                            ? "bg-surface-neutral-subtle-active dark:bg-surface-neutral-subtle-active-dark text-fg-base dark:text-fg-base-dark"
                            : "text-fg-placeholder dark:text-fg-placeholder-dark hover:text-fg-subtle dark:hover:text-fg-subtle-dark"
                        }`}
                      >
                        <IconTable size={13} stroke={1.75} />
                      </button>
                      <button
                        onClick={() => setTableCollapsed(true)}
                        title="Collapsed"
                        className={`w-7 h-7 flex items-center justify-center transition-colors ${
                          tableCollapsed
                            ? "bg-surface-neutral-subtle-active dark:bg-surface-neutral-subtle-active-dark text-fg-base dark:text-fg-base-dark"
                            : "text-fg-placeholder dark:text-fg-placeholder-dark hover:text-fg-subtle dark:hover:text-fg-subtle-dark"
                        }`}
                      >
                        <IconLayoutGrid size={13} stroke={1.75} />
                      </button>
                    </div>

                  </div>

                  <ColorTable
                    palettes={previewPalettes}
                    collapsed={tableCollapsed}
                    onSelectPalette={handleSelectPalette}
                    onSelectAndOpenStep={handleSelectAndOpenStep}
                    onEditLabel={typeof labelScale === "object"
                      ? (labels) => setLabelScale({ end: labels[labels.length - 1]!, labels })
                      : undefined}
                    paletteRefs={paletteRefs}
                    highlightedPaletteIds={highlightedPaletteIds}
                  />
                </>
              )}
            </main>
          ) : null}

        </div>
      </div>

      {/* ── Persistent right inspector ── */}
      {inspectorCollapsed ? (
        <aside className="w-9 flex-shrink-0 border-l border-bd-base dark:border-bd-base-dark bg-surface-sunken dark:bg-surface-sunken-dark flex flex-col items-center">
          <button
            type="button"
            onClick={() => setInspectorCollapsed(false)}
            title="Expand inspector"
            aria-label="Expand inspector"
            className="mt-2 w-7 h-7 flex items-center justify-center rounded text-fg-placeholder dark:text-fg-placeholder-dark hover:text-fg-subtle dark:hover:text-fg-subtle-dark hover:bg-surface-neutral-subtle-active dark:hover:bg-surface-neutral-subtle-active-dark transition-colors"
          >
            <IconChevronLeft size={14} stroke={1.75} />
          </button>
        </aside>
      ) : activeTab === 'tokens' ? (
        <aside className="flex w-[300px] flex-shrink-0 flex-col overflow-hidden border-l border-bd-base bg-surface-sunken dark:border-bd-base-dark dark:bg-surface-sunken-dark">
          <div className="flex items-center gap-2 border-b border-bd-base px-3 py-2.5 dark:border-bd-base-dark">
            <span className="flex-1 text-[13px] font-semibold text-fg-base dark:text-fg-base-dark">Components</span>
            <button
              type="button"
              onClick={() => setInspectorCollapsed(true)}
              title="Collapse inspector"
              aria-label="Collapse inspector"
              className="flex h-7 w-7 items-center justify-center rounded text-fg-placeholder transition-colors hover:bg-surface-neutral-subtle-active hover:text-fg-subtle dark:text-fg-placeholder-dark dark:hover:bg-surface-neutral-subtle-active-dark dark:hover:text-fg-subtle-dark"
            >
              <IconChevronRight size={14} stroke={1.75} />
            </button>
          </div>
          <TokenComponentsInspector selected={selectedTokenComponent} onSelect={setSelectedTokenComponent} />
        </aside>
      ) : activeTab === 'colors' && displayedCurve && selectedCurve ? (
        <CurveDetailPanel
          curve={displayedCurve}
          samples={displayedCurvePreview?.samples ?? []}
          palettes={palettes}
          selectedPointId={selectedCurvePointId}
          onSelectPoint={setSelectedCurvePointId}
          onUpdatePoint={(pointId, value) => updateSavedCurvePoint(selectedCurve.id, pointId, value)}
          onUpdateStrategy={(strategy) => updateSavedCurveStrategy(selectedCurve.id, strategy)}
          onPreviewPreset={(preset) => previewCurveShapePreset(selectedCurve.id, preset)}
          previewing={curvePreviewKind === 'preset' && curvePreview?.id === selectedCurve.id}
          onCommitPreview={commitCurvePreview}
          onCancelPreview={cancelCurvePreview}
          onDetach={(paletteId) => detachSavedCurve(paletteId, selectedCurve.type)}
          onClose={() => setInspectorCollapsed(true)}
        />
      ) : activeTab === 'colors' && openStep && openPalette ? (
        <StepDetailPanel
          palette={openPalette}
          step={openStep}
          onClose={() => setInspectorCollapsed(true)}
        />
      ) : (
        <aside className="w-[300px] flex-shrink-0 border-l border-bd-base dark:border-bd-base-dark bg-surface-sunken dark:bg-surface-sunken-dark flex flex-col overflow-y-auto">
          <div className="flex items-center gap-2 px-3 py-2.5 border-b border-bd-base dark:border-bd-base-dark">
            <span className="flex-1 text-[13px] font-semibold text-fg-base dark:text-fg-base-dark">
              Inspector
            </span>
            <button
              type="button"
              onClick={() => setInspectorCollapsed(true)}
              title="Collapse inspector"
              aria-label="Collapse inspector"
              className="w-7 h-7 flex items-center justify-center rounded text-fg-placeholder dark:text-fg-placeholder-dark hover:text-fg-subtle dark:hover:text-fg-subtle-dark hover:bg-surface-neutral-subtle-active dark:hover:bg-surface-neutral-subtle-active-dark transition-colors"
            >
              <IconChevronRight size={14} stroke={1.75} />
            </button>
          </div>
          <div className="flex-1 flex items-center justify-center px-6 text-center">
            <p className="text-[11px] leading-relaxed text-fg-placeholder dark:text-fg-placeholder-dark">
              {selectedPalette
                  ? 'Select a curve point or color step to inspect and edit it.'
                  : 'Select a color or saved curve to begin editing.'}
            </p>
          </div>
        </aside>
      )}

      {/* ── Floating toolbar ── */}
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 p-2 rounded-2xl border border-bd-base dark:border-bd-base-dark bg-surface-base dark:bg-surface-base-dark shadow-lg shadow-black/10 dark:shadow-black/40">

        {palettes.length > 0 && backgrounds && (
          <>
            <div className="flex items-center rounded-lg border border-bd-base dark:border-bd-base-dark h-7 px-2">
              <CompactBgInput
                value={previewMode === 'dark' ? backgrounds.dark : backgrounds.light}
                label={previewMode === 'dark' ? "Dark bg" : "Light bg"}
                onCommit={(hex) => updateBackgrounds(previewMode === 'dark'
                  ? { ...backgrounds, dark: hex }
                  : { ...backgrounds, light: hex }
                )}
              />
            </div>
            <div className="w-px h-4 bg-bd-base dark:bg-bd-base-dark flex-shrink-0" />
          </>
        )}

        <div role="group" aria-label="History" className="flex items-center">
          {([
            ['Undo', IconArrowBackUp, undoCurveEdit, curveHistoryPast.length === 0, '⌘Z'],
            ['Redo', IconArrowForwardUp, redoCurveEdit, curveHistoryFuture.length === 0, '⇧⌘Z'],
          ] as const).map(([label, Icon, onClick, disabled, shortcut]) => (
            <button
              key={label}
              type="button"
              onClick={onClick}
              disabled={disabled}
              title={`${label} (${shortcut})`}
              aria-label={label}
              className="w-7 h-7 flex items-center justify-center rounded text-fg-placeholder dark:text-fg-placeholder-dark hover:text-fg-subtle dark:hover:text-fg-base-dark hover:bg-surface-neutral-subtle-hover dark:hover:bg-surface-neutral-subtle-hover-dark disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              <Icon size={14} stroke={1.75} />
            </button>
          ))}
        </div>
        <div className="w-px h-4 bg-bd-base dark:bg-bd-base-dark flex-shrink-0" />

        {palettes.length > 0 && (
          <>
            <div className="flex items-center rounded-lg border border-bd-base dark:border-bd-base-dark overflow-hidden">
              <button
                onClick={() => previewStepCount(stepCount - 1)}
                disabled={stepCount <= MIN_STEPS}
                className="w-7 h-7 flex items-center justify-center text-fg-placeholder dark:text-fg-placeholder-dark hover:text-fg-subtle dark:hover:text-fg-base-dark hover:bg-surface-neutral-subtle-hover dark:hover:bg-surface-neutral-subtle-hover-dark disabled:opacity-30 disabled:cursor-not-allowed text-sm transition-colors"
              >−</button>
              <div className="w-px h-4 bg-bd-base dark:bg-bd-base-dark flex-shrink-0" />
              <span className="text-xs text-fg-muted dark:text-fg-muted-dark w-9 text-center tabular-nums select-none">
                {swatchCount}
              </span>
              <div className="w-px h-4 bg-bd-base dark:bg-bd-base-dark flex-shrink-0" />
              <button
                onClick={() => previewStepCount(stepCount + 1)}
                disabled={stepCount >= MAX_STEPS}
                className="w-7 h-7 flex items-center justify-center text-fg-placeholder dark:text-fg-placeholder-dark hover:text-fg-subtle dark:hover:text-fg-base-dark hover:bg-surface-neutral-subtle-hover dark:hover:bg-surface-neutral-subtle-hover-dark disabled:opacity-30 disabled:cursor-not-allowed text-sm transition-colors"
              >+</button>
            </div>
            <div className="w-px h-4 bg-bd-base dark:bg-bd-base-dark flex-shrink-0" />
          </>
        )}

        <div role="group" aria-label="System preview mode" className="flex items-center rounded-lg border border-bd-base dark:border-bd-base-dark overflow-hidden">
          <span className="px-2 text-[10px] text-fg-placeholder dark:text-fg-placeholder-dark select-none">Mode</span>
          {(['light', 'dark'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => switchProjectPaletteMode(mode)}
              aria-pressed={previewMode === mode}
              className={`h-7 px-2 text-[10px] capitalize transition-colors ${
                previewMode === mode
                  ? 'bg-surface-neutral-subtle-active dark:bg-surface-neutral-subtle-active-dark text-fg-base dark:text-fg-base-dark'
                  : 'text-fg-placeholder dark:text-fg-placeholder-dark hover:text-fg-subtle dark:hover:text-fg-subtle-dark'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
        <div className="w-px h-4 bg-bd-base dark:bg-bd-base-dark flex-shrink-0" />

        <ThemeToggle appearance={appearance} onChange={setAppearance} />

        {palettes.length > 0 && (
          <>
            <div className="w-px h-4 bg-bd-base dark:bg-bd-base-dark flex-shrink-0" />
            <button
              onClick={() => setShowExport(true)}
              className="text-sm font-medium px-3 py-1 rounded-lg bg-surface-neutral-strong-rest dark:bg-surface-neutral-strong-rest-dark text-fg-inverted dark:text-fg-inverted-dark hover:bg-surface-neutral-strong-hover dark:hover:bg-surface-neutral-strong-hover-dark transition-colors"
            >
              Export
            </button>
          </>
        )}
      </div>

      {showLeaveModal && (
        <ConfirmLeaveModal
          onSave={() => { saveNow(); setShowLeaveModal(false); closeProject(); }}
          onDiscard={() => { setShowLeaveModal(false); closeProject(); }}
          onCancel={() => setShowLeaveModal(false)}
        />
      )}
      {showExport && (
        <ExportModal scope="project" onClose={() => setShowExport(false)} />
      )}
      {structuralPlan && (
        <StructuralChangePreviewModal
          plan={structuralPlan}
          previousCount={stepCount}
          onApply={commitStructuralPlan}
          onCancel={() => setStructuralPlan(null)}
          onStrategyChange={(strategy) => previewStepCount(structuralPlan.request.count, strategy)}
        />
      )}
    </div>
  );
}
