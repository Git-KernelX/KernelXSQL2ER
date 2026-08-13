# KernelX SQL → ER

**Paste SQL. Visualize your database.**

A free, privacy-first SQL to ER diagram generator that runs entirely in your browser. No account, no API key, no backend server required.

![KernelX SQL → ER](./public/screenshot.png)

---

## Features

- **Real SQL Parser** — Deterministic, client-side parsing. No AI.
- **Visual ER Diagrams** — Automatic layout with relationship arrows and cardinality labels
- **Foreign Key Detection** — Inline `REFERENCES` and constraint-style `FOREIGN KEY ... REFERENCES`
- **Composite Primary Keys** — `PRIMARY KEY (a, b)` syntax supported
- **Column Details** — Data types, NOT NULL (`*`), UNIQUE, DEFAULT values
- **Zoom, Pan, Fit** — Full interactive diagram navigation
- **Export** — SVG (vector) and PNG (2x retina) export
- **Privacy First** — Your SQL never leaves your browser

---

## Supported SQL Syntax

The parser targets common `CREATE TABLE` syntax across:

- **PostgreSQL**
- **MySQL**
- **SQLite**

### Supported constructs

| Feature | Example |
|---|---|
| Inline PRIMARY KEY | `id UUID PRIMARY KEY` |
| Inline REFERENCES | `student_id UUID REFERENCES students(id)` |
| Constraint FK | `FOREIGN KEY (col) REFERENCES table(col)` |
| Named constraint FK | `CONSTRAINT fk_name FOREIGN KEY (col) REFERENCES table(col)` |
| Composite PK | `PRIMARY KEY (col1, col2)` |
| NOT NULL | `name VARCHAR(100) NOT NULL` |
| UNIQUE | `email VARCHAR(255) UNIQUE` |
| DEFAULT | `credits INTEGER DEFAULT 3` |
| IF NOT EXISTS | `CREATE TABLE IF NOT EXISTS ...` |
| Quoted identifiers | `` `table_name` ``, `"table_name"` |
| Comments | `-- line comment`, `/* block comment */` |
| CHECK / INDEX | Skipped gracefully |

---

## Example Schema

```sql
CREATE TABLE students (
    id UUID PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL
);

CREATE TABLE subjects (
    id UUID PRIMARY KEY,
    name VARCHAR(100) NOT NULL
);

CREATE TABLE lectures (
    id UUID PRIMARY KEY,
    subject_id UUID NOT NULL,
    lecture_date DATE NOT NULL,
    FOREIGN KEY (subject_id) REFERENCES subjects(id)
);

CREATE TABLE attendance (
    id UUID PRIMARY KEY,
    lecture_id UUID NOT NULL,
    student_id UUID NOT NULL,
    status VARCHAR(20) NOT NULL,
    FOREIGN KEY (lecture_id) REFERENCES lectures(id),
    FOREIGN KEY (student_id) REFERENCES students(id)
);
```

**Generated diagram:**
```
SUBJECTS
   |
   | 1:N
   ↓
LECTURES
   |
   | 1:N
   ↓
ATTENDANCE ← N:1 ← STUDENTS
```

---

## Architecture

```
SQL Input
    ↓
Tokenizer           src/lib/parser/tokenizer.ts
    ↓
Statement Extractor  src/lib/parser/extractTables.ts
    ↓
Column Parser        src/lib/parser/extractColumns.ts
    ↓
Schema Model         src/lib/schema/types.ts
    ↓
Relationship Detect  src/lib/relationships/detect.ts
    ↓
Dagre Layout         src/lib/layout/dagre.ts
    ↓
React Flow Canvas    src/components/ErDiagram.tsx
    ↓
Export (SVG/PNG)     src/lib/export/svg.ts
```

**Key design principle:** Parsing and rendering are fully separated. The ER renderer consumes the internal schema model (`DatabaseSchema`), not raw SQL.

---

## Tech Stack

| Layer | Library |
|---|---|
| Framework | Next.js 16 (App Router) |
| UI | React 19 + Tailwind CSS v4 |
| SQL Editor | CodeMirror 6 via `@uiw/react-codemirror` |
| Graph Canvas | `@xyflow/react` (React Flow) |
| Layout | `@dagrejs/dagre` |
| Export | `html-to-image` |
| Types | TypeScript 5 |
| Tests | Jest + ts-jest |

---

## Local Development

```bash
git clone https://github.com/kernelx/sql-er
cd sql-er

npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Commands

| Command | Description |
|---|---|
| `npm run dev` | Start dev server |
| `npm run build` | Production build |
| `npm run type-check` | TypeScript check |
| `npm run lint` | ESLint |
| `npm test` | Run parser tests |

---

## Deployment

The application is a fully static Next.js app — no server, no database, no environment variables needed.

**Deploy to Vercel:**

1. Fork or clone this repository
2. Connect to Vercel
3. Deploy

No configuration required.

---

## Privacy

- ✅ SQL is parsed entirely in your browser using JavaScript
- ✅ No SQL is transmitted to any server
- ✅ No analytics capture your SQL content
- ✅ No account required
- ✅ Works offline after initial load

---

## Testing

```bash
npm test
```

Tests cover:

1. Basic CREATE TABLE parsing
2. Primary key detection (inline and constraint)
3. Composite primary keys
4. Inline foreign keys (`REFERENCES`)
5. Constraint-style foreign keys (`FOREIGN KEY ... REFERENCES`)
6. NOT NULL detection
7. UNIQUE detection
8. Default values
9. Multiple tables
10. Relationship detection and cardinality
11. Junction table / many-to-many detection
12. Invalid SQL error handling (no crashes)
13. Tokenizer (comment stripping, statement splitting)

---

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).

---

## License

MIT — see [LICENSE](./LICENSE).

---

Built by [KernelX](https://kernelx.dev).
