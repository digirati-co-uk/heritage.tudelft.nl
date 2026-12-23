import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

// Preview search already builds these exact publications in this checkout.
if (process.env.DELFT_CONTENT_READY !== "1" || !existsSync(".contentlayer/generated/Publication/_index.json")) {
  execFileSync("contentlayer", ["build"], { stdio: "inherit", shell: process.platform === "win32" });
}
