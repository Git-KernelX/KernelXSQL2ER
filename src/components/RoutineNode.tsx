import React from 'react';
import { NodeProps, Handle, Position } from '@xyflow/react';

export function RoutineNode({ data, selected }: NodeProps) {
  const routineName = data.routineName as string;
  const routineType = data.routineType as string; // 'function' | 'procedure'
  
  return (
    <div
      className={`
        rounded-lg overflow-hidden shadow-xl
        border transition-colors duration-150
        min-w-[200px] max-w-[240px]
        ${selected ? 'border-orange-500 shadow-orange-500/20' : 'border-slate-600 shadow-slate-900/50'}
        bg-slate-800
      `}
      role="region"
      aria-label={`${routineType}: ${routineName}`}
    >
      <Handle type="target" position={Position.Left} className="!bg-slate-500 !border-slate-400 !w-1.5 !h-1.5 !opacity-0" />
      <Handle type="source" position={Position.Right} className="!bg-slate-500 !border-slate-400 !w-1.5 !h-1.5 !opacity-0" />

      <div className="w-full px-3 py-2 flex flex-col gap-1 bg-orange-900/40 border-b border-orange-500/30">
        <div className="flex items-center justify-between">
          <span className="text-xs font-mono text-orange-400 uppercase tracking-widest select-none flex items-center gap-1.5">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
              <path d="M9.4 16.6L4.8 12l4.6-4.6L8 6l-6 6 6 6 1.4-1.4zm5.2 0l4.6-4.6-4.6-4.6L16 6l6 6-6 6-1.4-1.4z"/>
            </svg>
            {routineType === 'function' ? 'FUNCTION' : 'PROCEDURE'}
          </span>
        </div>
        
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold font-mono text-slate-100 truncate flex-1" title={routineName}>
            {routineName}()
          </span>
        </div>
      </div>
      
      <div className="px-3 py-3 text-xs font-mono text-slate-400 italic bg-slate-800/80 text-center">
        BEGIN ... END;
      </div>
    </div>
  );
}
