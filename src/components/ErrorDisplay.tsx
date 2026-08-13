'use client';

/**
 * ErrorDisplay — Renders human-readable parse errors.
 * Never shows raw stack traces. Shows actionable suggestions.
 */

import { ParseError } from '../lib/schema/types';

interface ErrorDisplayProps {
  error: ParseError;
  className?: string;
}

export function ErrorDisplay({ error, className = '' }: ErrorDisplayProps) {
  return (
    <div
      role="alert"
      aria-live="polite"
      className={`flex flex-col gap-3 p-4 rounded-lg bg-red-500/10 border border-red-500/30 ${className}`}
    >
      {/* Error message */}
      <div className="flex items-start gap-3">
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="currentColor"
          className="text-red-400 shrink-0 mt-0.5"
          aria-hidden="true"
        >
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z" />
        </svg>
        <p className="text-sm font-mono font-semibold text-red-300">
          {error.message}
        </p>
      </div>

      {/* Suggestions */}
      {error.suggestions.length > 0 && (
        <ul className="flex flex-col gap-1 pl-7">
          {error.suggestions.map((suggestion, i) => (
            <li
              key={i}
              className="text-xs font-mono text-slate-400 flex items-start gap-2"
            >
              <span className="text-slate-600 shrink-0">→</span>
              {suggestion}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
