/**
 * Connected Component detection and layout compositor for KernelX SQL → ER.
 *
 * Large databases often contain clusters of tables that are connected to
 * each other but completely disconnected from other clusters.
 * If we feed them all to Dagre at once, it puts them side-by-side in one
 * enormously wide graph.
 *
 * Instead, we use a Union-Find algorithm to detect these disconnected components,
 * lay them out individually, and then bin-pack the resulting bounding boxes
 * into a more square, grid-like overall canvas.
 */

import { DatabaseSchema } from '../schema/types';

/**
 * Standard Union-Find (Disjoint Set) data structure.
 */
class UnionFind {
  private parent: Map<string, string>;
  private size: Map<string, number>;

  constructor(elements: string[]) {
    this.parent = new Map();
    this.size = new Map();
    for (const el of elements) {
      this.parent.set(el, el);
      this.size.set(el, 1);
    }
  }

  find(i: string): string {
    let root = i;
    while (root !== this.parent.get(root)!) {
      root = this.parent.get(root)!;
    }
    // Path compression
    let curr = i;
    while (curr !== root) {
      const nxt = this.parent.get(curr)!;
      this.parent.set(curr, root);
      curr = nxt;
    }
    return root;
  }

  union(i: string, j: string): void {
    const rootI = this.find(i);
    const rootJ = this.find(j);
    if (rootI !== rootJ) {
      const sizeI = this.size.get(rootI)!;
      const sizeJ = this.size.get(rootJ)!;
      if (sizeI < sizeJ) {
        this.parent.set(rootI, rootJ);
        this.size.set(rootJ, sizeJ + sizeI);
      } else {
        this.parent.set(rootJ, rootI);
        this.size.set(rootI, sizeI + sizeJ);
      }
    }
  }

  /**
   * Returns a map of root -> set of elements
   */
  getComponents(): Map<string, Set<string>> {
    const components = new Map<string, Set<string>>();
    for (const key of this.parent.keys()) {
      const root = this.find(key);
      if (!components.has(root)) {
        components.set(root, new Set());
      }
      components.get(root)!.add(key);
    }
    return components;
  }
}

/**
 * Given a DatabaseSchema, group tables into disconnected components.
 * Returns an array of partial DatabaseSchemas, one for each component.
 */
export function partitionSchema(schema: DatabaseSchema): DatabaseSchema[] {
  if (schema.tables.length === 0) return [];

  // 1. Initialize Union-Find with all table and routine names
  const tableNames = schema.tables.map(t => t.qualifiedName);
  const routineNames = schema.routines?.map(r => r.qualifiedName) || [];
  const allNames = [...tableNames, ...routineNames];
  const uf = new UnionFind(allNames);

  // 2. Union tables that share a relationship
  for (const rel of schema.relationships) {
    if (tableNames.includes(rel.fromTable) && tableNames.includes(rel.toTable)) {
      uf.union(rel.fromTable, rel.toTable);
    }
  }

  // 3. Group tables by their component root
  const components = uf.getComponents();
  const result: DatabaseSchema[] = [];

  const tableMap = new Map(schema.tables.map(t => [t.qualifiedName, t]));
  const routineMap = new Map((schema.routines || []).map(r => [r.qualifiedName, r]));

  for (const group of components.values()) {
    const groupTables = Array.from(group).map(name => tableMap.get(name)!).filter(Boolean);
    const groupRoutines = Array.from(group).map(name => routineMap.get(name)!).filter(Boolean);
    // Include relationships where BOTH ends are in this group
    const groupRels = schema.relationships.filter(
      r => group.has(r.fromTable) && group.has(r.toTable)
    );

    result.push({
      tables: groupTables,
      routines: groupRoutines,
      relationships: groupRels,
      warnings: [], // Warnings belong to the overall schema, not components
      diagnostics: schema.diagnostics, // Same
    });
  }

  // 4. Sort components: largest first, then by name for stability
  result.sort((a, b) => {
    if (a.tables.length + (a.routines?.length || 0) !== b.tables.length + (b.routines?.length || 0)) {
      return (b.tables.length + (b.routines?.length || 0)) - (a.tables.length + (a.routines?.length || 0)); // Descending size
    }
    // Fallback to name sort for deterministic behavior
    const nameA = a.tables[0]?.qualifiedName || a.routines?.[0]?.qualifiedName || '';
    const nameB = b.tables[0]?.qualifiedName || b.routines?.[0]?.qualifiedName || '';
    return nameA.localeCompare(nameB);
  });

  return result;
}

export interface BoundingBox {
  width: number;
  height: number;
}

export interface PlacedComponent {
  x: number;
  y: number;
}

/**
 * A simple shelf bin-packing algorithm to arrange components.
 * 
 * Arranges rectangles left-to-right, wrapping to a new row ("shelf") 
 * when the configured max width is exceeded.
 */
export function packComponents(
  boxes: BoundingBox[],
  maxWidth: number,
  gap: number = 100
): PlacedComponent[] {
  const placements: PlacedComponent[] = [];
  
  let currentX = 0;
  let currentY = 0;
  let rowHeight = 0;

  for (const box of boxes) {
    // If adding this box exceeds maxWidth (and it's not the first in the row), wrap to next row
    if (currentX + box.width > maxWidth && currentX > 0) {
      currentX = 0;
      currentY += rowHeight + gap;
      rowHeight = 0;
    }

    placements.push({ x: currentX, y: currentY });

    // Update row state
    currentX += box.width + gap;
    rowHeight = Math.max(rowHeight, box.height);
  }

  return placements;
}
