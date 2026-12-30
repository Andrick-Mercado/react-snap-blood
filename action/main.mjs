// Gets the program and runs it in the user's directory.
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ahead, folder, home, input, inputs, readAhead, tag } from "./shared.mjs";

/// Runs a command to its end and answers its exit code.
const run = (command, args, options = {}) => new Promise((done, failed) => {
  const child = spawn(command, args, { stdio: "inherit", ...options });
  const stop = signal => child.kill(signal);
  process.on("SIGINT", stop).on("SIGTERM", stop);
  child.on("error", failed);
  child.on("close", (code, signal) => {
    process.off("SIGINT", stop).off("SIGTERM", stop);
    done(signal ? 1 : code);
  });
});

/// The program that was fetched ahead, if there is one.
async function fetchedAhead() {
  const id = process.env.STATE_ahead;
  if (!id || !tag()) return "";
  const at = ahead(id);
  for (let i = 0; i < 300 && !existsSync(at.code); i++) await new Promise(done => setTimeout(done, 50));
  if (!existsSync(at.code) || readFileSync(at.code, "utf8") !== "0") return "";
  process.stdout.write(readFileSync(at.log, "utf8"));
  return at.program;
}

async function main() {
  // Without the first script, as with an action from the same repository, this still saves some time.
  if (!process.env.STATE_ahead) readAhead();
  let program = await fetchedAhead();
  if (!program) {
    program = join(folder, "react-snap");
    const code = await run("bash", [join(home, "scripts/get-react-snap.sh"), program, process.env.GITHUB_ACTION_REF || ""]);
    if (code) return code;
  }
  const env = { ...process.env, REACT_SNAP_INPUTS: JSON.stringify(inputs()) };
  if (input("chrome-path")) env.PUPPETEER_EXECUTABLE_PATH = input("chrome-path");
  return run(program, [], { cwd: input("working-directory") || ".", env });
}

main().then(code => { process.exitCode = code; }, error => {
  console.log(`::error::${error.message}`);
  process.exitCode = 1;
});
