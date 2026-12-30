// What the action's scripts share.
import { spawn } from "node:child_process";
import { accessSync, constants, readFileSync, statSync } from "node:fs";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";

export const home = fileURLToPath(new URL("..", import.meta.url));
export const folder = join(process.env.RUNNER_TEMP || "/tmp", "react-snap-blood");
/// Where the program that is fetched ahead for one use of the action goes, with a log, and a file
/// with its exit code at the end.
export const ahead = id => ({ program: join(folder, id, "react-snap"), log: join(folder, id, "log"), code: join(folder, id, "code") });

/// An input as the runner passes it.
export const input = name => process.env[`INPUT_${name.toUpperCase()}`] || "";

/// The inputs by the names in action.yml, because the runner passes them in capitals.
export function inputs() {
  const text = readFileSync(join(home, "action.yml"), "utf8");
  const part = text.slice(text.indexOf("\ninputs:"), text.indexOf("\nruns:"));
  return Object.fromEntries([...part.matchAll(/^  ([\w-]+):/gm)].map(([, name]) => [name, input(name)]));
}

/// The version tag that the action is used at, or nothing.
export const tag = () => /^v\d/.test(process.env.GITHUB_ACTION_REF || "") ? process.env.GITHUB_ACTION_REF : "";

/// Starts reading ahead, which goes on when this script ends. With an `id`, that fetches the program too.
export function readAhead(id = "") {
  spawn(process.execPath, [join(home, "action/ahead.mjs"), id], { detached: true, stdio: "ignore", env: { ...process.env, UV_THREADPOOL_SIZE: "8" } }).unref();
}

/// The Chrome that react-snap will start, found in the same order (`find_chrome` in src/chrome.blood).
export function chrome() {
  for (const path of [input("puppeteerExecutablePath"), input("chrome-path"), process.env.PUPPETEER_EXECUTABLE_PATH, process.env.CHROME_PATH, process.env.CHROME_BIN]) if (path) return path;
  for (const name of ["google-chrome-stable", "google-chrome", "chromium", "chromium-browser", "chrome"]) {
    for (const dir of (process.env.PATH || "").split(delimiter)) {
      const path = join(dir, name);
      try {
        accessSync(path, constants.X_OK);
        if (statSync(path).isFile()) return path;
      } catch {}
    }
  }
  return "";
}
