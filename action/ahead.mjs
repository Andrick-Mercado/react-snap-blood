// Fetches the program, and reads Chrome from the disk so that the system has it in memory. The
// first start of Chrome on a new runner otherwise takes up to ten seconds, because it reads its
// 300 MB in small pieces. Nothing depends on this: if it fails, the action only takes longer.
import { spawn } from "node:child_process";
import { closeSync, mkdirSync, openSync, readdirSync, realpathSync, renameSync, statSync, writeFileSync } from "node:fs";
import { open } from "node:fs/promises";
import { freemem } from "node:os";
import { dirname, join } from "node:path";
import { ahead, chrome, home, tag } from "./shared.mjs";

function fetchProgram() {
  const id = process.argv[2];
  if (!id || !tag()) return;
  const to = ahead(id);
  mkdirSync(dirname(to.log), { recursive: true });
  const log = openSync(to.log, "w");
  const child = spawn("bash", [join(home, "scripts/get-react-snap.sh"), to.program, tag()], { stdio: ["ignore", log, log] });
  child.on("close", code => {
    closeSync(log);
    writeFileSync(`${to.code}.new`, String(code));
    renameSync(`${to.code}.new`, to.code);
  });
  child.on("error", () => {});
}

async function readChrome() {
  if (process.platform !== "linux" || freemem() < 2 ** 30) return;
  const found = chrome();
  if (!found) return;
  // The command is often a small script beside the program.
  const start = realpathSync(found), dir = dirname(start);
  const names = readdirSync(dir).filter(name => /^(chrome|chromium|icudtl\.dat|.*\.pak|.*snapshot.*\.bin)$/.test(name)).map(name => join(dir, name));
  const files = [...new Set([start, ...names, join(dir, "locales/en-US.pak")])];
  const size = 4 * 2 ** 20, pieces = [];
  for (const file of files) {
    try {
      const stat = statSync(file);
      if (stat.isFile()) for (let at = 0; at < stat.size; at += size) pieces.push([file, at]);
    } catch {}
  }
  // Several at a time, which the disks of cloud machines answer faster than one after another.
  await Promise.all(Array.from({ length: 8 }, async () => {
    const buffer = Buffer.allocUnsafe(size);
    for (let piece; (piece = pieces.shift());) {
      const file = await open(piece[0]);
      await file.read(buffer, 0, size, piece[1]);
      await file.close();
    }
  }));
}

fetchProgram();
const T0 = Date.now();
readChrome().catch(e => writeFileSync("/tmp/ahead-err", String(e))).then(() => writeFileSync("/tmp/ahead-read", `${T0} ${Date.now()} ${Date.now() - T0}`));
