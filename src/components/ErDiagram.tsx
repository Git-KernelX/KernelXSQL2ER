'use client';

/**
 * ErDiagram — React Flow canvas for KernelX SQL → ER.
 *
 * Renders the ER diagram from a DatabaseSchema using:
 * - Custom TableNode for entity cards
 * - Dagre for automatic layout
 * - React Flow for zoom, pan, fit, interactive edges
 *
 * Exposes a ref handle so the parent can trigger fitView and get the
 * container DOM element for export.
 */

import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  NodeProps,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  useNodesState,
  useEdgesState,
  type Edge,
  type Node,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';

import { computeLayout, type TableNodeData } from '../lib/layout/dagre';
import { DatabaseSchema, TableSchema } from '../lib/schema/types';
import { TableNode, type TableNodeType } from './TableNode';
import { ViewNode } from './ViewNode';
import { RoutineNode } from './RoutineNode';
import { SearchBar } from './SearchBar';
import { SchemaInspector } from './SchemaInspector';
import { OrthogonalEdge } from './OrthogonalEdge';
import { SubjectAreaNode } from './SubjectAreaNode';

// Node types registry — must be stable (defined outside render)
const nodeTypes = {
  tableNode: TableNode as React.ComponentType<NodeProps<TableNodeType>>,
  viewNode: ViewNode,
  routineNode: RoutineNode,
  subjectArea: SubjectAreaNode,
} as const;

const edgeTypes = {
  orthogonal: OrthogonalEdge,
} as const;

// ---------------------------------------------------------------------------
// Handle type (exposed to parent via forwardRef)
// ---------------------------------------------------------------------------

export interface ErDiagramHandle {
  /** Returns the wrapper element for html-to-image export */
  getContainerElement: () => HTMLDivElement | null;
  /** Trigger a fit-to-screen animation */
  fitView: () => void;
}

// ---------------------------------------------------------------------------
// Inner component (needs ReactFlow context via provider)
// ---------------------------------------------------------------------------

interface ErDiagramInnerProps {
  schema: DatabaseSchema;
  containerRef: React.RefObject<HTMLDivElement | null>;
  onFitViewReady: (fn: () => void) => void;
}

function ErDiagramInner({
  schema,
  containerRef,
  onFitViewReady,
}: ErDiagramInnerProps) {
  const { fitView } = useReactFlow();
  const [nodes, setNodes, onNodesChange] = useNodesState<Node<TableNodeData>>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);

  // Focus and Inspector State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedObject, setSelectedObject] = useState<TableSchema | RoutineSchema | null>(null);

  // Expose fitView to parent via callback
  useEffect(() => {
    onFitViewReady(() => {
      fitView({ padding: 0.15, duration: 400 });
    });
  }, [fitView, onFitViewReady]);

  // Recompute layout whenever schema changes
  useEffect(() => {
    if (schema.tables.length === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setNodes([]);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setEdges([]);
      return;
    }
    const layout = computeLayout(schema);
    setNodes(layout.nodes);
    setEdges(layout.edges);

    // Let the DOM settle, then fit view
    requestAnimationFrame(() => {
      fitView({ padding: 0.15, duration: 400 });
    });
  }, [schema, fitView]);

  const onInit = useCallback(() => {
    if (schema.tables.length > 0) {
      fitView({ padding: 0.15 });
    }
  }, [fitView, schema.tables.length]);

  const handleSearch = useCallback((query: string) => {
    setSearchQuery(query.toLowerCase());
  }, []);

  const handleClearSearch = useCallback(() => {
    setSearchQuery('');
  }, []);

  // When search query changes, highlight matching nodes
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setNodes(nds =>
      nds.map(node => {
        if (!searchQuery) {
          return { ...node, style: { opacity: 1 } };
        }
        
        // Match table name or any column name (or routine name)
        const match = 
          (node.data.tableName && (node.data.tableName as string).toLowerCase().includes(searchQuery)) ||
          (node.data.columns && (node.data.columns as any[]).some(c => c.name.toLowerCase().includes(searchQuery))) ||
          (node.data.routineName && (node.data.routineName as string).toLowerCase().includes(searchQuery));
          
        return {
          ...node,
          style: { opacity: match ? 1 : 0.2 },
        };
      })
    );
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEdges(eds => 
      eds.map(edge => ({
        ...edge,
        style: { ...edge.style, opacity: searchQuery ? 0.2 : 1 }
      }))
    );
  }, [searchQuery]);

  const onNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
    const table = schema.tables.find(t => t.qualifiedName === node.id);
    if (table) {
      setSelectedObject(table);
      return;
    }
    const routine = schema.routines?.find(r => r.qualifiedName === node.id);
    if (routine) {
      setSelectedObject(routine);
    }
  }, [schema.tables, schema.routines]);

  const handleCloseInspector = useCallback(() => {
    setSelectedObject(null);
  }, []);

  const isLargeGraph = schema.tables.length > 30;

  return (
    <div ref={containerRef} className="w-full h-full relative">
      {/* Absolute Overlays */}
      <div className="absolute top-4 left-4 z-10 flex flex-col gap-2">
        <SearchBar onSearch={handleSearch} onClear={handleClearSearch} />
      </div>

      <SchemaInspector 
        object={selectedObject} 
        relationships={schema.relationships} 
        isOpen={selectedObject !== null} 
        onClose={handleCloseInspector} 
      />

      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onInit={onInit}
        onNodeClick={onNodeClick}
        onPaneClick={handleCloseInspector}
        fitView
        fitViewOptions={{ padding: 0.15 }}
        minZoom={0.05}
        maxZoom={3}
        proOptions={{ hideAttribution: true }}
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={20}
          size={1}
          color="#1e293b"
        />
        <Controls
          showInteractive={false}
          className="!shadow-lg !bottom-4 !left-auto !right-4"
        />
        {isLargeGraph && (
          <MiniMap 
            nodeColor="#334155" 
            maskColor="rgba(15, 23, 42, 0.7)" 
            className="!bg-slate-900 border border-slate-700 shadow-xl rounded-md overflow-hidden !bottom-16 !right-4" 
          />
        )}
      </ReactFlow>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Public component (provides the ReactFlow context)
// ---------------------------------------------------------------------------

interface ErDiagramProps {
  schema: DatabaseSchema | null;
  className?: string;
}

export const ErDiagram = forwardRef<ErDiagramHandle, ErDiagramProps>(
  function ErDiagram({ schema, className = '' }, ref) {
    const containerRef = useRef<HTMLDivElement>(null);
    // Store the fitView function from the inner component
    const fitViewFnRef = useRef<(() => void) | null>(null);

    const handleFitViewReady = useCallback((fn: () => void) => {
      fitViewFnRef.current = fn;
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        getContainerElement: () => containerRef.current,
        fitView: () => fitViewFnRef.current?.(),
      }),
      []
    );

    const activeSchema: DatabaseSchema = schema ?? { 
      tables: [], 
      relationships: [], 
      warnings: [],
      diagnostics: {
        tableCount: 0,
        viewCount: 0,
        materializedViewCount: 0,
        columnCount: 0,
        relationshipCount: 0,
        pkCount: 0,
        fkCount: 0,
        compositePkCount: 0,
        compositeFkCount: 0,
        junctionTableCount: 0,
        selfReferenceCount: 0,
        directFkRelationshipCount: 0,
        junctionRelationshipCount: 0,
        unsupportedConstructCount: 0,
        unresolvedFkCount: 0,
        schemaNames: []
      }
    };

    return (
      <div className={`w-full h-full relative ${className}`}>
        <ReactFlowProvider>
          <ErDiagramInner
            schema={activeSchema}
            containerRef={containerRef}
            onFitViewReady={handleFitViewReady}
          />
        </ReactFlowProvider>
      </div>
    );
  }
);
