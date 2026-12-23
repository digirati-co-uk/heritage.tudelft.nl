import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const children = [];
function start(file, ...args) {
  const child = spawn(process.execPath, [file, ...args], { stdio: "inherit" });
  children.push(child);
  child.once("exit", (code) => stop(code ?? 1));
  child.once("error", (error) => {
    console.error(error);
    stop(1);
  });
}

let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) child.kill("SIGTERM");
}
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stop(0));

// Start both servers together. The dev instrumentation hook ensures the
// first page waits for Contentlayer's generated module before compilation.
start(join(dirname(require.resolve("contentlayer/package.json")), "bin/cli.cjs"), "dev");
start(require.resolve("next/dist/bin/next"), "dev", "-H", "0.0.0.0", "--turbopack");
