/**
 * Dagre-based automatic layout for the ER diagram.
 *
 * Converts a DatabaseSchema into React Flow nodes and edges,
 * with positions computed by Dagre's directed-graph layout algorithm.
 */

import dagre from '@dagrejs/dagre';
import { Edge, Node, Position } from '@xyflow/react';
import { DatabaseSchema, Relationship, TableSchema } from '../schema/types';
import { partitionSchema, packComponents, BoundingBox } from './components';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Estimated width for each table node (used by Dagre for spacing). */
const NODE_WIDTH = 260;

/** Estimated height per row in the table node. */
const ROW_HEIGHT = 28;

/** Fixed header height (table name banner). */
const HEADER_HEIGHT = 42;

/** Padding inside the node card. */
const NODE_PADDING = 20;

/**
 * Compute the approximate height of a table node based on column count.
 */
function estimateNodeHeight(columnCount: number): number {
  return HEADER_HEIGHT + columnCount * ROW_HEIGHT + NODE_PADDING;
}

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface TableNodeData {
  tableName: string;
  columns: Array<{
    name: string;
    dataType: string;
    isPrimaryKey: boolean;
    isForeignKey: boolean;
    isNullable: boolean;
    isUnique: boolean;
    defaultValue?: string;
  }>;
  primaryKeys: string[];
  foreignKeys: Array<{
    columns: string[];
    refTable: string;
    refColumns: string[];
  }>;
  isLargeGraph?: boolean;
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// Main export
// ---------------------------------------------------------------------------

/**
 * Compute a Dagre-positioned layout for the given schema.
 *
 * Uses connected-component detection to lay out separate clusters
 * independently, then bin-packs them into a square grid.
 */
export function computeLayout(
  schema: DatabaseSchema
): { nodes: Node<TableNodeData>[]; edges: Edge[] } {
  const components = partitionSchema(schema);
  const allNodes: Node<TableNodeData>[] = [];
  const allEdges: Edge[] = [];

  const componentBoxes: BoundingBox[] = [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const componentDagreGraphs: any[] = [];
  const componentSchemas: DatabaseSchema[] = [];

  // 1. Layout each component independently
  for (const compSchema of components) {
    const g = new dagre.graphlib.Graph({ compound: true });
    g.setDefaultEdgeLabel(() => ({}));
    g.setGraph({
      rankdir: 'LR',
      nodesep: 60,
      ranksep: 180,
      edgesep: 40,
      marginx: 0,
      marginy: 0,
    });

    const schemaNodes = new Set<string>();

    for (const table of compSchema.tables) {
      if (table.schemaName && !schemaNodes.has(table.schemaName)) {
        g.setNode(`schema:${table.schemaName}`, { label: table.schemaName });
        schemaNodes.add(table.schemaName);
      }
      
      const height = estimateNodeHeight(table.columns.length);
      g.setNode(table.qualifiedName, { width: NODE_WIDTH, height, table });
      
      if (table.schemaName) {
        g.setParent(table.qualifiedName, `schema:${table.schemaName}`);
      }
    }

    if (compSchema.routines) {
      for (const routine of compSchema.routines) {
        if (routine.schemaName && !schemaNodes.has(routine.schemaName)) {
          g.setNode(`schema:${routine.schemaName}`, { label: routine.schemaName });
          schemaNodes.add(routine.schemaName);
        }
        
        const height = HEADER_HEIGHT + NODE_PADDING;
        g.setNode(routine.qualifiedName, { width: NODE_WIDTH, height, routine });
        
        if (routine.schemaName) {
          g.setParent(routine.qualifiedName, `schema:${routine.schemaName}`);
        }
      }
    }

    const addedEdges = new Set<string>();
    for (const rel of compSchema.relationships) {
      // Dagre can fail or create weird layouts with self-referencing edges
      if (rel.isSelfReference) {
        // We'll still draw the edge in React Flow, but hide it from Dagre's layout
        continue;
      }
      const edgeKey = `${rel.fromTable}→${rel.toTable}`;
      if (!addedEdges.has(edgeKey)) {
        g.setEdge(rel.fromTable, rel.toTable);
        addedEdges.add(edgeKey);
      }
    }

    dagre.layout(g);

    // Find bounding box of this component
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    g.nodes().forEach(nodeName => {
      const node = g.node(nodeName) as { x: number; y: number; width: number; height: number };
      minX = Math.min(minX, node.x - node.width / 2);
      minY = Math.min(minY, node.y - node.height / 2);
      maxX = Math.max(maxX, node.x + node.width / 2);
      maxY = Math.max(maxY, node.y + node.height / 2);
    });

    // If graph is empty, box is 0x0
    if (minX === Infinity) {
      minX = 0; minY = 0; maxX = 0; maxY = 0;
    }

    componentBoxes.push({
      width: maxX - minX,
      height: maxY - minY,
    });
    
    // Store original Dagre graph so we can shift it later
    // Also store minX, minY as an offset to shift nodes to (0,0) relative to their component box
    g.setGraph({ ...g.graph(), offsetX: -minX, offsetY: -minY });
    
    componentDagreGraphs.push(g);
    componentSchemas.push(compSchema);
  }

  // 2. Bin-pack the components
  const GAP_BETWEEN_COMPONENTS = 200;
  
  // Estimate optimal square width based on total area to create a grid-like structure
  const totalArea = componentBoxes.reduce((sum, box) => 
    sum + (box.width + GAP_BETWEEN_COMPONENTS) * (box.height + GAP_BETWEEN_COMPONENTS), 0
  );
  const MAX_SHELF_WIDTH = Math.max(2500, Math.sqrt(totalArea) * 1.5);

  const placements = packComponents(componentBoxes, MAX_SHELF_WIDTH, GAP_BETWEEN_COMPONENTS);

  const isLargeGraph = schema.tables.length > 30;

  // 3. Build final React Flow nodes and edges with offsets applied
  const edgeIds = new Set<string>();
  // Map to track how many edges exist between A and B to offset parallels
  const pairCounts = new Map<string, number>();

  for (let i = 0; i < components.length; i++) {
    const compSchema = componentSchemas[i];
    const g = componentDagreGraphs[i];
    const placement = placements[i];
    const { offsetX, offsetY } = g.graph() as { offsetX: number; offsetY: number };

    // Find schema nodes to emit them as 'group' nodes
    const schemaNodes = g.nodes().filter((n: string) => n.startsWith('schema:'));
    for (const schemaNode of schemaNodes) {
      const nodeWithPos = g.node(schemaNode) as { x: number; y: number; width: number; height: number; label: string };
      // Dagre compound nodes are tricky: their x,y is center, and they have width/height.
      // But ReactFlow group nodes size themselves automatically if child nodes are positioned relative to them, 
      // or we can set their explicit dimensions and set children relative to the canvas.
      // If we emit them as standard nodes without parentId on children, they just act as backgrounds.
      allNodes.push({
        id: `${schemaNode}-${i}`,
        type: 'subjectArea',
        position: {
          x: placement.x + offsetX + (nodeWithPos.x - nodeWithPos.width / 2) - 40,
          y: placement.y + offsetY + (nodeWithPos.y - nodeWithPos.height / 2) - 60,
        },
        style: {
          width: nodeWithPos.width + 80,
          height: nodeWithPos.height + 100,
          zIndex: -1,
        },
        data: { 
          tableName: nodeWithPos.label, 
          columns: [], 
          primaryKeys: [], 
          foreignKeys: [], 
          label: nodeWithPos.label 
        },
      });
    }

    // Build Nodes
    for (const table of compSchema.tables) {
      const nodeWithPos = g.node(table.qualifiedName) as { x: number; y: number; width: number; height: number };
      
      const isView = table.objectType === 'view' || table.objectType === 'materialized_view';
      allNodes.push({
        id: table.qualifiedName,
        type: isView ? 'viewNode' : 'tableNode',
        // Note: we place tables relative to the canvas directly. 
        // We do not use ReactFlow parentId because it requires tables' coords to be relative to the parent.
        // Dagre already returned global coords for the table.
        position: {
          x: placement.x + offsetX + (nodeWithPos.x - NODE_WIDTH / 2),
          y: placement.y + offsetY + (nodeWithPos.y - estimateNodeHeight(table.columns.length) / 2),
        },
        data: {
          tableName: table.name, // Just use the short name inside the node
          objectType: table.objectType,
          columns: table.columns.map((col) => ({
            name: col.name,
            dataType: col.dataType,
            isPrimaryKey: col.isPrimaryKey,
            isForeignKey: col.isForeignKey,
            isNullable: col.isNullable,
            isUnique: col.isUnique,
            defaultValue: col.defaultValue,
          })),
          primaryKeys: table.primaryKeys,
          foreignKeys: table.foreignKeys,
          isLargeGraph,
        },
        sourcePosition: Position.Right,
        targetPosition: Position.Left,
      });
    }

    // Build Routine Nodes
    if (compSchema.routines) {
      for (const routine of compSchema.routines) {
        const nodeWithPos = g.node(routine.qualifiedName) as { x: number; y: number; width: number; height: number };
        
        allNodes.push({
          id: routine.qualifiedName,
          type: 'routineNode',
          position: {
            x: placement.x + offsetX + (nodeWithPos.x - NODE_WIDTH / 2),
            y: placement.y + offsetY + (nodeWithPos.y - (HEADER_HEIGHT + NODE_PADDING) / 2),
          },
          data: {
            routineName: routine.name,
            routineType: routine.routineType,
          },
          sourcePosition: Position.Right,
          targetPosition: Position.Left,
        });
      }
    }

    // Build Edges
    for (const rel of compSchema.relationships) {
      if (rel.cardinality === 'many-to-many' && rel.throughTable) continue;

      // Unique Edge ID
      const baseId = `${rel.fromTable}__${rel.fromColumns.join('_')}__${rel.toTable}`;
      let edgeId = baseId;
      let suffix = 0;
      while (edgeIds.has(edgeId)) {
        edgeId = `${baseId}_${++suffix}`;
      }
      edgeIds.add(edgeId);

      // Handle parallel edges between same pair
      const pairKey1 = `${rel.fromTable}→${rel.toTable}`;
      const pairKey2 = `${rel.toTable}→${rel.fromTable}`;
      // Sort alphabetically for undirected pair counting
      const pairKey = pairKey1 < pairKey2 ? pairKey1 : pairKey2;
      const count = (pairCounts.get(pairKey) || 0) + 1;
      pairCounts.set(pairKey, count);

      // We handle parallel edge offsets in ReactFlow using custom pathing, 
      // but for basic 'smoothstep', we can just rely on standard pathing for now.
      
      allEdges.push({
        id: edgeId,
        source: rel.fromTable,
        target: rel.toTable,
        // Self-refs get a special edge type or custom smoothstep bezier curve
        type: rel.isSelfReference ? 'bezier' : 'orthogonal',
        animated: false,
        label: cardinalityLabel(rel.cardinality),
        labelStyle: {
          fontSize: 10,
          fill: '#94a3b8',
          fontFamily: 'var(--font-geist-mono, monospace)',
        },
        labelBgPadding: [4, 2],
        labelBgStyle: { fill: '#0f172a', fillOpacity: 0.9 },
        style: { stroke: '#334155', strokeWidth: 1.5 },
        markerEnd: {
          type: 'arrowclosed' as const,
          color: '#334155',
          width: 16,
          height: 16,
        },
        // Add source/target handles based on column names.
        // For composite keys, we route from the first column.
        sourceHandle: rel.isSelfReference ? 'right' : (rel.fromColumns.length > 0 ? `${rel.fromColumns[0]}-right` : undefined),
        targetHandle: rel.isSelfReference ? 'right' : (rel.toColumns.length > 0 ? `${rel.toColumns[0]}-left` : undefined),
      });
    }
  }

  return { nodes: allNodes, edges: allEdges };
}

/**
 * Return a short cardinality label for display on edges.
 */
function cardinalityLabel(cardinality: string): string {
  switch (cardinality) {
    case 'one-to-one':
      return '1:1';
    case 'one-to-many':
      return '1:N';
    case 'many-to-one':
      return 'N:1';
    case 'many-to-many':
      return 'N:M';
    default:
      return '';
  }
}
