/**
 * Column definition and constraint extractor for KernelX SQL → ER.
 *
 * Parses the body of a CREATE TABLE statement (the content between the
 * outer parentheses) into Column and ForeignKey objects.
 *
 * Supports:
 *  - Column definitions: name TYPE [NOT NULL] [PRIMARY KEY] [UNIQUE] [DEFAULT val] [REFERENCES t(c)]
 *  - Table-level PRIMARY KEY (col, col, ...)
 *  - Table-level FOREIGN KEY (col) REFERENCES table(col)
 *  - Table-level UNIQUE (col, col, ...)
 *  - Graceful skipping of CHECK, INDEX, KEY constraints
 */

import { Column, ForeignKey, UniqueConstraint } from '../schema/types';
import { parseQualifiedName } from './extractTables';

const ID_PART = '(?:[A-Za-z0-9_$]+|"[^"]+"|`[^`]+`|\\[[^\\]]+\\])';
const TABLE_NAME = `(${ID_PART}(?:\\.${ID_PART})?)`;

export interface ExtractedTableBody {
  columns: Column[];
  primaryKeys: string[];
  foreignKeys: ForeignKey[];
  uniqueConstraints: UniqueConstraint[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Extract the text between the first '(' and the matching ')'. */
export function extractTableBody(stmt: string): string | null {
  const start = stmt.indexOf('(');
  if (start === -1) return null;

  let depth = 0;
  let end = -1;

  for (let i = start; i < stmt.length; i++) {
    if (stmt[i] === '(') depth++;
    else if (stmt[i] === ')') {
      depth--;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }

  if (end === -1) return null;
  return stmt.slice(start + 1, end);
}

/**
 * Split the table body into individual clause strings.
 * Splits on commas that are NOT inside nested parentheses.
 */
function splitClauses(body: string): string[] {
  const clauses: string[] = [];
  let current = '';
  let depth = 0;

  for (const ch of body) {
    if (ch === '(') {
      depth++;
      current += ch;
    } else if (ch === ')') {
      depth--;
      current += ch;
    } else if (ch === ',' && depth === 0) {
      const trimmed = current.trim();
      if (trimmed) clauses.push(trimmed);
      current = '';
    } else {
      current += ch;
    }
  }
  const trimmed = current.trim();
  if (trimmed) clauses.push(trimmed);

  return clauses;
}

/** Normalize a string: collapse whitespace, uppercase for keyword matching. */
function norm(s: string): string {
  return s.replace(/\s+/g, ' ').trim().toUpperCase();
}

/** Parse a parenthesised column list like "(col1, col2)" into an array of names. */
function parseColumnList(s: string): string[] {
  const match = s.match(/\(([^)]+)\)/);
  if (!match) return [];
  return match[1]
    .split(',')
    .map((c) => c.trim().replace(/^["'`]|["'`]$/g, ''))
    .filter(Boolean);
}

/** Unquote an identifier (backticks, double-quotes, square brackets). */
function unquote(id: string): string {
  return id.trim().replace(/^["`\[]|["`\]]$/g, '');
}

// ---------------------------------------------------------------------------
// Data type extraction
// ---------------------------------------------------------------------------

/**
 * Extract the data type from a column definition string.
 * The definition looks like: name TYPE [modifiers...]
 * We need to capture the type including any parenthesised size, e.g. VARCHAR(255).
 */
function extractDataType(afterName: string): string {
  // afterName is the part of the clause after the column name
  // It may start with the type, e.g. "VARCHAR(255) NOT NULL"
  const trimmed = afterName.trim();
  // Match a type token optionally followed by (size, precision)
  const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*(?:\s*\([^)]*\))?)/);
  if (!match) return 'UNKNOWN';
  // Normalize the type: uppercase, collapse internal whitespace
  return match[1].replace(/\s+/g, '').toUpperCase();
}

// ---------------------------------------------------------------------------
// Main clause parsers
// ---------------------------------------------------------------------------

/** Returns true if clause is a table-level constraint (not a column def). */
function isTableConstraint(upperClause: string): boolean {
  return (
    upperClause.startsWith('PRIMARY KEY') ||
    upperClause.startsWith('FOREIGN KEY') ||
    upperClause.startsWith('UNIQUE') ||
    upperClause.startsWith('CONSTRAINT') ||
    upperClause.startsWith('INDEX') ||
    upperClause.startsWith('KEY') ||
    upperClause.startsWith('CHECK')
  );
}

/** Parse a table-level PRIMARY KEY clause. */
function parsePrimaryKeyConstraint(clause: string): string[] {
  // e.g. PRIMARY KEY (id) or PRIMARY KEY (student_id, course_id)
  // or CONSTRAINT pk_name PRIMARY KEY (cols)
  return parseColumnList(clause);
}

/** Parse a table-level FOREIGN KEY clause. */
function parseForeignKeyConstraint(clause: string): ForeignKey | null {
  // e.g. FOREIGN KEY (student_id) REFERENCES students(id)
  // or CONSTRAINT fk_name FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE

  // Extract CONSTRAINT name if present
  let constraintName: string | undefined;
  const constraintMatch = clause.match(
    /CONSTRAINT\s+(?:["'`\[](.*?)["'`\]]|(\S+))\s+/i
  );
  if (constraintMatch) {
    constraintName = constraintMatch[1] || constraintMatch[2];
  }

  // Normalize: strip CONSTRAINT name prefix for further parsing
  const withoutConstraint = clause.replace(
    /CONSTRAINT\s+(?:["'`\[].*?["'`\]]|\S+)\s+/i,
    ''
  );

  const fkMatch = withoutConstraint.match(
    new RegExp(`FOREIGN\\s+KEY\\s*(\\([^)]+\\))\\s+REFERENCES\\s+${TABLE_NAME}(?:\\s*\\([^)]+\\))?`, 'i')
  );
  if (!fkMatch) return null;

  const columns = parseColumnList(fkMatch[1]);
  const rawRef = fkMatch[2];
  
  // Extract target columns if present. The 3rd capture group might be the target columns,
  // but since we changed the regex, let's extract them properly.
  // Actually, the easiest way is to use a new match for the ref columns to avoid capture group renumbering issues with `(?:)`
  const refColsMatch = withoutConstraint.match(new RegExp(`REFERENCES\\s+${TABLE_NAME}\\s*(\\([^)]+\\))`, 'i'));
  const refColumns = refColsMatch ? parseColumnList(refColsMatch[2]) : [];

  if (columns.length === 0 || rawRef === '')
    return null;

  // Parse schema-qualified reference
  const { schema: refSchema, table: refTable } = parseQualifiedName(rawRef);

  // Extract ON DELETE / ON UPDATE actions
  const upperClause = clause.toUpperCase();
  const onDeleteMatch = upperClause.match(/ON\s+DELETE\s+(CASCADE|SET\s+NULL|SET\s+DEFAULT|RESTRICT|NO\s+ACTION)/);
  const onUpdateMatch = upperClause.match(/ON\s+UPDATE\s+(CASCADE|SET\s+NULL|SET\s+DEFAULT|RESTRICT|NO\s+ACTION)/);

  type FKAction = 'CASCADE' | 'SET NULL' | 'SET DEFAULT' | 'RESTRICT' | 'NO ACTION';
  const normalizeAction = (s: string): FKAction =>
    s.replace(/\s+/g, ' ').trim() as FKAction;

  return {
    constraintName,
    columns,
    refSchema,
    refTable,
    refColumns,
    onDelete: onDeleteMatch ? normalizeAction(onDeleteMatch[1]) : undefined,
    onUpdate: onUpdateMatch ? normalizeAction(onUpdateMatch[1]) : undefined,
  };
}

/** Parse a table-level UNIQUE constraint. */
function parseUniqueConstraint(clause: string): UniqueConstraint | null {
  const cols = parseColumnList(clause);
  if (cols.length === 0) return null;
  return { columns: cols };
}

// ---------------------------------------------------------------------------
// Inline REFERENCES parser (for column definitions)
// ---------------------------------------------------------------------------

/**
 * Parse an inline REFERENCES clause from a column definition.
 * e.g. "student_id UUID REFERENCES students(id)"
 *                                    ^^^^^^^^^^^^^^^^^^^^^^^^
 */
function parseInlineReferences(
  clause: string
): { schema?: string; table: string; column: string } | undefined {
  const match = clause.match(
    new RegExp(`REFERENCES\\s+${TABLE_NAME}\\s*(?:\\(([^)]+)\\))?`, 'i')
  );
  if (!match) return undefined;

  const rawRef = match[1];
  const column = match[2] ? unquote(match[2].trim()) : 'id'; // default to 'id'

  // Parse schema-qualified reference
  const { schema, table } = parseQualifiedName(rawRef);

  return { schema, table, column };
}

// ---------------------------------------------------------------------------
// Column definition parser
// ---------------------------------------------------------------------------

/**
 * Parse a single column definition clause into a Column object.
 * Returns null if the clause is not a recognizable column definition.
 */
function parseColumnDef(clause: string): Column | null {
  const trimmed = clause.trim();
  // Split on whitespace to get tokens
  // The first token is the column name, second is the data type
  const tokenMatch = trimmed.match(
    /^([\"'`\[]?[A-Za-z0-9_]+[\"'`\]]?)\s+([\s\S]*)/
  );
  if (!tokenMatch) return null;

  const name = unquote(tokenMatch[1]);
  const rest = tokenMatch[2].trim();

  // Extract data type (handles VARCHAR(255), DECIMAL(10,2), etc.)
  const dataType = extractDataType(rest);

  const upperRest = norm(rest);
  const upperClause = norm(trimmed);

  // Modifiers
  const isPrimaryKey = /\bPRIMARY\s+KEY\b/.test(upperRest);
  const isNullable = !/\bNOT\s+NULL\b/.test(upperRest);
  const isUnique = /\bUNIQUE\b/.test(upperRest);
  const isForeignKey = /\bREFERENCES\b/.test(upperRest);

  // Default value
  let defaultValue: string | undefined;
  const defaultMatch = upperRest.match(/\bDEFAULT\s+('(?:[^'\\]|\\.)*'|\S+)/i);
  if (defaultMatch) {
    // Find the actual value in original case
    const originalMatch = rest.match(/\bDEFAULT\s+('(?:[^'\\]|\\.)*'|\S+)/i);
    defaultValue = originalMatch ? originalMatch[1] : defaultMatch[1];
  }

  // Inline references
  const references = isForeignKey ? parseInlineReferences(rest) : undefined;

  // Sanity check: skip if name looks like a SQL keyword (common table constraint)
  const SQL_KEYWORDS = new Set([
    'PRIMARY',
    'FOREIGN',
    'UNIQUE',
    'CHECK',
    'CONSTRAINT',
    'INDEX',
    'KEY',
  ]);
  if (SQL_KEYWORDS.has(name.toUpperCase())) return null;

  void upperClause; // suppress unused warning

  return {
    name,
    dataType,
    isPrimaryKey,
    isForeignKey,
    isNullable,
    isUnique,
    defaultValue,
    references,
  };
}

// ---------------------------------------------------------------------------
// Main export
// ---------------------------------------------------------------------------

/**
 * Parse the body of a CREATE TABLE statement (content between outer parens)
 * into columns, primary keys, foreign keys, and unique constraints.
 */
export function parseTableBody(body: string): ExtractedTableBody {
  const clauses = splitClauses(body);

  const columns: Column[] = [];
  const primaryKeys: string[] = [];
  const foreignKeys: ForeignKey[] = [];
  const uniqueConstraints: UniqueConstraint[] = [];
  // Track inline PKs and FKs for later reconciliation
  const inlinePkCols: string[] = [];
  const inlineFkCols: Map<string, ForeignKey> = new Map();

  for (const clause of clauses) {
    const upper = norm(clause);

    // Skip empty
    if (!upper) continue;

    // ---- Table-level constraints ----

    // Handle CONSTRAINT prefix
    const workingUpper = upper.replace(/^CONSTRAINT\s+(?:["'`\[].*?["'`\]]|\S+)\s+/i, '');

    if (workingUpper.startsWith('PRIMARY KEY')) {
      const cols = parsePrimaryKeyConstraint(clause);
      primaryKeys.push(...cols);
      continue;
    }

    if (workingUpper.startsWith('FOREIGN KEY')) {
      const fk = parseForeignKeyConstraint(clause);
      if (fk) foreignKeys.push(fk);
      continue;
    }

    if (
      workingUpper.startsWith('UNIQUE') &&
      workingUpper.includes('(')
    ) {
      const uc = parseUniqueConstraint(clause);
      if (uc) uniqueConstraints.push(uc);
      continue;
    }

    if (
      workingUpper.startsWith('CHECK') ||
      workingUpper.startsWith('INDEX') ||
      (workingUpper.startsWith('KEY') && workingUpper.includes('('))
    ) {
      // Skip gracefully
      continue;
    }

    // ---- Column definition ----
    const col = parseColumnDef(clause);
    if (col) {
      columns.push(col);

      // Accumulate inline PKs
      if (col.isPrimaryKey) {
        inlinePkCols.push(col.name);
      }

      // Accumulate inline FKs
      if (col.isForeignKey && col.references) {
        const fk: ForeignKey = {
          columns: [col.name],
          refSchema: col.references.schema,
          refTable: col.references.table,
          refColumns: [col.references.column],
        };
        inlineFkCols.set(col.name, fk);
        foreignKeys.push(fk);
      }
    }
  }

  // If no table-level PRIMARY KEY was found, use the inline ones
  if (primaryKeys.length === 0 && inlinePkCols.length > 0) {
    primaryKeys.push(...inlinePkCols);
  }

  return { columns, primaryKeys, foreignKeys, uniqueConstraints };
}
