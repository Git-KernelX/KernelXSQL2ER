import React from 'react';
import { NodeProps, Handle, Position } from '@xyflow/react';

export function ViewNode({ data, selected }: NodeProps) {
  const tableName = data.tableName as string;
  const objectType = data.objectType as string; // 'view' | 'materialized_view'
  
  return (
    <div
      className={`
        rounded-lg overflow-hidden shadow-xl
        border transition-colors duration-150
        min-w-[200px] max-w-[240px]
        ${selected ? 'border-indigo-500 shadow-indigo-500/20' : 'border-slate-600 shadow-slate-900/50'}
        bg-slate-800
      `}
      role="region"
      aria-label={`${objectType}: ${tableName}`}
    >
      <Handle type="target" position={Position.Left} className="!bg-slate-500 !border-slate-400 !w-1.5 !h-1.5 !opacity-0" />
      <Handle type="source" position={Position.Right} className="!bg-slate-500 !border-slate-400 !w-1.5 !h-1.5 !opacity-0" />

      <div className="w-full px-3 py-2 flex flex-col gap-1 bg-indigo-900/40 border-b border-indigo-500/30">
        <div className="flex items-center justify-between">
          <span className="text-xs font-mono text-indigo-400 uppercase tracking-widest select-none flex items-center gap-1.5">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z"/>
            </svg>
            {objectType === 'materialized_view' ? 'MAT VIEW' : 'VIEW'}
          </span>
        </div>
        
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold font-mono text-slate-100 truncate flex-1" title={tableName}>
            {tableName}
          </span>
        </div>
      </div>
      
      <div className="px-3 py-3 text-xs font-mono text-slate-400 italic bg-slate-800/80 text-center">
        SELECT ...
      </div>
    </div>
  );
}
