import { parseTableBody } from './src/lib/parser/extractColumns';

const sql = `
  a BIGINT,
  b BIGINT,
  FOREIGN KEY (a, b) REFERENCES parent(a, b)
`;

console.log(JSON.stringify(parseTableBody(sql), null, 2));
