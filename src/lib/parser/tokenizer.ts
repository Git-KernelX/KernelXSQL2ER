/**
 * SQL Tokenizer for KernelX SQL → ER.
 *
 * Responsibilities:
 * - Strip line comments (-- ...)
 * - Strip block comments (/* ... *\/)
 * - Normalize whitespace (collapse runs of whitespace to a single space)
 * - Split into individual SQL statements on semicolons
 *
 * This is intentionally simple — it is NOT a full lexer.
 * Its output feeds into the statement-level parsers.
 */

export interface Statement {
  text: string;
  startLine: number;
}

/**
 * Remove SQL line comments (-- to end of line) and
 * block comments (/* ... *\/).
 * Preserves string literals (does not strip content inside quotes).
 */
export function stripComments(sql: string): string {
  // We process character by character to respect string literals.
  let result = '';
  let i = 0;
  const len = sql.length;

  while (i < len) {
    const ch = sql[i];
    const next = sql[i + 1];

    // String literal — skip until closing quote (handle escaped quotes)
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch;
      result += ch;
      i++;
      while (i < len) {
        const c = sql[i];
        result += c;
        if (c === '\\' && i + 1 < len) {
          // escaped character inside string
          i++;
          result += sql[i];
        } else if (c === quote) {
          break;
        }
        i++;
      }
      i++;
      continue;
    }

    // Block comment: /* ... */
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < len) {
        if (sql[i] === '\n') {
          result += '\n'; // preserve newlines inside block comments for accurate line tracking
        }
        if (sql[i] === '*' && sql[i + 1] === '/') {
          i += 2;
          break;
        }
        i++;
      }
      result += ' '; // replace comment with a space
      continue;
    }

    // Line comment: -- to end of line
    if (ch === '-' && next === '-') {
      while (i < len && sql[i] !== '\n') {
        i++;
      }
      result += '\n'; // preserve newline for statement splitting
      continue;
    }

    result += ch;
    i++;
  }

  return result;
}

/**
 * Split a (comment-stripped) SQL string into individual statements.
 * Splits on semicolons that are NOT inside parentheses or string literals.
 * Tracks the starting line number (1-indexed) of each statement.
 *
 * Returns non-empty, trimmed statements.
 */
export function splitStatements(sql: string): Statement[] {
  const statements: Statement[] = [];
  let current = '';
  let depth = 0; // parenthesis nesting depth
  let i = 0;
  let currentLine = 1;
  let statementStartLine = 1;
  const len = sql.length;

  while (i < len) {
    const ch = sql[i];
    
    if (ch === '\n') {
      currentLine++;
    }

    // String literal — copy verbatim
    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch;
      current += ch;
      i++;
      while (i < len) {
        const c = sql[i];
        if (c === '\n') currentLine++;
        current += c;
        if (c === '\\' && i + 1 < len) {
          i++;
          const escaped = sql[i];
          if (escaped === '\n') currentLine++;
          current += escaped;
        } else if (c === quote) {
          break;
        }
        i++;
      }
      i++;
      continue;
    }

    // Dollar-quoted string literal
    if (ch === '$') {
      let isDollarQuote = false;
      let dollarQuote = '$';
      
      // Look ahead for the closing '$'
      let j = i + 1;
      while (j < len && j - i < 20) { // Limit tag length
        if (sql[j] === '$') {
          dollarQuote = sql.substring(i, j + 1);
          isDollarQuote = true;
          break;
        }
        if (!/^[A-Za-z0-9_]$/.test(sql[j])) {
          break;
        }
        j++;
      }

      if (isDollarQuote) {
        current += dollarQuote;
        i += dollarQuote.length;
        
        while (i < len) {
          if (sql.substring(i).startsWith(dollarQuote)) {
            current += dollarQuote;
            i += dollarQuote.length - 1; // -1 because outer loop does i++
            break;
          }
          if (sql[i] === '\n') currentLine++;
          current += sql[i];
          i++;
        }
        i++;
        continue;
      }
    }

    if (ch === '(') {
      depth++;
      current += ch;
    } else if (ch === ')') {
      depth--;
      current += ch;
    } else if (ch === ';' && depth === 0) {
      const trimmed = current.trim();
      if (trimmed.length > 0) {
        statements.push({ text: trimmed, startLine: statementStartLine });
      }
      current = '';
      statementStartLine = currentLine;
    } else {
      if (current.trim().length === 0 && ch !== ' ' && ch !== '\n' && ch !== '\t' && ch !== '\r') {
        // We are hitting the first non-whitespace character of a new statement
        statementStartLine = currentLine;
      }
      current += ch;
    }

    i++;
  }

  // Capture final statement without trailing semicolon
  const trimmed = current.trim();
  if (trimmed.length > 0) {
    statements.push({ text: trimmed, startLine: statementStartLine });
  }

  return statements;
}

/**
 * Normalize whitespace: collapse tabs, newlines, and multiple spaces
 * into a single space. Useful for pattern matching on a single line.
 */
export function normalizeWhitespace(s: string): string {
  return s.replace(/\s+/g, ' ').trim();
}

/**
 * Full tokenization pipeline: strip comments → split statements.
 * Returns normalized statement objects ready for parsing.
 */
export function tokenize(sql: string): Statement[] {
  const stripped = stripComments(sql);
  return splitStatements(stripped);
}
