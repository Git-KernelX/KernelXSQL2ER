import React, { useState } from 'react';
import { NodeProps, NodeResizer } from '@xyflow/react';

export function SubjectAreaNode({ data, selected }: NodeProps) {
  const label = data.label as string;
  const [color, setColor] = useState('#1e293b'); // default slate-800

  return (
    <>
      <NodeResizer 
        color="#38bdf8" 
        isVisible={selected} 
        minWidth={200} 
        minHeight={150} 
      />
      <div 
        className={`w-full h-full rounded-lg border-2 transition-colors duration-150 flex flex-col overflow-hidden ${selected ? 'border-sky-400' : 'border-slate-600/50'}`}
        style={{ backgroundColor: `${color}40` }} // 40 is hex opacity for 25%
      >
        <div 
          className="px-4 py-2 border-b font-mono text-sm font-semibold tracking-widest text-slate-300 flex items-center justify-between pointer-events-auto"
          style={{ backgroundColor: `${color}80`, borderColor: `${color}` }}
        >
          <span className="uppercase">{label}</span>
          {selected && (
            <div className="flex gap-1">
              <button onClick={() => setColor('#1e293b')} className="w-4 h-4 rounded-full bg-slate-800 border border-slate-600 hover:scale-110" title="Slate" />
              <button onClick={() => setColor('#0ea5e9')} className="w-4 h-4 rounded-full bg-sky-500 border border-sky-400 hover:scale-110" title="Sky" />
              <button onClick={() => setColor('#10b981')} className="w-4 h-4 rounded-full bg-emerald-500 border border-emerald-400 hover:scale-110" title="Emerald" />
              <button onClick={() => setColor('#f59e0b')} className="w-4 h-4 rounded-full bg-amber-500 border border-amber-400 hover:scale-110" title="Amber" />
              <button onClick={() => setColor('#8b5cf6')} className="w-4 h-4 rounded-full bg-violet-500 border border-violet-400 hover:scale-110" title="Violet" />
            </div>
          )}
        </div>
        <div className="flex-1 pointer-events-none" />
      </div>
    </>
  );
}
