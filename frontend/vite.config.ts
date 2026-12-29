import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const pkg = JSON.parse(
  readFileSync(resolve(__dirname, "package.json"), "utf-8")
) as { version: string };

function tulumiServiceWorkerVersionPlugin(version: string): Plugin {
  return {
    name: "tulumi-sw-version",
    apply: "build",
    closeBundle() {
      const swPath = resolve(__dirname, "dist/sw.js");
      if (!existsSync(swPath)) return;
      const source = readFileSync(swPath, "utf-8");
      const stamped = source.replaceAll("__TULUMI_SW_VERSION__", `v${version}`);
      writeFileSync(swPath, stamped, "utf-8");
    },
  };
}

export default defineConfig({
  plugins: [react(), tulumiServiceWorkerVersionPlugin(pkg.version)],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  server: {
    port: 5173,
  },
});
