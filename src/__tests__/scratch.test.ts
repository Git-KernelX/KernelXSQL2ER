import { parseTableBody } from '../lib/parser/extractColumns';

test('composite fk missing ref columns', () => {
  const sql = `
    a BIGINT,
    b BIGINT,
    FOREIGN KEY (a, b) REFERENCES parent
  `;
  console.log(JSON.stringify(parseTableBody(sql), null, 2));
});
