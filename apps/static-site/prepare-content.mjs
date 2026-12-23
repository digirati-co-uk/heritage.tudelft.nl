import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

// Preview search already builds these exact publications in this checkout.
if (process.env.NEXT_PUBLIC_LIVE_IIIF_PREVIEW === "1" &&
    process.env.DELFT_CONTENT_READY === "1" &&
    existsSync(".contentlayer/generated/Publication/_index.json")) {
  console.log("Reusing publications generated for preview search.");
} else {
  execFileSync("contentlayer", ["build"], { stdio: "inherit", shell: process.platform === "win32" });
}
