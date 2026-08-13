import { parseSql } from './src/lib/parser';
import * as fs from 'fs';

const sql = fs.readFileSync('./benchmark_v2.sql', 'utf-8');
const result = parseSql(sql);

if (!result.ok) {
  console.error("PARSE FAILED:");
  console.error(result.error);
} else {
  console.log("PARSE SUCCEEDED!");
  console.log("Tables:", result.schema.tables.length);
  console.log("Relationships:", result.schema.relationships.length);
  console.log("Warnings:", result.schema.warnings.length);
  console.log("Diagnostics:", JSON.stringify(result.schema.diagnostics, null, 2));
}
