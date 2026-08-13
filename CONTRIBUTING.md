# Contributing to KernelX SQL → ER

Thank you for your interest in contributing! This project is a client-side developer utility — all contributions should maintain its core principles:

- **No AI dependency** — the parser must remain deterministic
- **No backend** — everything runs in the browser
- **No accounts required** — always free to use

---

## Getting Started

```bash
git clone https://github.com/git-kernelx/sql-er
cd sql-er
npm install
npm run dev
```

---

## Development Guidelines

### Parser Contributions

The SQL parser is the most critical component. When adding or modifying parser behavior:

1. **Add a test first** — write a test in `src/__tests__/parser.test.ts` that demonstrates the expected behavior
2. **Keep it deterministic** — no randomness, no external calls, no AI
3. **Handle errors gracefully** — `parseSql()` must never throw; return a `ParseError` instead
4. **Maintain the separation** — parser output is a `DatabaseSchema`; don't mix parsing with rendering

### Testing

Run the test suite before submitting:

```bash
npm test
npm run type-check
npm run lint
npm run build
```

All tests must pass. No TypeScript errors. No ESLint errors. Build must succeed.

### Code Style

- TypeScript strictly typed — no `any` unless unavoidable with an explanatory comment
- Functional React components with explicit prop types
- `'use client'` directive on all interactive components
- Preserve existing comments and docstrings

---

## Adding SQL Syntax Support

The parser is structured so that new SQL constructs can be added without touching unrelated code:

- `src/lib/parser/tokenizer.ts` — comment/whitespace handling
- `src/lib/parser/extractColumns.ts` — column definitions and table-level constraints
- `src/lib/parser/extractTables.ts` — CREATE TABLE statement detection
- `src/lib/relationships/detect.ts` — relationship and cardinality inference

Before implementing a new construct:
1. Check whether it fits into an existing parser function
2. Write tests that cover the new syntax
3. Confirm the tests pass before submitting

---

## What We're Not Building

Please do not submit PRs for:

- AI/LLM features
- Authentication
- Backend APIs or databases
- Subscriptions or payments
- Cloud storage of schemas
- SaaS dashboards

These are explicitly out of scope for this project.

---

## Submitting a PR

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/my-feature`
3. Commit your changes with clear commit messages
4. Push to your fork and open a PR
5. Describe what you changed and why

---

## Reporting Issues

If you find a bug or have a feature request, please open a GitHub Issue with:

- A description of the problem or feature
- A minimal SQL example that demonstrates the issue
- Expected vs actual behavior

---

## License

By contributing, you agree that your contributions will be licensed under the MIT License.
