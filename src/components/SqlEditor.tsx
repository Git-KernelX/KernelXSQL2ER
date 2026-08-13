'use client';

/**
 * SqlEditor — CodeMirror-based SQL input panel for KernelX SQL → ER.
 *
 * Features:
 *  - SQL syntax highlighting via @codemirror/lang-sql
 *  - Dark theme matching the app design
 *  - Load Example / Clear / Generate Diagram buttons
 */

import CodeMirror from '@uiw/react-codemirror';
import { sql } from '@codemirror/lang-sql';
import { EditorView } from '@codemirror/view';
import { oneDark } from '@codemirror/theme-one-dark';
import { EXAMPLE_SQL } from '../lib/examples/schema';

// ---------------------------------------------------------------------------
// Custom dark theme extension to match app design
// ---------------------------------------------------------------------------

const kernelxTheme = EditorView.theme({
  '&': {
    backgroundColor: 'transparent',
    height: '100%',
    fontSize: '13px',
  },
  '.cm-scroller': {
    fontFamily: 'var(--font-geist-mono, ui-monospace, monospace)',
    lineHeight: '1.6',
    overflow: 'auto',
  },
  '.cm-content': {
    caretColor: '#38bdf8',
    padding: '12px 0',
  },
  '.cm-gutters': {
    backgroundColor: '#0f172a',
    borderRight: '1px solid #1e293b',
    color: '#475569',
  },
  '.cm-lineNumbers .cm-gutterElement': {
    padding: '0 8px',
    minWidth: '36px',
  },
  '.cm-activeLine': {
    backgroundColor: '#1e293b80',
  },
  '.cm-activeLineGutter': {
    backgroundColor: '#1e293b',
    color: '#94a3b8',
  },
  '.cm-selectionBackground, .cm-focused .cm-selectionBackground': {
    backgroundColor: '#1d4ed840',
  },
  '.cm-cursor': {
    borderLeftColor: '#38bdf8',
  },
  '&.cm-focused': {
    outline: 'none',
  },
});

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

interface SqlEditorProps {
  value: string;
  onChange: (value: string) => void;
  onGenerate: () => void;
  isGenerating?: boolean;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export function SqlEditor({
  value,
  onChange,
  onGenerate,
  isGenerating = false,
}: SqlEditorProps) {
  function handleLoadExample() {
    onChange(EXAMPLE_SQL);
  }

  function handleClear() {
    onChange('');
  }

  return (
    <div className="flex flex-col h-full">
      {/* Editor header */}
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-700 bg-slate-800/50 shrink-0">
        <span className="text-xs font-mono font-semibold text-slate-400 uppercase tracking-widest">
          SQL Editor
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleClear}
            disabled={!value}
            className="px-2.5 py-1 text-xs font-mono text-slate-400 hover:text-slate-200 hover:bg-slate-700 rounded transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            aria-label="Clear SQL editor"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={handleLoadExample}
            className="px-2.5 py-1 text-xs font-mono text-sky-400 hover:text-sky-300 hover:bg-sky-500/10 border border-sky-500/30 rounded transition-colors"
            aria-label="Load example SQL schema"
          >
            Load Example
          </button>
        </div>
      </div>

      {/* CodeMirror editor */}
      <div className="flex-1 overflow-hidden bg-slate-900">
        <CodeMirror
          value={value}
          onChange={onChange}
          extensions={[sql(), kernelxTheme]}
          theme={oneDark}
          placeholder="-- Paste your SQL CREATE TABLE statements here..."
          basicSetup={{
            lineNumbers: true,
            highlightActiveLineGutter: true,
            highlightSpecialChars: true,
            foldGutter: false,
            drawSelection: true,
            dropCursor: true,
            allowMultipleSelections: false,
            indentOnInput: true,
            syntaxHighlighting: true,
            bracketMatching: true,
            closeBrackets: true,
            autocompletion: false,
            rectangularSelection: false,
            crosshairCursor: false,
            highlightActiveLine: true,
            highlightSelectionMatches: false,
            closeBracketsKeymap: false,
            defaultKeymap: true,
            searchKeymap: false,
            historyKeymap: true,
            foldKeymap: false,
            completionKeymap: false,
            lintKeymap: false,
          }}
          style={{ height: '100%' }}
          className="h-full text-sm"
          aria-label="SQL input editor"
        />
      </div>

      {/* Action footer */}
      <div className="flex items-center gap-3 px-4 py-3 border-t border-slate-700 bg-slate-800/50 shrink-0">
        <button
          type="button"
          onClick={onGenerate}
          disabled={isGenerating || !value.trim()}
          className={`
            flex-1 flex items-center justify-center gap-2
            px-4 py-2.5 rounded-md font-mono font-semibold text-sm
            transition-all duration-150
            ${
              isGenerating || !value.trim()
                ? 'bg-slate-700 text-slate-500 cursor-not-allowed'
                : 'bg-sky-600 hover:bg-sky-500 text-white shadow-lg shadow-sky-600/20 hover:shadow-sky-500/30'
            }
          `}
          aria-label="Generate ER diagram from SQL"
        >
          {isGenerating ? (
            <>
              <svg
                className="animate-spin w-4 h-4"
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
              Generating…
            </>
          ) : (
            <>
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
                <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
              </svg>
              Generate Diagram
            </>
          )}
        </button>
      </div>
    </div>
  );
}
