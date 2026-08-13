'use client';

/**
 * KernelX SQL → ER — Main application page.
 *
 * Layout: two-panel desktop (SQL editor | ER diagram),
 *         stacked on mobile (editor → diagram).
 *
 * Data flow:
 *   SqlEditor → parseSql() → DatabaseSchema → ErDiagram
 */

import { useCallback, useRef, useState } from 'react';

import { ErDiagram, type ErDiagramHandle } from '../components/ErDiagram';
import { SqlEditor } from '../components/SqlEditor';
import { DiagramToolbar } from '../components/DiagramToolbar';
import { ErrorDisplay } from '../components/ErrorDisplay';
import { DiagnosticsPanel } from '../components/DiagnosticsPanel';
import { parseSql } from '../lib/parser';
import { exportSvg, exportPng } from '../lib/export/svg';
import { DatabaseSchema, ParseError } from '../lib/schema/types';

// ---------------------------------------------------------------------------
// Diagram placeholder
// ---------------------------------------------------------------------------

function DiagramPlaceholder() {
  return (
    <div className="flex flex-col items-center justify-center w-full h-full gap-4 select-none pointer-events-none">
      {/* Diagram icon */}
      <svg
        width="64"
        height="64"
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="text-slate-700"
      >
        <rect
          x="2"
          y="2"
          width="24"
          height="18"
          rx="3"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <line
          x1="2"
          y1="9"
          x2="26"
          y2="9"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <rect
          x="38"
          y="2"
          width="24"
          height="18"
          rx="3"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <line
          x1="38"
          y1="9"
          x2="62"
          y2="9"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <rect
          x="20"
          y="44"
          width="24"
          height="18"
          rx="3"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        <line
          x1="20"
          y1="51"
          x2="44"
          y2="51"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        {/* Connectors */}
        <line
          x1="14"
          y1="20"
          x2="32"
          y2="44"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeDasharray="3 3"
        />
        <line
          x1="50"
          y1="20"
          x2="32"
          y2="44"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeDasharray="3 3"
        />
      </svg>

      <div className="flex flex-col items-center gap-1">
        <p className="text-sm font-mono font-medium text-slate-600">
          No diagram yet
        </p>
        <p className="text-xs font-mono text-slate-700">
          Paste SQL and click{' '}
          <span className="text-sky-600">Generate Diagram</span>
        </p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main page
// ---------------------------------------------------------------------------

export default function HomePage() {
  const [sql, setSql] = useState('');
  const [schema, setSchema] = useState<DatabaseSchema | null>(null);
  const [parseError, setParseError] = useState<ParseError | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isDiagnosticsOpen, setIsDiagnosticsOpen] = useState(false);

  const diagramRef = useRef<ErDiagramHandle>(null);

  // ---------------------------------------------------------------------------
  // Generate diagram
  // ---------------------------------------------------------------------------

  const handleGenerate = useCallback(() => {
    if (!sql.trim()) return;

    setIsGenerating(true);
    setParseError(null);

    // Defer to next tick so the button state updates immediately
    requestAnimationFrame(() => {
      try {
        const result = parseSql(sql);

        if (result.ok) {
          setSchema(result.schema);
          setParseError(null);
        } else {
          setSchema(null);
          setParseError(result.error);
        }
      } catch (e) {
        setSchema(null);
        setParseError({
          message: 'Unable to generate diagram.',
          suggestions: [
            'Check for unsupported SQL syntax.',
            'Ensure each CREATE TABLE statement has matching parentheses.',
            'Column definitions should follow: name TYPE [constraints].',
            'Try the Load Example button to see a working schema.',
          ],
          partial: false,
        });
      } finally {
        setIsGenerating(false);
      }
    });
  }, [sql]);

  // ---------------------------------------------------------------------------
  // Fit to screen
  // ---------------------------------------------------------------------------

  const handleFitView = useCallback(() => {
    diagramRef.current?.fitView();
  }, []);

  // ---------------------------------------------------------------------------
  // Export
  // ---------------------------------------------------------------------------

  const handleExportSvg = useCallback(async () => {
    const container = diagramRef.current?.getContainerElement();
    if (!container) return;

    setIsExporting(true);
    try {
      await exportSvg(container, { filename: 'kernelx-er-diagram' });
    } catch (e) {
      console.error('SVG export failed:', e);
    } finally {
      setIsExporting(false);
    }
  }, []);

  const handleExportPng = useCallback(async () => {
    const container = diagramRef.current?.getContainerElement();
    if (!container) return;

    setIsExporting(true);
    try {
      await exportPng(container, { filename: 'kernelx-er-diagram' });
    } catch (e) {
      console.error('PNG export failed:', e);
    } finally {
      setIsExporting(false);
    }
  }, []);

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  const hasDiagram = schema !== null && schema.tables.length > 0;

  return (
    <div className="flex flex-col h-screen bg-slate-950 text-slate-100 overflow-hidden">
      {/* ================================================================
          HEADER
          ================================================================ */}
      <header className="flex items-center justify-between px-5 py-3 border-b border-slate-800 bg-slate-900 shrink-0 z-10">
        {/* Brand */}
        <div className="flex items-center gap-3">
          <span className="text-base font-mono font-bold text-white tracking-tight">
            KernelX
          </span>
          <span className="text-slate-600 select-none">·</span>
          <span className="text-base font-mono text-slate-300 tracking-tight">
            SQL → ER
          </span>
        </div>

        {/* Privacy badge */}
        <div className="flex items-center gap-4">
          <div
            className="flex items-center gap-1.5 text-xs font-mono text-slate-500"
            title="Your SQL is processed entirely in your browser. Nothing is sent to any server."
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="text-emerald-500"
            >
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            </svg>
            <span className="hidden sm:inline">Your SQL stays in your browser</span>
            <span className="sm:hidden">Private</span>
          </div>
        </div>
      </header>

      {/* ================================================================
          MAIN — two-panel layout
          ================================================================ */}
      <main className="flex flex-col md:flex-row flex-1 overflow-hidden">

        {/* ---- LEFT PANEL: SQL Editor ---- */}
        <section
          className="flex flex-col md:w-[400px] lg:w-[440px] xl:w-[480px] shrink-0 border-b md:border-b-0 md:border-r border-slate-800 overflow-hidden"
          aria-label="SQL editor"
          style={{ minHeight: '220px' }}
        >
          <SqlEditor
            value={sql}
            onChange={setSql}
            onGenerate={handleGenerate}
            isGenerating={isGenerating}
          />
        </section>

        {/* ---- RIGHT PANEL: ER Diagram ---- */}
        <section
          className="flex flex-col flex-1 overflow-hidden min-h-0"
          aria-label="ER diagram"
        >
          {/* Diagram canvas */}
          <div className="flex-1 relative overflow-hidden">
            {/* Error overlay */}
            {parseError && !hasDiagram && (
              <div className="absolute inset-0 flex items-center justify-center p-8 z-10 pointer-events-none">
                <div className="pointer-events-auto w-full max-w-md">
                  <ErrorDisplay error={parseError} />
                </div>
              </div>
            )}

            {/* Placeholder when nothing has been generated */}
            {!hasDiagram && !parseError && (
              <DiagramPlaceholder />
            )}

            {/* The actual diagram — always mounted so fitView works */}
            <div
              className={`absolute inset-0 transition-opacity duration-300 ${
                hasDiagram ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            >
              <ErDiagram ref={diagramRef} schema={schema} />
            </div>

            {schema && (
              <DiagnosticsPanel
                schema={schema}
                isOpen={isDiagnosticsOpen}
                onClose={() => setIsDiagnosticsOpen(false)}
              />
            )}
          </div>

          {/* Diagram toolbar */}
          <DiagramToolbar
            onFitView={handleFitView}
            onExportSvg={handleExportSvg}
            onExportPng={handleExportPng}
            isExporting={isExporting}
            hasDiagram={hasDiagram}
            tableCount={schema?.tables.length ?? 0}
            warningCount={schema?.warnings.length ?? 0}
            onToggleDiagnostics={() => setIsDiagnosticsOpen(!isDiagnosticsOpen)}
            isDiagnosticsOpen={isDiagnosticsOpen}
          />
        </section>
      </main>
    </div>
  );
}
