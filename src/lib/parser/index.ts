/**
 * SQL Parser entry point for KernelX SQL → ER.
 *
 * Pipeline:
 *   tokenize(sql)         → string[]        (statements)
 *   extractTables(stmts)  → TableSchema[]   (parsed tables)
 *   detectRelationships() → Relationship[]  (derived relationships)
 *
 * Returns a ParseResult: either a DatabaseSchema or a ParseError.
 */

import {
  DatabaseSchema,
  ParseResult,
  TableSchema,
  RoutineSchema,
  Relationship,
  ParseWarning,
  SchemaDiagnostics,
} from '../schema/types';
import { tokenize, Statement } from './tokenizer';
import { extractTables } from './extractTables';
import { detectRelationships } from '../relationships/detect';

/**
 * Compute diagnostics for a parsed schema.
 */
function computeDiagnostics(
  tables: TableSchema[],
  routines: RoutineSchema[],
  relationships: Relationship[],
  warnings: ParseWarning[]
): SchemaDiagnostics {
  let tableCount = 0;
  let viewCount = 0;
  let matViewCount = 0;
  let columnCount = 0;
  let pkCount = 0;
  let fkCount = 0;
  let compositePkCount = 0;
  let compositeFkCount = 0;
  let junctionTableCount = 0;

  const schemaNamesSet = new Set<string>();

  for (const table of tables) {
    if (table.objectType === 'table') tableCount++;
    if (table.objectType === 'view') viewCount++;
    if (table.objectType === 'materialized_view') matViewCount++;
    if (table.schemaName) schemaNamesSet.add(table.schemaName);
    if (table.isJunctionTable) junctionTableCount++;

    columnCount += table.columns.length;
    if (table.primaryKeys.length > 0) pkCount++;
    if (table.primaryKeys.length > 1) compositePkCount++;

    fkCount += table.foreignKeys.length;
    for (const fk of table.foreignKeys) {
      if (fk.columns.length > 1) compositeFkCount++;
    }
  }

  const relationshipCount = relationships.length;
  let selfReferenceCount = 0;
  let directFkRelationshipCount = 0;
  let junctionRelationshipCount = 0;
  for (const rel of relationships) {
    if (rel.isSelfReference) selfReferenceCount++;
    if (rel.throughTable) {
      junctionRelationshipCount++;
    } else {
      directFkRelationshipCount++;
    }
  }

  const unsupportedConstructCount = warnings.filter(
    (w) => w.category === 'unsupported'
  ).length;

  const unresolvedFkCount = warnings.filter(
    (w) => w.category === 'fk-unresolved'
  ).length;

  return {
    tableCount,
    viewCount,
    materializedViewCount: matViewCount,
    routineCount: routines.length,
    columnCount,
    pkCount,
    fkCount,
    compositePkCount,
    compositeFkCount,
    relationshipCount,
    directFkRelationshipCount,
    junctionRelationshipCount,
    selfReferenceCount,
    junctionTableCount,
    schemaNames: Array.from(schemaNamesSet).sort(),
    unsupportedConstructCount,
    unresolvedFkCount,
  };
}

/**
 * Parse SQL and return a ParseResult.
 *
 * Never throws. All errors are captured and returned as ParseError.
 */
export function parseSql(sql: string): ParseResult {
  // Guard: empty input
  if (!sql || sql.trim().length === 0) {
    return {
      ok: false,
      error: {
        message: 'No SQL provided.',
        suggestions: [
          'Paste one or more CREATE TABLE statements.',
          'Or click "Load Example" to see a sample schema.',
        ],
        partial: false,
      },
    };
  }

  let statements: Statement[];
  try {
    statements = tokenize(sql);
  } catch (e) {
    return {
      ok: false,
      error: {
        message: 'Unable to parse SQL: tokenization failed.',
        suggestions: [
          'Check for unclosed string literals or unmatched parentheses.',
          'Ensure your SQL uses standard comment syntax (-- or /* */).',
        ],
        partial: false,
      },
    };
  }

  let tables: TableSchema[];
  let routines: RoutineSchema[];
  let warnings: ParseWarning[];
  try {
    const result = extractTables(statements);
    tables = result.tables;
    routines = result.routines;
    warnings = result.warnings;
  } catch (e) {
    return {
      ok: false,
      error: {
        message: 'Unable to generate diagram.',
        suggestions: [
          'Check CREATE TABLE syntax — each table needs a name and column list.',
          'Ensure parentheses are balanced.',
          'Column definitions should follow the format: name TYPE [constraints].',
        ],
        partial: false,
      },
    };
  }

  if (tables.length === 0) {
    return {
      ok: false,
      error: {
        message: 'No CREATE TABLE statements found.',
        suggestions: [
          'This tool visualizes database schemas.',
          'Paste one or more CREATE TABLE statements.',
          'Supported: PostgreSQL, MySQL, and SQLite syntax.',
          'Or click "Load Example" to see a working sample.',
        ],
        partial: false,
      },
    };
  }

  let relationships: Relationship[];
  try {
    relationships = detectRelationships(tables, warnings);
  } catch (e) {
    // Partial success: return tables without relationships
    relationships = [];
  }

  const diagnostics = computeDiagnostics(tables, routines, relationships, warnings);

  const schema: DatabaseSchema = {
    tables,
    routines,
    relationships,
    warnings,
    diagnostics,
  };

  return { ok: true, schema };
}
