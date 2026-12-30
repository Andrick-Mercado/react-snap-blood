// Runs when the job starts, before its other steps. What takes long is begun here, and goes on
// beside those steps.
import { randomUUID } from "node:crypto";
import { appendFileSync } from "node:fs";
import { readAhead } from "./shared.mjs";

try {
  const id = randomUUID();
  readAhead(id);
  appendFileSync(process.env.GITHUB_STATE, `ahead=${id}\n`);
} catch (error) {
  console.log(`Nothing is done ahead: ${error.message}`);
}
