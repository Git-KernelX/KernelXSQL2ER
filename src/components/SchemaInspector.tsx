'use client';

import { TableSchema, RoutineSchema, Relationship } from '../lib/schema/types';

interface SchemaInspectorProps {
  object: TableSchema | RoutineSchema | null;
  relationships: Relationship[];
  isOpen: boolean;
  onClose: () => void;
}

export function SchemaInspector({ object, relationships, isOpen, onClose }: SchemaInspectorProps) {
  if (!isOpen || !object) return null;

  const isRoutine = 'routineType' in object;
  const table = isRoutine ? null : object as TableSchema;
  const routine = isRoutine ? object as RoutineSchema : null;

  const inboundRels = table ? relationships.filter(r => r.toTable === table.qualifiedName) : [];
  const outboundRels = table ? relationships.filter(r => r.fromTable === table.qualifiedName) : [];

  return (
    <div className="absolute left-0 top-0 bottom-0 w-80 bg-slate-800 border-r border-slate-700 shadow-2xl flex flex-col z-20 overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-slate-700 bg-slate-800/80 sticky top-0 z-10">
        <div>
          <span className="text-[10px] font-mono text-slate-400 uppercase tracking-widest block mb-0.5">
            {isRoutine ? routine!.routineType : table!.objectType.replace('_', ' ')}
          </span>
          <h2 className="text-sm font-semibold text-sky-400 font-mono truncate" title={object.qualifiedName}>
            {object.qualifiedName}
          </h2>
        </div>
        <button onClick={onClose} className="text-slate-400 hover:text-slate-200 transition-colors">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      <div className="p-4 space-y-6">
        {isRoutine && (
          <div>
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
              Routine Info
            </h3>
            <div className="bg-slate-900 rounded-md border border-slate-700 overflow-hidden px-3 py-2 text-xs font-mono text-slate-300">
              <div className="flex flex-col gap-1">
                <span className="text-slate-500">Type: <span className="text-slate-300">{routine!.routineType}</span></span>
              </div>
            </div>
          </div>
        )}

        {/* Columns */}
        {table && (
        <div>
          <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
            Columns ({table.columns.length})
          </h3>
          <div className="bg-slate-900 rounded-md border border-slate-700 overflow-hidden divide-y divide-slate-800">
            {table.columns.map(col => (
              <div key={col.name} className="px-3 py-2">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-mono text-slate-200">{col.name}</span>
                  <div className="flex gap-1">
                    {col.isPrimaryKey && (
                      <span className="text-[10px] bg-amber-500/20 text-amber-400 px-1 rounded">
                        {table.primaryKeys.length > 1 ? 'CPK' : 'PK'}
                      </span>
                    )}
                    {col.isForeignKey && <span className="text-[10px] bg-sky-500/20 text-sky-400 px-1 rounded">FK</span>}
                    {col.isUnique && <span className="text-[10px] bg-violet-500/20 text-violet-400 px-1 rounded">UQ</span>}
                  </div>
                </div>
                <div className="text-xs font-mono text-slate-500 flex gap-2">
                  <span>{col.dataType}</span>
                  {!col.isNullable && <span className="text-slate-400">NOT NULL</span>}
                </div>
                {col.defaultValue && (
                  <div className="text-[10px] font-mono text-slate-500 mt-1">
                    DEFAULT {col.defaultValue}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
        )}

        {/* Foreign Keys (Outbound Rels) */}
        {outboundRels.length > 0 && (
          <div>
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
              Foreign Keys ({outboundRels.length})
            </h3>
            <div className="space-y-2">
              {outboundRels.map((rel, i) => (
                <div key={i} className="bg-slate-900 rounded border border-slate-700 p-2 text-xs font-mono">
                  <div className="text-slate-300 mb-1">
                    <span className="text-sky-400">{rel.fromColumns.join(', ')}</span>
                    <span className="text-slate-500 mx-1">→</span>
                    <span className="text-amber-400">{rel.toTable}</span>
                    <span className="text-slate-500">({rel.toColumns.join(', ')})</span>
                  </div>
                  {(rel.onDelete || rel.onUpdate) && (
                    <div className="text-[10px] text-slate-500 flex gap-2">
                      {rel.onDelete && <span>DEL: {rel.onDelete}</span>}
                      {rel.onUpdate && <span>UPD: {rel.onUpdate}</span>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Incoming References (Inbound Rels) */}
        {inboundRels.length > 0 && (
          <div>
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
              Referenced By ({inboundRels.length})
            </h3>
            <div className="space-y-2">
              {inboundRels.map((rel, i) => (
                <div key={i} className="bg-slate-900 rounded border border-slate-700 p-2 text-xs font-mono">
                  <div className="text-slate-300">
                    <span className="text-sky-400">{rel.fromTable}</span>
                    <span className="text-slate-500">({rel.fromColumns.join(', ')})</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
