'use client';

/**
 * TableNode — Custom React Flow node for rendering a database table card.
 *
 * Displays:
 *  - Table name (header)
 *  - Column rows: icon + name + data type
 *  - 🔑 for primary key columns
 *  - 🔗 for foreign key columns
 *  - Connection handles on every row for precise column-level relationships
 */

import { useState } from 'react';
import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import type { TableNodeData } from '../lib/layout/dagre';

// ---------------------------------------------------------------------------
// Icons as minimal SVG components
// ---------------------------------------------------------------------------

function PkIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="text-amber-400 shrink-0">
      <path d="M12.65 10A6 6 0 1 0 7 17h.65l3.5-3.5V10h1.5v1.5l.5.5H15v1.5l.5.5H17v1.5l.5.5h2.5l.5-.5V8l-7.85 2zM6 15a2 2 0 1 1 0-4 2 2 0 0 1 0 4z" />
    </svg>
  );
}

function FkIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="text-sky-400 shrink-0">
      <path d="M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z" />
    </svg>
  );
}

function UniqueIcon() {
  return (
    <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="text-violet-400 shrink-0">
      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Row component
// ---------------------------------------------------------------------------

interface ColumnRowProps {
  name: string;
  dataType: string;
  isPrimaryKey: boolean;
  isForeignKey: boolean;
  isUnique: boolean;
  isNullable: boolean;
  defaultValue?: string;
  isFaded?: boolean; // Used for non-matching search results
}

function ColumnRow({
  name,
  dataType,
  isPrimaryKey,
  isForeignKey,
  isUnique,
  isNullable,
  defaultValue,
  isFaded = false,
}: ColumnRowProps) {
  return (
    <div
      className={`relative flex items-center gap-2 px-3 py-1.5 border-b border-slate-700/50 last:border-b-0 hover:bg-slate-700/40 transition-colors ${
        isPrimaryKey ? 'bg-amber-500/5' : ''
      } ${isForeignKey && !isPrimaryKey ? 'bg-sky-500/5' : ''} ${isFaded ? 'opacity-30 grayscale' : ''}`}
    >
      {/* Target handle on the left */}
      <Handle 
        type="target" 
        position={Position.Left} 
        id={`${name}-left`} 
        className="!bg-slate-500 !border-slate-400 !w-1.5 !h-1.5 !-ml-[5px] !opacity-0 hover:!opacity-100 transition-opacity" 
      />

      <span className="flex items-center justify-center w-3.5 shrink-0">
        {isPrimaryKey ? <PkIcon /> : isForeignKey ? <FkIcon /> : isUnique ? <UniqueIcon /> : <span className="w-3 h-3" />}
      </span>
      <span
        className={`text-xs font-mono flex-1 truncate ${
          isPrimaryKey ? 'text-amber-300' : isForeignKey ? 'text-sky-300' : 'text-slate-300'
        }`}
        title={name}
      >
        {name}
        {!isNullable && (
          <span className="text-red-400 ml-0.5" title="NOT NULL">
            *
          </span>
        )}
      </span>
      <span className="text-xs font-mono text-slate-500 shrink-0 truncate max-w-[80px]" title={defaultValue ? `${dataType} DEFAULT ${defaultValue}` : dataType}>
        {dataType}
      </span>

      {/* Source handle on the right */}
      <Handle 
        type="source" 
        position={Position.Right} 
        id={`${name}-right`} 
        className="!bg-slate-500 !border-slate-400 !w-1.5 !h-1.5 !-mr-[5px] !opacity-0 hover:!opacity-100 transition-opacity" 
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// TableNode
// ---------------------------------------------------------------------------

export type TableNodeType = Node<TableNodeData, 'tableNode'>;

export function TableNode({ data, selected }: NodeProps<TableNodeType>) {
  const { tableName, columns, primaryKeys, isLargeGraph } = data as TableNodeData;
  
  // Collapse logic: default to collapsed if graph is large and columns > 8
  const shouldDefaultCollapse = isLargeGraph && columns.length > 8;
  const [isCollapsed, setIsCollapsed] = useState(shouldDefaultCollapse);

  const displayColumns = isCollapsed
    ? columns.filter(c => primaryKeys.includes(c.name) || c.isPrimaryKey || c.isForeignKey)
    : columns;
    
  const hiddenCount = columns.length - displayColumns.length;

  return (
    <div
      className={`
        rounded-lg overflow-hidden shadow-xl
        border transition-colors duration-150
        min-w-[240px] max-w-[280px]
        ${selected ? 'border-sky-500 shadow-sky-500/20' : 'border-slate-600 shadow-slate-900/50'}
        bg-slate-800
      `}
      role="region"
      aria-label={`Table: ${tableName}`}
    >
      {/* Table header */}
      <div 
        className="w-full px-3 py-2 flex flex-col gap-1 bg-slate-700/80 border-b border-slate-600 hover:bg-slate-600/80 transition-colors cursor-pointer"
        onClick={() => setIsCollapsed(!isCollapsed)}
        title="Click to toggle columns"
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-mono text-slate-400 uppercase tracking-widest select-none">
            {tableName.includes('.') ? tableName.split('.')[0] : 'table'}
          </span>
          {primaryKeys.length > 1 && (
            <span className="text-[10px] font-mono text-amber-400/70 bg-amber-500/10 px-1.5 py-0.5 rounded shrink-0" title={`Composite PK: ${primaryKeys.join(', ')}`}>
              CPK
            </span>
          )}
        </div>
        
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold font-mono text-slate-100 truncate flex-1" title={tableName}>
            {tableName.includes('.') ? tableName.substring(tableName.indexOf('.') + 1) : tableName}
          </span>

        {hiddenCount > 0 && (
          <span className="text-[10px] font-mono text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded shrink-0">
            +{hiddenCount}
          </span>
        )}
        </div>
      </div>

      {/* Column rows */}
      <div className="divide-y divide-slate-700/30 bg-slate-800">
        {displayColumns.length === 0 ? (
          <div className="px-3 py-2 text-xs text-slate-500 italic">
            {isCollapsed ? 'All columns hidden' : 'No columns'}
          </div>
        ) : (
          displayColumns.map((col) => (
            <ColumnRow
              key={col.name}
              name={col.name}
              dataType={col.dataType}
              isPrimaryKey={primaryKeys.includes(col.name) || col.isPrimaryKey}
              isForeignKey={col.isForeignKey}
              isUnique={col.isUnique}
              isNullable={col.isNullable}
              defaultValue={col.defaultValue}
            />
          ))
        )}
        
        {isCollapsed && hiddenCount > 0 && (
          <div className="px-3 py-1.5 text-xs text-slate-500 italic text-center hover:bg-slate-700/40 cursor-pointer" onClick={() => setIsCollapsed(false)}>
            {hiddenCount} more column{hiddenCount !== 1 ? 's' : ''}...
          </div>
        )}
      </div>
    </div>
  );
}
