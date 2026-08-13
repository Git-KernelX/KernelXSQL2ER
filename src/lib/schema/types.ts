/**
 * Internal schema model for KernelX SQL → ER.
 * The parser produces this model; the ER renderer consumes it.
 * Nothing in this file depends on SQL syntax or rendering frameworks.
 *
 * v2: Added schemaName, views, warnings, diagnostics, and richer
 *     relationship metadata. All additions are backward-compatible.
 */

// ---------------------------------------------------------------------------
// Column
// ---------------------------------------------------------------------------

/** A single column in a database table. */
export interface Column {
  name: string;
  /** Raw data type as written in SQL, e.g. "UUID", "VARCHAR(255)", "DECIMAL(10,2)" */
  dataType: string;
  isPrimaryKey: boolean;
  isForeignKey: boolean;
  /** true = column is nullable; false = NOT NULL constraint */
  isNullable: boolean;
  isUnique: boolean;
  defaultValue?: string;
  /** Present when this column is a FK (inline or constraint-style) */
  references?: {
    schema?: string;
    table: string;
    column: string;
  };
  /** Generated column expression, if any */
  generatedAs?: string;
  /** Identity column */
  isIdentity?: boolean;
}

// ---------------------------------------------------------------------------
// Constraints
// ---------------------------------------------------------------------------

/** A foreign key constraint (may be composite). */
export interface ForeignKey {
  /** Optional CONSTRAINT name */
  constraintName?: string;
  /** The columns in this table that form the FK. */
  columns: string[];
  /** The referenced schema name (if qualified). */
  refSchema?: string;
  /** The referenced table name. */
  refTable: string;
  /** The referenced columns in the target table. */
  refColumns: string[];
  onDelete?: 'CASCADE' | 'SET NULL' | 'SET DEFAULT' | 'RESTRICT' | 'NO ACTION';
  onUpdate?: 'CASCADE' | 'SET NULL' | 'SET DEFAULT' | 'RESTRICT' | 'NO ACTION';
}

/** A unique constraint (may cover multiple columns). */
export interface UniqueConstraint {
  constraintName?: string;
  columns: string[];
}

// ---------------------------------------------------------------------------
// Routines (Functions / Procedures)
// ---------------------------------------------------------------------------

export type RoutineType = 'function' | 'procedure';

export interface RoutineSchema {
  name: string;
  schemaName?: string;
  qualifiedName: string;
  routineType: RoutineType;
  returnType?: string;
  body?: string;
}

// ---------------------------------------------------------------------------
// Table
// ---------------------------------------------------------------------------

/** Object type for a parsed table. */
export type TableObjectType = 'table' | 'view' | 'materialized_view';

/** A parsed database table, view, or materialized view. */
export interface TableSchema {
  name: string;
  /** Schema name if the SQL used qualified names (e.g. public.users → "public"). */
  schemaName?: string;
  /** Fully-qualified display name, e.g. "public.users". */
  qualifiedName: string;
  columns: Column[];
  /** Column names that form the primary key (supports composite). */
  primaryKeys: string[];
  foreignKeys: ForeignKey[];
  uniqueConstraints: UniqueConstraint[];
  /** Whether this was detected as a junction/associative table. */
  isJunctionTable?: boolean;
  /** Object type: table, view, or materialized view. */
  objectType: TableObjectType;
}

// ---------------------------------------------------------------------------
// Relationship
// ---------------------------------------------------------------------------

/** Cardinality of a relationship between two tables. */
export type Cardinality =
  | 'one-to-one'
  | 'one-to-many'
  | 'many-to-one'
  | 'many-to-many';

/** A detected relationship between two tables. */
export interface Relationship {
  /** Source table qualified name (the one holding the FK). */
  fromTable: string;
  /** Target table qualified name (the referenced one). */
  toTable: string;
  /** The FK column(s) in fromTable. */
  fromColumns: string[];
  /** The referenced column(s) in toTable. */
  toColumns: string[];
  cardinality: Cardinality;
  /**
   * Set when this relationship is the "many-to-many" bridge.
   * The junction table name is stored for display purposes.
   */
  throughTable?: string;
  /** Whether the FK column(s) are nullable (optional relationship). */
  isOptional?: boolean;
  /** The CONSTRAINT name, if present in SQL. */
  constraintName?: string;
  /** ON DELETE action */
  onDelete?: string;
  /** ON UPDATE action */
  onUpdate?: string;
  /** True when source and target are the same table. */
  isSelfReference?: boolean;
}

// ---------------------------------------------------------------------------
// Warnings / Diagnostics
// ---------------------------------------------------------------------------

/** Severity of a parse warning. */
export type WarningSeverity = 'info' | 'warning' | 'error';

/** A non-fatal parse warning (unsupported construct, etc.) */
export interface ParseWarning {
  severity: WarningSeverity;
  category: 'unsupported' | 'validation' | 'info' | 'fk-unresolved';
  message: string;
  context?: string;
  statement?: string;
  line?: number;
}

/** Aggregate statistics from parsing. */
export interface SchemaDiagnostics {
  tableCount: number;
  viewCount: number;
  materializedViewCount: number;
  routineCount: number;
  columnCount: number;
  pkCount: number;
  fkCount: number;
  compositePkCount: number;
  compositeFkCount: number;
  relationshipCount: number;
  directFkRelationshipCount: number;
  junctionRelationshipCount: number;
  selfReferenceCount: number;
  junctionTableCount: number;
  schemaNames: string[];
  unsupportedConstructCount: number;
  unresolvedFkCount: number;
}

// ---------------------------------------------------------------------------
// Top-level schema result
// ---------------------------------------------------------------------------

/** The top-level result from the SQL parser. */
export interface DatabaseSchema {
  tables: TableSchema[];
  routines: RoutineSchema[];
  relationships: Relationship[];
  warnings: ParseWarning[];
  diagnostics: SchemaDiagnostics;
}

// ---------------------------------------------------------------------------
// Parser result types
// ---------------------------------------------------------------------------

/** Returned when parsing fails completely or partially. */
export interface ParseError {
  message: string;
  /** Human-readable suggestions for fixing the SQL. */
  suggestions: string[];
  /** True if we got a partial result despite errors. */
  partial: boolean;
}

/** Union type for the parser result. */
export type ParseResult =
  | { ok: true; schema: DatabaseSchema }
  | { ok: false; error: ParseError };
