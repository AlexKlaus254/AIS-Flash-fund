// Writes the generated pgTAP parity test. Usage: bun run db:gen-tests
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { PARITY_SQL_PATH, parityTestSql } from "../src/lib/rules.parity";

mkdirSync(dirname(PARITY_SQL_PATH), { recursive: true });
writeFileSync(PARITY_SQL_PATH, parityTestSql());
console.log(`wrote ${PARITY_SQL_PATH}`);
