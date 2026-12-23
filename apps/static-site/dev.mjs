import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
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

// Turbopack does not run the Contentlayer webpack plugin. Keep the MDX
// watcher alive and make the first compilation wait for its generated import.
start(join(dirname(require.resolve("contentlayer/package.json")), "bin/cli.cjs"), "dev");
const deadline = Date.now() + 120_000;
while (!stopping && !existsSync(".contentlayer/generated/index.mjs")) {
  if (Date.now() >= deadline) {
    console.error("Contentlayer did not generate its index within two minutes.");
    stop(1);
    break;
  }
  await delay(100);
}
if (!stopping) {
  start(require.resolve("next/dist/bin/next"), "dev", "-H", "0.0.0.0", "--turbopack");
}
