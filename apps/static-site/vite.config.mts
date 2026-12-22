import { execFile } from "node:child_process";
import { resolve, sep } from "node:path";
import { promisify } from "node:util";
import vinext from "vinext";
import { type Plugin, defineConfig } from "vite";

// Next's Contentlayer plugin only watches under Webpack. The dev script creates the initial
// files. Rebuild on content edits, batching saves so two writers never race on the generated data.
function contentlayer(): Plugin {
  return {
    name: "delft-contentlayer",
    apply: "serve",
    configureServer(server) {
      // Page Blocks renders its screenshots through this server, including when --port is supplied.
      server.httpServer?.once("listening", () => {
        const address = server.httpServer?.address();
        if (address && typeof address !== "string") process.env.PAGE_BLOCKS_ORIGIN = `http://127.0.0.1:${address.port}`;
      });

      let pending = false;
      let building = false;
      server.watcher.on("all", async (event, file) => {
        if (!["add", "change", "unlink"].includes(event)) return;
        if (file !== resolve("contentlayer.config.ts") && !file.startsWith(resolve("content") + sep)) return;
        pending = true;
        if (building) return;
        building = true;
        try {
          while (pending) {
            pending = false;
            await promisify(execFile)("pnpm", ["run", "build:content"]);
          }
          // Contentlayer rewrites every document. Invalidate the indexes before a single RSC refresh.
          for (const environment of Object.values(server.environments)) {
            const graph = environment.moduleGraph;
            for (const index of ["Page", "Publication"]) {
              const modules = graph.getModulesByFile(resolve(`.contentlayer/generated/${index}/_index.json`));
              for (const mod of modules ?? []) graph.invalidateModule(mod);
            }
          }
          server.watcher.emit("change", resolve(".contentlayer/generated/index.mjs"));
        } catch (error) {
          server.config.logger.error(String(error));
        } finally {
          building = false;
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [vinext(), contentlayer()],
  server: { host: "127.0.0.1", port: 5173, strictPort: true, watch: { ignored: ["**/.contentlayer/**"] } },
  optimizeDeps: { exclude: ["next-intl"] },
  resolve: {
    alias: {
      "@": resolve("src"),
      "contentlayer/generated": resolve(".contentlayer/generated/index.mjs"),
      "next-intl/config": resolve("src/i18n/request.ts"),
    },
  },
});
