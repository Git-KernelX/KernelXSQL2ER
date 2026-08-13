/**
 * CREATE TABLE / VIEW extractor for KernelX SQL → ER.
 *
 * Given a list of normalized SQL statements, identifies and parses
 * CREATE TABLE statements into TableSchema objects.
 *
 * v2 additions:
 *   - Schema-qualified table names: schema.table or "schema".table
 *   - CREATE VIEW and CREATE MATERIALIZED VIEW detection
 *   - Graceful skipping of unsupported constructs with ParseWarning
 */

import { TableSchema, TableObjectType, ParseWarning } from '../schema/types';
import { extractTableBody, parseTableBody } from './extractColumns';
import { Statement } from './tokenizer';

// ---------------------------------------------------------------------------
// Regexes
// ---------------------------------------------------------------------------

const ID_PART = '(?:[A-Za-z0-9_$]+|"[^"]+"|`[^`]+`|\\[[^\\]]+\\])';
const TABLE_NAME = `(${ID_PART}(?:\\.${ID_PART})?)`;

/**
 * Matches CREATE [TEMPORARY] TABLE [IF NOT EXISTS] [schema.]name
 * Supports: unquoted, "quoted", `backtick`, and [bracket] identifiers.
 */
const CREATE_TABLE_RE = new RegExp(
  `^CREATE\\s+(?:(?:GLOBAL\\s+|LOCAL\\s+)?(?:TEMPORARY|TEMP)\\s+|UNLOGGED\\s+)*TABLE\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?${TABLE_NAME}`, 'i'
);

/**
 * Matches CREATE [OR REPLACE] VIEW [schema.]name
 */
const CREATE_VIEW_RE = new RegExp(
  `^CREATE\\s+(?:OR\\s+REPLACE\\s+)?(?:RECURSIVE\\s+)?VIEW\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?${TABLE_NAME}`, 'i'
);

/**
 * Matches CREATE MATERIALIZED VIEW [schema.]name
 */
const CREATE_MAT_VIEW_RE = new RegExp(
  `^CREATE\\s+(?:OR\\s+REPLACE\\s+)?MATERIALIZED\\s+VIEW\\s+(?:IF\\s+NOT\\s+EXISTS\\s+)?${TABLE_NAME}`, 'i'
);

// Matches: CREATE FUNCTION my_func OR CREATE OR REPLACE FUNCTION
const CREATE_FUNCTION_RE = new RegExp(
  `^CREATE\\s+(?:OR\\s+REPLACE\\s+)?FUNCTION\\s+${TABLE_NAME}`, 'i'
);

// Matches: CREATE PROCEDURE my_proc OR CREATE OR REPLACE PROCEDURE
const CREATE_PROCEDURE_RE = new RegExp(
  `^CREATE\\s+(?:OR\\s+REPLACE\\s+)?PROCEDURE\\s+${TABLE_NAME}`, 'i'
);

// Constructs we recognize and skip gracefully
const SKIP_PATTERNS: Array<{ pattern: RegExp; category: string }> = [
  { pattern: /^CREATE\s+(?:OR\s+REPLACE\s+)?TRIGGER/i, category: 'trigger' },
  { pattern: /^CREATE\s+(?:OR\s+REPLACE\s+)?RULE/i, category: 'rule' },
  { pattern: /^CREATE\s+SEQUENCE/i, category: 'sequence' },
  { pattern: /^CREATE\s+(?:UNIQUE\s+)?INDEX/i, category: 'index' },
  { pattern: /^CREATE\s+TYPE/i, category: 'type' },
  { pattern: /^CREATE\s+DOMAIN/i, category: 'domain' },
  { pattern: /^CREATE\s+SCHEMA/i, category: 'schema-decl' },
  { pattern: /^CREATE\s+EXTENSION/i, category: 'extension' },
  { pattern: /^CREATE\s+(?:OR\s+REPLACE\s+)?AGGREGATE/i, category: 'aggregate' },
  { pattern: /^CREATE\s+OPERATOR/i, category: 'operator' },
  { pattern: /^CREATE\s+CAST/i, category: 'cast' },
  { pattern: /^CREATE\s+COLLATION/i, category: 'collation' },
  { pattern: /^ALTER\s+/i, category: 'alter' },
  { pattern: /^DROP\s+/i, category: 'drop' },
  { pattern: /^GRANT\s+/i, category: 'grant' },
  { pattern: /^REVOKE\s+/i, category: 'revoke' },
  { pattern: /^COMMENT\s+/i, category: 'comment' },
  { pattern: /^SET\s+/i, category: 'set' },
  { pattern: /^BEGIN/i, category: 'transaction' },
  { pattern: /^COMMIT/i, category: 'transaction' },
  { pattern: /^ROLLBACK/i, category: 'transaction' },
  { pattern: /^INSERT\s+/i, category: 'dml' },
  { pattern: /^UPDATE\s+/i, category: 'dml' },
  { pattern: /^DELETE\s+/i, category: 'dml' },
  { pattern: /^SELECT\s+/i, category: 'query' },
  { pattern: /^WITH\s+/i, category: 'query' },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Strip quotes from an identifier. */
function unquoteIdent(id: string): string {
  return id.trim().replace(/^["'`\[]|["'`\]]$/g, '');
}

/**
 * Parse a possibly schema-qualified identifier like:
 *   public.users  → { schema: 'public', table: 'users' }
 *   "my schema"."my table"  → { schema: 'my schema', table: 'my table' }
 *   users  → { schema: undefined, table: 'users' }
 */
export function parseQualifiedName(raw: string): { schema?: string; table: string } {
  // Try to split on the LAST dot that is not inside quotes
  let inQuote: string | null = null;
  let lastDotOutside = -1;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (inQuote) {
      if (ch === inQuote || (inQuote === '[' && ch === ']')) {
        inQuote = null;
      }
    } else {
      if (ch === '"' || ch === '`' || ch === '[' || ch === "'") {
        inQuote = ch;
      } else if (ch === '.') {
        lastDotOutside = i;
      }
    }
  }

  if (lastDotOutside === -1) {
    return { table: unquoteIdent(raw) };
  }

  const schema = unquoteIdent(raw.slice(0, lastDotOutside));
  const table = unquoteIdent(raw.slice(lastDotOutside + 1));
  return { schema, table };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Whether a statement is a CREATE TABLE statement. */
export function isCreateTable(stmt: string): boolean {
  return /^CREATE\s+(?:(?:GLOBAL\s+|LOCAL\s+)?(?:TEMPORARY|TEMP)\s+|UNLOGGED\s+)*TABLE\b/i.test(stmt.trimStart());
}

/** Whether a statement is a CREATE VIEW statement. */
export function isCreateView(stmt: string): boolean {
  return /^CREATE\s+(?:OR\s+REPLACE\s+)?(?:RECURSIVE\s+)?VIEW\b/i.test(stmt.trimStart());
}

/** Whether a statement is a CREATE MATERIALIZED VIEW statement. */
export function isCreateMatView(stmt: string): boolean {
  return /^CREATE\s+(?:OR\s+REPLACE\s+)?MATERIALIZED\s+VIEW\b/i.test(stmt.trimStart());
}

/**
 * Parse a single CREATE TABLE statement into a TableSchema.
 * Returns null if not recognizable.
 */
export function parseCreateTable(stmt: string): TableSchema | null {
  const nameMatch = stmt.match(CREATE_TABLE_RE);
  if (!nameMatch) return null;

  const { schema, table } = parseQualifiedName(nameMatch[1]);
  const qualifiedName = schema ? `${schema}.${table}` : table;

  const body = extractTableBody(stmt);
  if (body === null) return null;

  const { columns, primaryKeys, foreignKeys, uniqueConstraints } = parseTableBody(body);

  return {
    name: table,
    schemaName: schema,
    qualifiedName,
    columns,
    primaryKeys,
    foreignKeys,
    uniqueConstraints,
    objectType: 'table',
    isJunctionTable: false, // computed later
  };
}

/**
 * Parse a CREATE VIEW statement into a minimal TableSchema.
 * Views have no columns extracted (AS SELECT ... is not parsed).
 */
function parseCreateView(
  stmt: string,
  type: TableObjectType
): TableSchema | null {
  const re = type === 'materialized_view' ? CREATE_MAT_VIEW_RE : CREATE_VIEW_RE;
  const nameMatch = stmt.match(re);
  if (!nameMatch) return null;

  const { schema, table } = parseQualifiedName(nameMatch[1]);
  const qualifiedName = schema ? `${schema}.${table}` : table;

  return {
    name: table,
    schemaName: schema,
    qualifiedName,
    columns: [],
    primaryKeys: [],
    foreignKeys: [],
    uniqueConstraints: [],
    objectType: type,
    isJunctionTable: false,
  };
}

export interface ExtractTablesResult {
  tables: TableSchema[];
  routines: RoutineSchema[];
  warnings: ParseWarning[];
}

/**
 * Extract all TableSchema objects from a list of SQL statements.
 *
 * - Parses CREATE TABLE statements fully.
 * - Parses CREATE VIEW and CREATE MATERIALIZED VIEW as stub entries.
 * - Emits ParseWarning for skipped but recognized constructs.
 * - Silently ignores unrecognized statements (treated as unknown).
 */
export function extractTables(statements: Statement[]): ExtractTablesResult {
  const tables: TableSchema[] = [];
  const routines: RoutineSchema[] = [];
  const warnings: ParseWarning[] = [];

  for (const { text: stmt, startLine } of statements) {
    const normalized = stmt.trimStart();

    // --- CREATE TABLE ---
    if (isCreateTable(normalized)) {
      const table = parseCreateTable(normalized);
      if (table) {
        tables.push(table);
      } else {
        warnings.push({
          severity: 'warning',
          message: 'Could not parse CREATE TABLE statement',
          context: normalized.slice(0, 120),
          statement: normalized,
          line: startLine,
          category: 'unsupported',
        });
      }
      continue;
    }

    if (isCreateMatView(normalized)) {
      const view = parseCreateView(normalized, 'materialized_view');
      if (view) tables.push(view);
      continue;
    }

    if (isCreateView(normalized)) {
      const view = parseCreateView(normalized, 'view');
      if (view) tables.push(view);
      continue;
    }

    // --- CREATE FUNCTION ---
    if (CREATE_FUNCTION_RE.test(normalized)) {
      const match = normalized.match(CREATE_FUNCTION_RE);
      if (match) {
        const { schema, table } = parseQualifiedName(match[1]);
        routines.push({
          name: table,
          schemaName: schema,
          qualifiedName: schema ? `${schema}.${table}` : table,
          routineType: 'function',
        });
      }
      continue;
    }

    // --- CREATE PROCEDURE ---
    if (CREATE_PROCEDURE_RE.test(normalized)) {
      const match = normalized.match(CREATE_PROCEDURE_RE);
      if (match) {
        const { schema, table } = parseQualifiedName(match[1]);
        routines.push({
          name: table,
          schemaName: schema,
          qualifiedName: schema ? `${schema}.${table}` : table,
          routineType: 'procedure',
        });
      }
      continue;
    }

    // --- Recognized-but-skipped constructs ---
    const skipped = SKIP_PATTERNS.find((p) => p.pattern.test(normalized));
    if (skipped) {
      // Explicitly suppressed to reduce warning noise
      continue;
    }

    // --- Truly unrecognized ---
    // Don't emit warnings for empty/whitespace-only statements
    if (normalized.length > 5) {
      warnings.push({
        severity: 'info',
        message: 'Unrecognized SQL statement (skipped)',
        context: normalized.slice(0, 80),
        statement: normalized,
        line: startLine,
        category: 'unsupported',
      });
    }
  }

  return { tables, routines, warnings };
}
