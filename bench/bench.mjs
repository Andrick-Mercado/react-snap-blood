// Times react-snap-blood against the original react-snap on the same sites, with the same Chrome.
//   usage: node bench/bench.mjs --blood PROGRAM --original RUN_JS [--portfolio DIR] [--runs N]
//                               [--only NAME,NAME] [--setup] [--json FILE] [--markdown FILE]
// See bench/README.md for what is measured and how. Linux only: it reads /proc.
import { spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { cpus, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const here = dirname(fileURLToPath(import.meta.url));
const repo = dirname(here);
const { values: args } = parseArgs({
  options: {
    blood: { type: "string" },
    original: { type: "string" },
    portfolio: { type: "string" },
    runs: { type: "string", default: "5" },
    only: { type: "string" },
    setup: { type: "boolean", default: false },
    json: { type: "string" },
    markdown: { type: "string" },
  },
});
if (!args.blood || !args.original) {
  console.error("Both --blood and --original are needed. See bench/README.md");
  process.exit(2);
}
const runs = Number(args.runs);
if (!Number.isInteger(runs) || runs < 1) throw new Error("--runs has to be a whole number above 0");
const chrome = process.env.PUPPETEER_EXECUTABLE_PATH || "/usr/bin/google-chrome";
const work = mkdtempSync(join(tmpdir(), "snap-bench-"));
process.on("exit", () => rmSync(work, { recursive: true, force: true }));

const tools = {
  original: [process.execPath, resolve(args.original)],
  blood: [resolve(args.blood)],
};
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// --- Sites ---------------------------------------------------------------------------------

/** A site of `count` pages that a script renders, each with some text and links to ten others. */
function makeSite(dir, count) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "index.html"), `<!doctype html><html><head><title>Bench</title><style>${
    Array.from({ length: 200 }, (_, i) => `.c${i} { color: #${(i * 4001).toString(16).padStart(6, "0")}; margin: ${i}px }`).join("\n")
  }</style></head><body><div id="root"></div><script src="/app.js"></script></body></html>`);
  writeFileSync(join(dir, "app.js"), `
    const n = Number((location.pathname.match(/\\d+/) || [0])[0]);
    const links = Array.from({ length: 10 }, (_, i) => n * 10 + i + 1).filter((i) => i < ${count});
    document.title = "Page " + n;
    document.getElementById("root").innerHTML =
      "<nav>" + links.map((i) => '<a href="/p/' + i + '">Page ' + i + "</a>").join("  ") + "</nav>" +
      Array.from({ length: 150 }, (_, i) =>
        '<section class="c' + i + '">  <h2>Part ' + i + "</h2>\\n  <p>Text of part " + i + " on page " + n + "</p>  </section>").join("\\n");
  `);
}

const flags = { puppeteerArgs: ["--no-sandbox"] };
const cases = [];
cases.push({
  name: "small",
  about: "the original's own `many-pages` example, default settings",
  make: (dir) => {
    // Without its <link rel="alternate">, which the published 1.23.0 does not follow and this version does.
    const page = readFileSync(join(repo, "tests/examples/many-pages/index.html"), "utf8");
    mkdirSync(join(dir, "build"));
    writeFileSync(join(dir, "build/index.html"), page.replace(/<link rel="alternate"[^>]*>/, ""));
  },
  settings: flags,
});
cases.push({
  name: "medium",
  about: "a generated 40-page site, default settings",
  make: (dir) => makeSite(join(dir, "build"), 40),
  settings: flags,
});
if (args.portfolio) {
  const root = resolve(args.portfolio);
  const settings = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).reactSnap;
  const make = (dir) => cpSync(join(root, settings.source), join(dir, settings.source), { recursive: true });
  delete settings.puppeteerExecutablePath;
  cases.push({ name: "portfolio", about: `the portfolio site with its own settings (\`waitFor\` ${settings.waitFor})`, make, settings });
  cases.push({ name: "portfolio-nowait", about: "the portfolio site without `waitFor`", make, settings: { ...settings, waitFor: false } });
}
const wanted = args.only?.split(",");
const chosen = cases.filter((c) => !wanted || wanted.includes(c.name));

// --- One run -------------------------------------------------------------------------------

/** Processor time the whole machine has used, in seconds. */
function machineCpu() {
  const [user, nice, system, , , irq, softirq] = readFileSync("/proc/stat", "utf8").split("\n")[0].trim().split(/\s+/).slice(1).map(Number);
  return (user + nice + system + irq + softirq) / 100;
}

/** Memory of `root` and of everything it started, in MB. Shared pages are split between their users. */
function memory(root) {
  const parents = new Map();
  for (const pid of readdirSync("/proc").filter((n) => /^\d+$/.test(n))) {
    try {
      const stat = readFileSync(`/proc/${pid}/stat`, "utf8");
      parents.set(Number(pid), Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1]));
    } catch { /* it ended meanwhile */ }
  }
  let own = 0, all = 0;
  for (const pid of parents.keys()) {
    let at = pid;
    while (at && at !== root) at = parents.get(at);
    if (at !== root) continue;
    try {
      const mb = Number(readFileSync(`/proc/${pid}/smaps_rollup`, "utf8").match(/^Pss:\s+(\d+)/m)[1]) / 1024;
      all += mb;
      if (pid === root) own = mb;
    } catch { /* it ended meanwhile */ }
  }
  return { own, all };
}

/** The pages below `dir`, as paths. */
const pagesOf = (dir) => readdirSync(dir, { recursive: true }).filter((f) => f.endsWith(".html")).sort();

async function run(site, tool, measureMemory) {
  const dir = mkdtempSync(join(work, "run-"));
  site.make(dir);
  writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "bench", reactSnap: site.settings }));
  await sleep(500); // let what is left of the last run end
  const [program, ...rest] = tools[tool];
  let output = "";
  const cpu = machineCpu();
  const start = process.hrtime.bigint();
  const child = spawn(program, rest, { cwd: dir, env: { ...process.env, PUPPETEER_EXECUTABLE_PATH: chrome }, stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.on("data", (d) => (output += d));
  child.stderr.on("data", (d) => (output += d));
  const ended = new Promise((done, failed) => {
    child.on("error", failed);
    child.on("exit", (code, signal) => done({ code, signal, ms: Number(process.hrtime.bigint() - start) / 1e6 }));
  });
  const peak = { own: 0, all: 0 };
  let running = true;
  ended.finally(() => (running = false)).catch(() => {});
  while (measureMemory && running) {
    const now = memory(child.pid);
    peak.own = Math.max(peak.own, now.own);
    peak.all = Math.max(peak.all, now.all);
    await Promise.race([ended, sleep(100)]);
  }
  const { code, signal, ms } = await ended;
  const seconds = ms / 1000;
  const cpuSeconds = machineCpu() - cpu;
  const saved = pagesOf(join(dir, site.settings.source ?? "build"));
  const crawled = (output.match(/✅/g) ?? []).length;
  rmSync(dir, { recursive: true, force: true });
  if (code !== 0) throw new Error(`${tool} failed on ${site.name} (${signal ?? `exit ${code}`}):\n${output.slice(-3000)}`);
  return { seconds, cpuSeconds, peak, saved, crawled };
}

// --- Setup ---------------------------------------------------------------------------------

/** Seconds from an empty machine to a tool that can run, as in a fresh CI job. */
async function setup(tool) {
  const home = mkdtempSync(join(work, "home-"));
  const env = { ...process.env, HOME: home, npm_config_cache: join(home, "npm") };
  // The original downloads its own old Chromium even when PUPPETEER_EXECUTABLE_PATH is set.
  const command = tool === "original"
    ? ["npm", "install", "--no-audit", "--no-fund", "--prefix", join(home, "app"), "react-snap@1.23.0"]
    : [join(repo, "scripts/get-react-snap.sh"), join(home, "react-snap"), ...(tool === "release" ? ["v0"] : [])];
  // Without a Blood on the PATH, so that it is installed as on a fresh runner.
  if (tool !== "original") env.PATH = env.PATH.split(":").filter((d) => !existsSync(join(d, "blood"))).join(":");
  const start = process.hrtime.bigint();
  let output = "";
  const child = spawn(command[0], command.slice(1), { env, cwd: home, stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.on("data", (d) => (output += d));
  child.stderr.on("data", (d) => (output += d));
  const code = await new Promise((done, failed) => { child.on("error", failed); child.on("exit", done); });
  const seconds = Number(process.hrtime.bigint() - start) / 1e9;
  rmSync(home, { recursive: true, force: true });
  if (code !== 0) throw new Error(`setting ${tool} up failed:\n${output.slice(-3000)}`);
  // Without a release for this version, the script builds the program instead.
  if (tool === "release" && !output.includes("from its release")) return null;
  return seconds;
}

// --- Report --------------------------------------------------------------------------------

const median = (list) => {
  const s = [...list].sort((a, b) => a - b);
  return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
};
const summary = (list) => ({ median: median(list), min: Math.min(...list), max: Math.max(...list) });
const fmt = (s, digits = 2) => `${s.median.toFixed(digits)} (${s.min.toFixed(digits)}–${s.max.toFixed(digits)})`;
/** How the Blood version compares, from the medians. */
const versus = (original, blood) => {
  const change = (blood - original) / original * 100;
  return Math.abs(change) < 0.5 ? "same" : `${Math.abs(change).toFixed(0)}% ${change < 0 ? "less" : "more"}`;
};

const result = { date: new Date().toISOString(), machine: `${cpus().length} × ${cpus()[0].model}`, node: process.version, runs, sites: [] };
for (const site of chosen) {
  const got = { original: [], blood: [] };
  const peaks = {};
  // One run each to warm the disk cache. It is not timed, so the memory is measured in it.
  for (const tool of ["original", "blood"]) {
    const first = await run(site, tool, true);
    peaks[tool] = first.peak;
    got[tool].saved = first.saved;
    got[tool].crawled = first.crawled;
  }
  for (let i = 0; i < runs; i++) {
    // The order alternates, so that a machine that slows down does not favour one of them.
    for (const tool of i % 2 ? ["blood", "original"] : ["original", "blood"]) {
      const one = await run(site, tool, false);
      got[tool].push(one);
      console.error(`${site.name} ${i + 1}/${runs} ${tool}: ${one.seconds.toFixed(2)} s, ${one.cpuSeconds.toFixed(1)} s of processor time`);
      if (one.saved.join() !== got[tool].saved.join()) throw new Error(`${tool} saved other pages on ${site.name} than in its first run`);
    }
  }
  const row = { name: site.name, about: site.about, samePages: got.original.saved.join() === got.blood.saved.join() };
  for (const tool of ["original", "blood"]) {
    row[tool] = {
      pages: got[tool].crawled,
      seconds: summary(got[tool].map((r) => r.seconds)),
      cpuSeconds: summary(got[tool].map((r) => r.cpuSeconds)),
      memoryMb: peaks[tool],
      all: got[tool].map((r) => r.seconds),
    };
  }
  if (!row.samePages) {
    const only = (a, b) => a.filter((p) => !b.includes(p)).join(", ") || "none";
    row.difference = `only the original saved: ${only(got.original.saved, got.blood.saved)}; only the Blood version saved: ${only(got.blood.saved, got.original.saved)}`;
  }
  result.sites.push(row);
}
if (args.setup) {
  result.setup = {};
  for (const tool of ["original", "blood", "release"]) {
    result.setup[tool] = await setup(tool);
    console.error(`setup ${tool}: ${result.setup[tool]?.toFixed(1) ?? "not released"} s`);
  }
}

const lines = [
  `Medians of ${runs} runs, with the lowest and highest in brackets. ${result.machine}, Node.js ${result.node}.`,
  "",
  "| Site | Pages | Seconds, original | Seconds, Blood | Blood takes |",
  "| --- | --- | --- | --- | --- |",
  ...result.sites.map((s) => `| ${s.name} | ${s.blood.pages} | ${fmt(s.original.seconds)} | ${fmt(s.blood.seconds)} | ${versus(s.original.seconds.median, s.blood.seconds.median)} time |`),
  "",
  "| Site | Processor seconds, original | Processor seconds, Blood | Memory with Chrome, original / Blood | Memory without Chrome, original / Blood |",
  "| --- | --- | --- | --- | --- |",
  ...result.sites.map((s) => `| ${s.name} | ${fmt(s.original.cpuSeconds, 1)} | ${fmt(s.blood.cpuSeconds, 1)} | ${s.original.memoryMb.all.toFixed(0)} / ${s.blood.memoryMb.all.toFixed(0)} MB | ${s.original.memoryMb.own.toFixed(0)} / ${s.blood.memoryMb.own.toFixed(0)} MB |`),
  "",
  ...result.sites.map((s) => `- **${s.name}**: ${s.about}. ${s.samePages ? "Both saved the same pages." : `The pages differ: ${s.difference}.`}`),
];
if (result.setup) {
  lines.push("", `Setup on a fresh machine: ${result.setup.original.toFixed(1)} s to install the original from npm, ${result.setup.blood.toFixed(1)} s to install Blood and build the Blood version${result.setup.release === null ? "" : `, ${result.setup.release.toFixed(1)} s to download its release`}. One run each.`);
}
const report = lines.join("\n") + "\n";
if (args.json) writeFileSync(args.json, JSON.stringify(result, null, 2) + "\n");
if (args.markdown) writeFileSync(args.markdown, report);
console.log(report);
