'use client';

/**
 * DiagramToolbar — Controls for the ER diagram panel.
 *
 * Provides: Fit to screen, Reset, Export SVG, Export PNG.
 * Zoom In/Out are handled natively by React Flow's built-in Controls component.
 */

import { useCallback, useState } from 'react';

// ---------------------------------------------------------------------------
// Icon sub-components
// ---------------------------------------------------------------------------

function Icon({ path, ariaLabel }: { path: string; ariaLabel?: string }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  );
}

function FitIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="15 3 21 3 21 9" />
      <polyline points="9 21 3 21 3 15" />
      <line x1="21" y1="3" x2="14" y2="10" />
      <line x1="3" y1="21" x2="10" y2="14" />
    </svg>
  );
}

function ExportIcon() {
  return (
    <Icon
      path="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"
    />
  );
}

function DiagnosticsIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20v-6M6 20V10M18 20V4" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface DiagramToolbarProps {
  /** Called when user clicks Fit to Screen */
  onFitView: () => void;
  /** Called when user wants to export as SVG */
  onExportSvg: () => Promise<void>;
  /** Called when user wants to export as PNG */
  onExportPng: () => Promise<void>;
  /** Whether the export is in progress */
  isExporting?: boolean;
  /** Whether the diagram has content to interact with */
  hasDiagram?: boolean;
  /** Number of tables in the diagram */
  tableCount?: number;
  /** Number of warnings */
  warningCount?: number;
  /** Toggle diagnostics panel */
  onToggleDiagnostics: () => void;
  isDiagnosticsOpen: boolean;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function DiagramToolbar({
  onFitView,
  onExportSvg,
  onExportPng,
  isExporting = false,
  hasDiagram = false,
  tableCount = 0,
  warningCount = 0,
  onToggleDiagnostics,
  isDiagnosticsOpen,
}: DiagramToolbarProps) {
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  const handleExportSvg = useCallback(async () => {
    setExportMenuOpen(false);
    await onExportSvg();
  }, [onExportSvg]);

  const handleExportPng = useCallback(async () => {
    setExportMenuOpen(false);
    await onExportPng();
  }, [onExportPng]);

  return (
    <div className="flex items-center justify-between px-4 py-2.5 border-t border-slate-700 bg-slate-800/50 shrink-0">
      {/* Left: diagram info */}
      <div className="flex items-center gap-3">
        <span className="text-xs font-mono text-slate-400 uppercase tracking-widest">
          ER Diagram
        </span>
        {hasDiagram && tableCount > 0 && (
          <span className="text-xs font-mono text-slate-500">
            {tableCount} table{tableCount !== 1 ? 's' : ''}
          </span>
        )}
      </div>

      {/* Right: controls */}
      <div className="flex items-center gap-1.5">
        {/* Fit to screen */}
        <button
          type="button"
          onClick={onFitView}
          disabled={!hasDiagram}
          className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono text-slate-400 hover:text-slate-200 hover:bg-slate-700 rounded transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          aria-label="Fit diagram to screen"
          title="Fit to screen"
        >
          <FitIcon />
          <span>Fit</span>
        </button>

        {/* Diagnostics toggle */}
        <button
          type="button"
          onClick={onToggleDiagnostics}
          disabled={!hasDiagram}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono rounded transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
            isDiagnosticsOpen ? 'text-amber-400 bg-amber-500/10' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-700'
          }`}
          aria-label="Toggle diagnostics"
          title="Toggle Diagnostics"
        >
          <DiagnosticsIcon />
          <span>Diagnostics</span>
          {warningCount > 0 && (
            <span className="bg-amber-500 text-slate-900 px-1 py-0.5 rounded text-[9px] font-bold">
              {warningCount}
            </span>
          )}
        </button>

        {/* Divider */}
        <div className="w-px h-4 bg-slate-700 mx-0.5" aria-hidden="true" />

        {/* Export menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setExportMenuOpen((o) => !o)}
            onBlur={() => setTimeout(() => setExportMenuOpen(false), 150)}
            disabled={!hasDiagram || isExporting}
            className={`
              flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono rounded transition-colors
              ${
                !hasDiagram || isExporting
                  ? 'text-slate-500 cursor-not-allowed'
                  : 'text-sky-400 hover:text-sky-300 hover:bg-sky-500/10 border border-sky-500/30'
              }
            `}
            aria-label="Export diagram"
            aria-expanded={exportMenuOpen}
            aria-haspopup="menu"
          >
            {isExporting ? (
              <>
                <svg
                  className="animate-spin w-3.5 h-3.5"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                >
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  />
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                  />
                </svg>
                Exporting…
              </>
            ) : (
              <>
                <ExportIcon />
                Export
                <svg
                  width="10"
                  height="10"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M7 10l5 5 5-5z" />
                </svg>
              </>
            )}
          </button>

          {/* Dropdown menu */}
          {exportMenuOpen && (
            <div
              role="menu"
              aria-label="Export format options"
              className="absolute right-0 bottom-full mb-1 z-50 bg-slate-800 border border-slate-700 rounded-md shadow-xl overflow-hidden min-w-[140px]"
            >
              <button
                role="menuitem"
                type="button"
                onClick={handleExportSvg}
                className="w-full text-left px-4 py-2.5 text-xs font-mono text-slate-300 hover:bg-slate-700 hover:text-white transition-colors flex items-center gap-2"
              >
                <span className="text-sky-400 font-semibold">SVG</span>
                <span className="text-slate-500">Vector</span>
              </button>
              <button
                role="menuitem"
                type="button"
                onClick={handleExportPng}
                className="w-full text-left px-4 py-2.5 text-xs font-mono text-slate-300 hover:bg-slate-700 hover:text-white transition-colors flex items-center gap-2"
              >
                <span className="text-violet-400 font-semibold">PNG</span>
                <span className="text-slate-500">Raster @2x</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
