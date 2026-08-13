import React from 'react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  EdgeProps,
  getSmoothStepPath,
  Position,
} from '@xyflow/react';

/**
 * OrthogonalEdge — Renders relationships using Crow's-foot notation.
 * Uses a smooth step path for orthogonal routing.
 */
export function OrthogonalEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  markerEnd,
  label,
  data,
}: EdgeProps) {
  // Determine if it's a self-reference to draw a loop
  const isSelfReference = sourceX === targetX && sourcePosition === targetPosition;
  
  let edgePath = '';
  let labelX = 0;
  let labelY = 0;

  if (isSelfReference) {
    // Basic loop for self-reference (right side)
    const offset = 40;
    const radius = 10;
    edgePath = `M ${sourceX} ${sourceY} L ${sourceX + offset} ${sourceY} A ${radius} ${radius} 0 0 1 ${sourceX + offset + radius} ${sourceY + radius} L ${sourceX + offset + radius} ${targetY - radius} A ${radius} ${radius} 0 0 1 ${sourceX + offset} ${targetY} L ${targetX} ${targetY}`;
    labelX = sourceX + offset + radius;
    labelY = (sourceY + targetY) / 2;
  } else {
    // Generate orthogonal path using smooth step
    const [path, lx, ly] = getSmoothStepPath({
      sourceX,
      sourceY,
      sourcePosition,
      targetX,
      targetY,
      targetPosition,
      borderRadius: 12,
    });
    edgePath = path;
    labelX = lx;
    labelY = ly;
  }

  // Crow's foot endpoint markers based on label (e.g. 1:N)
  const isTargetMany = label === '1:N' || label === 'N:M';
  const isSourceMany = label === 'N:1' || label === 'N:M';

  // For a simple implementation, we can just draw SVG paths at targetX/targetY and sourceX/sourceY.
  // Because it's orthogonal, we know the direction based on targetPosition.
  const drawCrowsFoot = (x: number, y: number, position: Position, isMany: boolean) => {
    if (!isMany) return null;
    
    // Crow's foot paths
    let d = '';
    const size = 12;
    if (position === Position.Left) {
      // Pointing left
      d = `M ${x - size} ${y} L ${x} ${y - size} M ${x - size} ${y} L ${x} ${y + size}`;
    } else if (position === Position.Right) {
      d = `M ${x + size} ${y} L ${x} ${y - size} M ${x + size} ${y} L ${x} ${y + size}`;
    } else if (position === Position.Top) {
      d = `M ${x} ${y - size} L ${x - size} ${y} M ${x} ${y - size} L ${x + size} ${y}`;
    } else {
      d = `M ${x} ${y + size} L ${x - size} ${y} M ${x} ${y + size} L ${x + size} ${y}`;
    }
    
    return <path d={d} stroke={style.stroke || '#94a3b8'} strokeWidth="1.5" fill="none" />;
  };

  return (
    <>
      <BaseEdge path={edgePath} markerEnd={markerEnd} style={style} id={id} />
      
      {/* Target Crow's Foot */}
      {drawCrowsFoot(targetX, targetY, targetPosition, isTargetMany)}
      {/* Source Crow's Foot */}
      {drawCrowsFoot(sourceX, sourceY, sourcePosition, isSourceMany)}

      {label && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
              backgroundColor: '#0f172a',
              padding: '2px 6px',
              borderRadius: '4px',
              fontSize: '10px',
              fontWeight: 500,
              color: '#94a3b8',
              fontFamily: 'var(--font-geist-mono, monospace)',
              border: '1px solid #334155',
            }}
            className="nodrag nopan"
          >
            {label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
