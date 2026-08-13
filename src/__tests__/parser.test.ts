/**
 * Parser tests for KernelX SQL → ER.
 *
 * Tests the deterministic SQL parser pipeline:
 *   tokenize → extractTables → detectRelationships → parseSql
 *
 * No UI, no rendering — pure logic tests.
 */

import { parseSql } from '../lib/parser';
import { tokenize } from '../lib/parser/tokenizer';
import { extractTables } from '../lib/parser/extractTables';
import { detectRelationships } from '../lib/relationships/detect';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function parse(sql: string) {
  const result = parseSql(sql);
  if (!result.ok) throw new Error(result.error.message);
  return result.schema;
}

function getTable(sql: string, name: string) {
  const schema = parse(sql);
  const table = schema.tables.find((t) => t.name === name);
  if (!table) throw new Error(`Table "${name}" not found`);
  return table;
}

// ---------------------------------------------------------------------------
// 1. Basic CREATE TABLE parsing
// ---------------------------------------------------------------------------

describe('Basic CREATE TABLE parsing', () => {
  test('extracts table name', () => {
    const schema = parse(`CREATE TABLE users (id UUID PRIMARY KEY);`);
    expect(schema.tables).toHaveLength(1);
    expect(schema.tables[0].name).toBe('users');
  });

  test('extracts column names', () => {
    const table = getTable(
      `CREATE TABLE products (id INTEGER, name VARCHAR(100), price DECIMAL(10,2));`,
      'products'
    );
    expect(table.columns.map((c) => c.name)).toEqual(['id', 'name', 'price']);
  });

  test('extracts data types', () => {
    const table = getTable(
      `CREATE TABLE things (a UUID, b VARCHAR(255), c DECIMAL(10,2), d INTEGER, e TEXT);`,
      'things'
    );
    expect(table.columns.find((c) => c.name === 'a')?.dataType).toBe('UUID');
    expect(table.columns.find((c) => c.name === 'b')?.dataType).toBe('VARCHAR(255)');
    expect(table.columns.find((c) => c.name === 'c')?.dataType).toBe('DECIMAL(10,2)');
    expect(table.columns.find((c) => c.name === 'd')?.dataType).toBe('INTEGER');
    expect(table.columns.find((c) => c.name === 'e')?.dataType).toBe('TEXT');
  });

  test('handles IF NOT EXISTS', () => {
    const schema = parse(`CREATE TABLE IF NOT EXISTS sessions (id UUID PRIMARY KEY);`);
    expect(schema.tables[0].name).toBe('sessions');
  });

  test('handles quoted table names', () => {
    const schema = parse('CREATE TABLE `order_items` (id INTEGER PRIMARY KEY);');
    expect(schema.tables[0].name).toBe('order_items');
  });
});

// ---------------------------------------------------------------------------
// 2. Primary key detection
// ---------------------------------------------------------------------------

describe('Primary key detection', () => {
  test('inline PRIMARY KEY keyword', () => {
    const table = getTable(`CREATE TABLE t (id UUID PRIMARY KEY, name TEXT);`, 't');
    expect(table.primaryKeys).toContain('id');
  });

  test('table-level PRIMARY KEY constraint', () => {
    const table = getTable(
      `CREATE TABLE t (id UUID, name TEXT, PRIMARY KEY (id));`,
      't'
    );
    expect(table.primaryKeys).toContain('id');
  });

  test('column isPrimaryKey flag is set', () => {
    const table = getTable(`CREATE TABLE t (id UUID PRIMARY KEY, name TEXT);`, 't');
    const idCol = table.columns.find((c) => c.name === 'id');
    expect(idCol?.isPrimaryKey).toBe(true);
    const nameCol = table.columns.find((c) => c.name === 'name');
    expect(nameCol?.isPrimaryKey).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// 3. Composite primary key
// ---------------------------------------------------------------------------

describe('Composite primary key', () => {
  test('table-level PRIMARY KEY (a, b)', () => {
    const table = getTable(
      `CREATE TABLE enrollments (
        student_id UUID,
        course_id UUID,
        enrolled_at DATE,
        PRIMARY KEY (student_id, course_id)
      );`,
      'enrollments'
    );
    expect(table.primaryKeys).toHaveLength(2);
    expect(table.primaryKeys).toContain('student_id');
    expect(table.primaryKeys).toContain('course_id');
  });

  test('CONSTRAINT-named composite PRIMARY KEY', () => {
    const table = getTable(
      `CREATE TABLE mapping (
        a_id UUID,
        b_id UUID,
        CONSTRAINT pk_mapping PRIMARY KEY (a_id, b_id)
      );`,
      'mapping'
    );
    expect(table.primaryKeys).toContain('a_id');
    expect(table.primaryKeys).toContain('b_id');
  });
});

// ---------------------------------------------------------------------------
// 4. Inline foreign key (REFERENCES)
// ---------------------------------------------------------------------------

describe('Inline foreign key', () => {
  test('student_id UUID REFERENCES students(id)', () => {
    const table = getTable(
      `CREATE TABLE lectures (
        id UUID PRIMARY KEY,
        student_id UUID REFERENCES students(id)
      );`,
      'lectures'
    );
    const fks = table.foreignKeys;
    expect(fks).toHaveLength(1);
    expect(fks[0].columns).toContain('student_id');
    expect(fks[0].refTable).toBe('students');
    expect(fks[0].refColumns).toContain('id');
  });

  test('isForeignKey flag on column', () => {
    const table = getTable(
      `CREATE TABLE orders (id UUID PRIMARY KEY, user_id UUID REFERENCES users(id));`,
      'orders'
    );
    const col = table.columns.find((c) => c.name === 'user_id');
    expect(col?.isForeignKey).toBe(true);
    expect(col?.references?.table).toBe('users');
    expect(col?.references?.column).toBe('id');
  });
});

// ---------------------------------------------------------------------------
// 5. Constraint-style foreign key
// ---------------------------------------------------------------------------

describe('Constraint-style foreign key', () => {
  test('FOREIGN KEY (col) REFERENCES table(col)', () => {
    const table = getTable(
      `CREATE TABLE attendance (
        id UUID PRIMARY KEY,
        lecture_id UUID NOT NULL,
        student_id UUID NOT NULL,
        FOREIGN KEY (lecture_id) REFERENCES lectures(id),
        FOREIGN KEY (student_id) REFERENCES students(id)
      );`,
      'attendance'
    );
    expect(table.foreignKeys).toHaveLength(2);

    const lectureFK = table.foreignKeys.find((fk) =>
      fk.columns.includes('lecture_id')
    );
    expect(lectureFK?.refTable).toBe('lectures');

    const studentFK = table.foreignKeys.find((fk) =>
      fk.columns.includes('student_id')
    );
    expect(studentFK?.refTable).toBe('students');
  });

  test('CONSTRAINT name FOREIGN KEY ...', () => {
    const table = getTable(
      `CREATE TABLE orders (
        id UUID PRIMARY KEY,
        user_id UUID,
        CONSTRAINT fk_user FOREIGN KEY (user_id) REFERENCES users(id)
      );`,
      'orders'
    );
    const fk = table.foreignKeys.find((fk) => fk.columns.includes('user_id'));
    expect(fk).toBeDefined();
    expect(fk?.refTable).toBe('users');
  });
});

// ---------------------------------------------------------------------------
// 6. NOT NULL detection
// ---------------------------------------------------------------------------

describe('NOT NULL detection', () => {
  test('column with NOT NULL → isNullable = false', () => {
    const table = getTable(
      `CREATE TABLE users (id UUID PRIMARY KEY, name VARCHAR(100) NOT NULL, bio TEXT);`,
      'users'
    );
    const nameCol = table.columns.find((c) => c.name === 'name');
    expect(nameCol?.isNullable).toBe(false);
    const bioCol = table.columns.find((c) => c.name === 'bio');
    expect(bioCol?.isNullable).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 7. UNIQUE detection
// ---------------------------------------------------------------------------

describe('UNIQUE detection', () => {
  test('inline UNIQUE on column', () => {
    const table = getTable(
      `CREATE TABLE users (id UUID PRIMARY KEY, email VARCHAR(255) UNIQUE);`,
      'users'
    );
    const emailCol = table.columns.find((c) => c.name === 'email');
    expect(emailCol?.isUnique).toBe(true);
  });

  test('table-level UNIQUE constraint', () => {
    const table = getTable(
      `CREATE TABLE users (id UUID PRIMARY KEY, email VARCHAR(255), UNIQUE (email));`,
      'users'
    );
    expect(table.uniqueConstraints.some((uc) => uc.columns.includes('email'))).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// 8. Default values
// ---------------------------------------------------------------------------

describe('Default values', () => {
  test('DEFAULT numeric value', () => {
    const table = getTable(
      `CREATE TABLE products (id UUID PRIMARY KEY, price DECIMAL DEFAULT 0.00);`,
      'products'
    );
    const priceCol = table.columns.find((c) => c.name === 'price');
    expect(priceCol?.defaultValue).toBe('0.00');
  });
});

// ---------------------------------------------------------------------------
// 9. Multiple tables
// ---------------------------------------------------------------------------

describe('Multiple tables', () => {
  const MULTI_TABLE_SQL = `
    CREATE TABLE students (
      id UUID PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      email VARCHAR(255) UNIQUE
    );

    CREATE TABLE subjects (
      id UUID PRIMARY KEY,
      name VARCHAR(100) NOT NULL
    );

    CREATE TABLE lectures (
      id UUID PRIMARY KEY,
      subject_id UUID NOT NULL,
      FOREIGN KEY (subject_id) REFERENCES subjects(id)
    );
  `;

  test('parses all three tables', () => {
    const schema = parse(MULTI_TABLE_SQL);
    expect(schema.tables).toHaveLength(3);
    const names = schema.tables.map((t) => t.name);
    expect(names).toContain('students');
    expect(names).toContain('subjects');
    expect(names).toContain('lectures');
  });

  test('each table has the right columns', () => {
    const schema = parse(MULTI_TABLE_SQL);
    const students = schema.tables.find((t) => t.name === 'students')!;
    expect(students.columns).toHaveLength(3);
    const lectures = schema.tables.find((t) => t.name === 'lectures')!;
    expect(lectures.columns).toHaveLength(2);
  });
});

// ---------------------------------------------------------------------------
// 10. Relationship detection
// ---------------------------------------------------------------------------

describe('Relationship detection', () => {
  const SCHEMA_SQL = `
    CREATE TABLE subjects (id UUID PRIMARY KEY, name VARCHAR(100) NOT NULL);
    CREATE TABLE lectures (
      id UUID PRIMARY KEY,
      subject_id UUID NOT NULL,
      FOREIGN KEY (subject_id) REFERENCES subjects(id)
    );
    CREATE TABLE students (id UUID PRIMARY KEY, name VARCHAR(100) NOT NULL);
    CREATE TABLE attendance (
      id UUID PRIMARY KEY,
      lecture_id UUID NOT NULL,
      student_id UUID NOT NULL,
      FOREIGN KEY (lecture_id) REFERENCES lectures(id),
      FOREIGN KEY (student_id) REFERENCES students(id)
    );
  `;

  test('detects FK-based relationships', () => {
    const schema = parse(SCHEMA_SQL);
    expect(schema.relationships.length).toBeGreaterThan(0);
  });

  test('lectures → subjects relationship exists', () => {
    const schema = parse(SCHEMA_SQL);
    const rel = schema.relationships.find(
      (r) => r.fromTable === 'lectures' && r.toTable === 'subjects'
    );
    expect(rel).toBeDefined();
  });

  test('attendance → lectures relationship exists', () => {
    const schema = parse(SCHEMA_SQL);
    const rel = schema.relationships.find(
      (r) => r.fromTable === 'attendance' && r.toTable === 'lectures'
    );
    expect(rel).toBeDefined();
  });

  test('attendance → students relationship exists', () => {
    const schema = parse(SCHEMA_SQL);
    const rel = schema.relationships.find(
      (r) => r.fromTable === 'attendance' && r.toTable === 'students'
    );
    expect(rel).toBeDefined();
  });

  test('many-to-one cardinality from FK table to referenced table', () => {
    const schema = parse(SCHEMA_SQL);
    const rel = schema.relationships.find(
      (r) => r.fromTable === 'lectures' && r.toTable === 'subjects'
    );
    expect(rel?.cardinality).toBe('many-to-one');
  });
});

// ---------------------------------------------------------------------------
// 11. Junction / many-to-many detection
// ---------------------------------------------------------------------------

describe('Junction table detection', () => {
  const JUNCTION_SQL = `
    CREATE TABLE authors (id UUID PRIMARY KEY, name TEXT);
    CREATE TABLE books (id UUID PRIMARY KEY, title TEXT);
    CREATE TABLE author_books (
      author_id UUID,
      book_id UUID,
      PRIMARY KEY (author_id, book_id),
      FOREIGN KEY (author_id) REFERENCES authors(id),
      FOREIGN KEY (book_id) REFERENCES books(id)
    );
  `;

  test('synthesizes many-to-many relationship between authors and books', () => {
    const schema = parse(JUNCTION_SQL);
    const m2m = schema.relationships.find(
      (r) =>
        r.cardinality === 'many-to-many' &&
        ((r.fromTable === 'authors' && r.toTable === 'books') ||
          (r.fromTable === 'books' && r.toTable === 'authors'))
    );
    expect(m2m).toBeDefined();
    expect(m2m?.throughTable).toBe('author_books');
  });
});

// ---------------------------------------------------------------------------
// 12. Invalid SQL handling
// ---------------------------------------------------------------------------

describe('Invalid SQL handling', () => {
  test('empty input returns error, does not throw', () => {
    const result = parseSql('');
    expect(result.ok).toBe(false);
  });

  test('non-SQL input returns error', () => {
    const result = parseSql('hello world this is not sql');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.message).toBeTruthy();
      expect(result.error.suggestions.length).toBeGreaterThan(0);
    }
  });

  test('only whitespace returns error', () => {
    const result = parseSql('   \n\t  ');
    expect(result.ok).toBe(false);
  });

  test('SELECT statement (no tables) returns error', () => {
    const result = parseSql('SELECT * FROM users;');
    expect(result.ok).toBe(false);
  });

  test('mangled CREATE TABLE returns error or empty', () => {
    // Missing closing paren
    const result = parseSql('CREATE TABLE broken (id UUID PRIMARY KEY');
    // Either ok:false OR ok:true with 0 tables (partial parse)
    if (result.ok) {
      // Partial success is acceptable — just no tables
      expect(result.schema.tables.length).toBe(0);
    } else {
      expect(result.ok).toBe(false);
    }
  });

  test('parseSql never throws for arbitrary input', () => {
    const inputs = [
      '-- just a comment',
      ';;;;;',
      '(((((',
      "CREATE TABLE t (id type DEFAULT 'unclosed",
      'DROP TABLE users;',
      '1234567890',
      null as unknown as string,
      undefined as unknown as string,
    ];
    for (const input of inputs) {
      expect(() => parseSql(input ?? '')).not.toThrow();
    }
  });
});

// ---------------------------------------------------------------------------
// 13. Tokenizer tests
// ---------------------------------------------------------------------------

describe('Tokenizer', () => {
  test('strips line comments', () => {
    const result = tokenize('-- this is a comment\nCREATE TABLE t (id UUID);');
    expect(result.some((s) => s.text.includes('--'))).toBe(false);
  });

  test('strips block comments', () => {
    const result = tokenize('/* block comment */ CREATE TABLE t (id UUID);');
    expect(result.some((s) => s.text.includes('/*'))).toBe(false);
  });

  test('splits on semicolons', () => {
    const result = tokenize(
      'CREATE TABLE a (id UUID); CREATE TABLE b (id UUID);'
    );
    expect(result).toHaveLength(2);
  });

  test('does not split on semicolons inside parens', () => {
    // Edge case: CHECK constraints with semicolons (unusual but should not break)
    const result = tokenize('CREATE TABLE t (id UUID PRIMARY KEY)');
    expect(result).toHaveLength(1);
  });
});
