/**
 * Relationship detection for KernelX SQL → ER.
 *
 * Analyzes foreign keys across all parsed tables to derive:
 *   - one-to-one
 *   - one-to-many / many-to-one
 *   - many-to-many (inferred via junction tables)
 *
 * Strategy:
 *  1. Each FK column in table A referencing table B creates a directed edge A → B.
 *  2. Default cardinality: one-to-many (one row in B referenced by many rows in A).
 *  3. If the FK column is itself part of the primary key, infer one-to-one.
 *  4. If a table looks like a junction table (all FKs, no real payload columns),
 *     mark the pair as many-to-many.
 */

import { Cardinality, ForeignKey, Relationship, TableSchema, ParseWarning } from '../schema/types';

// ---------------------------------------------------------------------------
// Junction table detection
// ---------------------------------------------------------------------------

/**
 * Returns true if the table appears to be a junction/association table.
 *
 * Heuristic: a table is a junction table when:
 *   - It has at least 2 foreign keys.
 *   - All (or nearly all) non-PK columns are FK columns.
 *   - It has no more than 2 "extra" non-FK columns beyond the PKs.
 */
function isJunctionTable(table: TableSchema): boolean {
  if (table.foreignKeys.length < 2) return false;

  const fkColSet = new Set<string>();
  for (const fk of table.foreignKeys) {
    for (const col of fk.columns) fkColSet.add(col);
  }

  // Count columns that are neither FK columns nor the primary key
  const extraCols = table.columns.filter(
    (col) =>
      !fkColSet.has(col.name) &&
      !table.primaryKeys.includes(col.name) &&
      // don't count cols that ARE pk AND fk (composite junction pks)
      !col.isPrimaryKey
  );

  // Allow up to 2 extra columns (e.g., a timestamp or status field)
  return extraCols.length <= 2;
}

// ---------------------------------------------------------------------------
// Cardinality inference
// ---------------------------------------------------------------------------

/**
 * Infer cardinality for a single FK.
 *
 * @param table     The table that holds the FK.
 * @param fk        The foreign key being evaluated.
 * @param junctionTableNames Set of tables already identified as junction tables (qualified).
 */
function inferCardinality(
  table: TableSchema,
  fk: ForeignKey,
  junctionTableNames: Set<string>
): Cardinality {
  if (junctionTableNames.has(table.qualifiedName)) {
    // Junction tables themselves carry the many-to-many edges —
    // their individual FK edges will be omitted in favor of synthetic edges.
    return 'many-to-many';
  }

  // If every FK column is also part of the primary key → one-to-one
  const allFkColsArePk = fk.columns.every((col) =>
    table.primaryKeys.includes(col)
  );
  if (allFkColsArePk && table.primaryKeys.length === fk.columns.length) {
    return 'one-to-one';
  }

  // Default: this table (many side) references another table (one side)
  return 'many-to-one';
}

// ---------------------------------------------------------------------------
// Main export
// ---------------------------------------------------------------------------

/**
 * Detect all relationships between tables based on their foreign keys.
 *
 * Returns a Relationship[] that the ER renderer can use directly.
 */
export function detectRelationships(
  tables: TableSchema[],
  warnings: ParseWarning[]
): Relationship[] {
  if (tables.length === 0) return [];

  // Build maps for quick lookup.
  // We index by qualifiedName ("schema.table" or "table").
  // If a table is unqualified, it's just "table".
  const tableMap = new Map<string, TableSchema>();
  // We also keep a map of just table name -> TableSchema for fuzzy fallback
  // when an FK doesn't specify a schema but the table exists in some schema.
  const nameOnlyMap = new Map<string, TableSchema>();

  for (const t of tables) {
    const qName = t.qualifiedName.toLowerCase();
    tableMap.set(qName, t);
    
    const nameOnly = t.name.toLowerCase();
    // If multiple schemas have the same table name, the last one wins the fuzzy match,
    // but qualifiedName lookup is always exact.
    nameOnlyMap.set(nameOnly, t);
  }

  // First pass: identify junction tables and mark them on the schema
  const junctionTableNames = new Set<string>();
  for (const table of tables) {
    const isJunction = isJunctionTable(table);
    table.isJunctionTable = isJunction;
    if (isJunction) {
      junctionTableNames.add(table.qualifiedName);
    }
  }

  const relationships: Relationship[] = [];

  // Second pass: build edges
  for (const table of tables) {
    const isJunction = junctionTableNames.has(table.qualifiedName);

    for (const fk of table.foreignKeys) {
      // Resolve target table. 
      // If FK has a schema, look up by schema.table.
      // If FK doesn't have a schema, first try exact name in tableMap (if it was created without schema),
      // then fallback to fuzzy matching just the table name.
      let targetTable: TableSchema | undefined;
      let targetLookupKey = '';

      if (fk.refSchema) {
        targetLookupKey = `${fk.refSchema}.${fk.refTable}`.toLowerCase();
        targetTable = tableMap.get(targetLookupKey);
      } else {
        targetLookupKey = fk.refTable.toLowerCase();
        targetTable = tableMap.get(targetLookupKey) ?? nameOnlyMap.get(targetLookupKey);
      }

      if (!targetTable) {
        warnings.push({
          severity: 'warning',
          message: `Foreign key on ${table.qualifiedName} references unknown table ${fk.refSchema ? fk.refSchema + '.' : ''}${fk.refTable}`,
          category: 'fk-unresolved'
        });
        continue;
      }

      // If reference columns were omitted in SQL, standard SQL defaults to the target table's primary key
      const resolvedRefColumns = fk.refColumns.length > 0 ? fk.refColumns : targetTable.primaryKeys;

      const cardinality = inferCardinality(table, fk, junctionTableNames);
      
      // Determine if optional (if all FK columns are nullable)
      // If at least one FK column is NOT NULL, the relationship is mandatory.
      let isOptional = true;
      for (const colName of fk.columns) {
        const colDef = table.columns.find((c) => c.name === colName);
        if (colDef && !colDef.isNullable) {
          isOptional = false;
          break;
        }
      }

      const isSelfReference = table.qualifiedName === targetTable.qualifiedName;

      if (isJunction) {
        // For junction tables, we record a many-to-one from junction → each referenced table.
        // The many-to-many edge between the two referenced tables is synthesized below.
        relationships.push({
          fromTable: table.qualifiedName,
          toTable: targetTable.qualifiedName,
          fromColumns: fk.columns,
          toColumns: resolvedRefColumns,
          cardinality: 'many-to-one',
          throughTable: table.qualifiedName,
          constraintName: fk.constraintName,
          onDelete: fk.onDelete,
          onUpdate: fk.onUpdate,
          isOptional,
          isSelfReference,
        });
      } else {
        relationships.push({
          fromTable: table.qualifiedName,
          toTable: targetTable.qualifiedName,
          fromColumns: fk.columns,
          toColumns: resolvedRefColumns,
          cardinality,
          constraintName: fk.constraintName,
          onDelete: fk.onDelete,
          onUpdate: fk.onUpdate,
          isOptional,
          isSelfReference,
        });
      }
    }
  }

  // Third pass: synthesize many-to-many edges between tables connected by junctions
  for (const junctionQName of junctionTableNames) {
    const junctionTable = tableMap.get(junctionQName.toLowerCase());
    if (!junctionTable) continue;

    const fks = junctionTable.foreignKeys;
    // For each pair of FKs in the junction table, add a synthetic many-to-many edge
    for (let i = 0; i < fks.length; i++) {
      for (let j = i + 1; j < fks.length; j++) {
        const fkA = fks[i];
        const fkB = fks[j];

        // Resolve targets exactly as above
        const targetA_QName = fkA.refSchema 
            ? `${fkA.refSchema}.${fkA.refTable}`.toLowerCase() 
            : fkA.refTable.toLowerCase();
        
        const targetB_QName = fkB.refSchema 
            ? `${fkB.refSchema}.${fkB.refTable}`.toLowerCase() 
            : fkB.refTable.toLowerCase();

        const tableA = tableMap.get(targetA_QName) ?? nameOnlyMap.get(targetA_QName);
        const tableB = tableMap.get(targetB_QName) ?? nameOnlyMap.get(targetB_QName);

        // Only synthesize if both targets exist
        if (!tableA || !tableB) {
          continue;
        }

        // Avoid duplicates
        const alreadyExists = relationships.some(
          (r) =>
            r.cardinality === 'many-to-many' &&
            ((r.fromTable === tableA.qualifiedName && r.toTable === tableB.qualifiedName) ||
             (r.fromTable === tableB.qualifiedName && r.toTable === tableA.qualifiedName))
        );
        if (alreadyExists) continue;

        const resolvedRefColsA = fkA.refColumns.length > 0 ? fkA.refColumns : tableA.primaryKeys;
        const resolvedRefColsB = fkB.refColumns.length > 0 ? fkB.refColumns : tableB.primaryKeys;

        relationships.push({
          fromTable: tableA.qualifiedName,
          toTable: tableB.qualifiedName,
          fromColumns: resolvedRefColsA,
          toColumns: resolvedRefColsB,
          cardinality: 'many-to-many',
          throughTable: junctionTable.qualifiedName,
          isOptional: true, // Synths are generally optional
          isSelfReference: tableA.qualifiedName === tableB.qualifiedName
        });
      }
    }
  }

  return relationships;
}
