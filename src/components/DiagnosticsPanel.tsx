'use client';

import { DatabaseSchema } from '../lib/schema/types';
import { useState } from 'react';

interface DiagnosticsPanelProps {
  schema: DatabaseSchema;
  isOpen: boolean;
  onClose: () => void;
}

const StatRow = ({ label, value }: { label: string; value: number | string }) => (
  <div className="flex justify-between items-center py-1.5 border-b border-slate-700/50 last:border-0">
    <span className="text-sm text-slate-400">{label}</span>
    <span className="text-sm font-mono text-slate-200">{value}</span>
  </div>
);

export function DiagnosticsPanel({ schema, isOpen, onClose }: DiagnosticsPanelProps) {
  const [activeTab, setActiveTab] = useState<'stats' | 'warnings'>('stats');
  
  // Toggle state for expanded categories
  const [expandedCats, setExpandedCats] = useState<Record<string, boolean>>({});

  const toggleCat = (cat: string) => {
    setExpandedCats(prev => ({ ...prev, [cat]: !prev[cat] }));
  };

  if (!isOpen) return null;

  const { diagnostics, warnings } = schema;

  // Group warnings by category
  const groupedWarnings = warnings.reduce((acc, warning) => {
    const cat = warning.category || 'other';
    if (!acc[cat]) {
      acc[cat] = {
        count: 0,
        severity: warning.severity,
        items: []
      };
    }
    acc[cat].count++;
    acc[cat].items.push(warning);
    return acc;
  }, {} as Record<string, { count: number, severity: string, items: typeof warnings }>);
  
  return (
    <div className="absolute right-0 top-0 bottom-0 w-80 bg-slate-800 border-l border-slate-700 shadow-2xl flex flex-col z-20">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-700 bg-slate-800/80">
        <h2 className="text-sm font-semibold text-slate-200">Diagnostics</h2>
        <button onClick={onClose} className="text-slate-400 hover:text-slate-200 transition-colors">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-700">
        <button
          onClick={() => setActiveTab('stats')}
          className={`flex-1 py-2 text-xs font-semibold ${
            activeTab === 'stats'
              ? 'text-sky-400 border-b-2 border-sky-400 bg-sky-500/10'
              : 'text-slate-400 hover:text-slate-300 hover:bg-slate-700/50'
          }`}
        >
          Statistics
        </button>
        <button
          onClick={() => setActiveTab('warnings')}
          className={`flex-1 py-2 text-xs font-semibold flex items-center justify-center gap-2 ${
            activeTab === 'warnings'
              ? 'text-amber-400 border-b-2 border-amber-400 bg-amber-500/10'
              : 'text-slate-400 hover:text-slate-300 hover:bg-slate-700/50'
          }`}
        >
          Warnings
          {warnings.length > 0 && (
            <span className="bg-amber-500 text-slate-900 px-1.5 py-0.5 rounded-full text-[10px] font-bold">
              {warnings.length}
            </span>
          )}
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4">
        {activeTab === 'stats' && (
          <div className="space-y-6">
            <div>
              <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Entities</h3>
              <StatRow label="Tables" value={diagnostics.tableCount} />
              <StatRow label="Views" value={diagnostics.viewCount} />
              <StatRow label="Materialized Views" value={diagnostics.materializedViewCount} />
              <StatRow label="Columns" value={diagnostics.columnCount} />
            </div>
            
            <div>
              <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Relationships</h3>
              <StatRow label="Total Relationships" value={diagnostics.relationshipCount} />
              <StatRow label="Direct FK Relationships" value={diagnostics.directFkRelationshipCount} />
              <StatRow label="Junction Relationships" value={diagnostics.junctionRelationshipCount} />
              <StatRow label="Primary Keys" value={diagnostics.pkCount} />
              <StatRow label="Foreign Keys" value={diagnostics.fkCount} />
              <StatRow label="Composite PKs" value={diagnostics.compositePkCount} />
              <StatRow label="Composite FKs" value={diagnostics.compositeFkCount} />
              <StatRow label="Junction Tables" value={diagnostics.junctionTableCount} />
              <StatRow label="Self References" value={diagnostics.selfReferenceCount} />
            </div>

            {diagnostics.schemaNames.length > 0 && (
              <div>
                <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Schemas Found</h3>
                <div className="flex flex-wrap gap-2 mt-2">
                  {diagnostics.schemaNames.map(name => (
                    <span key={name} className="px-2 py-1 text-xs font-mono bg-slate-700 text-slate-300 rounded">
                      {name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'warnings' && (
          <div className="space-y-3">
            {warnings.length === 0 ? (
              <div className="text-center text-sm text-slate-500 py-8">
                No warnings found.
              </div>
            ) : (
              Object.entries(groupedWarnings).map(([category, group]) => {
                const isExpanded = expandedCats[category];
                // Color based on severity
                const colors = {
                  error: 'text-rose-400 bg-rose-500/10 border-rose-500/20',
                  warning: 'text-amber-400 bg-amber-500/10 border-amber-500/20',
                  unsupported: 'text-slate-300 bg-slate-700/50 border-slate-600/50',
                  info: 'text-sky-400 bg-sky-500/10 border-sky-500/20'
                }[group.severity] || 'text-slate-300 bg-slate-700/50 border-slate-600/50';
                
                const iconColor = {
                  error: 'text-rose-400',
                  warning: 'text-amber-400',
                  unsupported: 'text-slate-400',
                  info: 'text-sky-400'
                }[group.severity] || 'text-slate-400';

                return (
                  <div key={category} className="mb-4">
                    <button 
                      onClick={() => toggleCat(category)}
                      className={`w-full flex items-center justify-between p-2 rounded-t-md border ${colors} ${!isExpanded && 'rounded-b-md'} hover:brightness-110 transition-all`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider">{group.severity}</span>
                        <span className="text-sm font-semibold">— {group.count} {category}</span>
                      </div>
                      <svg className={`w-4 h-4 transform transition-transform ${isExpanded ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                      </svg>
                    </button>
                    
                    {isExpanded && (
                      <div className="border border-t-0 border-slate-600/50 rounded-b-md p-2 space-y-2 max-h-64 overflow-y-auto bg-slate-800/50">
                        {group.items.map((w, i) => (
                          <div key={i} className="p-2 rounded bg-slate-900/50 border border-slate-700/50">
                            <div className="text-xs text-slate-300 font-semibold mb-1">
                              {w.message} {w.line && <span className="text-slate-500 font-mono ml-2">Line {w.line}</span>}
                            </div>
                            {w.statement && (
                              <div className="p-1.5 bg-slate-950 rounded text-[10px] font-mono text-slate-400 overflow-x-auto whitespace-pre">
                                {w.statement}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}
