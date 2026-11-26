#!/usr/bin/env node
/**
 * Builds the app, serves it locally, and opens a public tunnel to it so you
 * can share a real https:// link with anyone — while your machine is the
 * server. The link stops working the moment this process (or your laptop)
 * stops running.
 *
 * Usage:  npm run share            (uses port 4173)
 *         PORT=5000 npm run share  (custom port)
 */
import { spawn, spawnSync } from "node:child_process";

const PORT = process.env.PORT || 4173;

console.log("→ Building production bundle...\n");
const build = spawnSync("npm", ["run", "build"], { stdio: "inherit", shell: true });
if (build.status !== 0) {
  console.error("\nBuild failed — fix the errors above, then try again.");
  process.exit(1);
}

console.log(`\n→ Starting local server on port ${PORT}...\n`);
const preview = spawn("npx", ["vite", "preview", "--host", "--port", String(PORT)], {
  stdio: "inherit",
  shell: true,
});

let tunnel;
const openTunnel = setTimeout(() => {
  console.log("\n→ Opening a public tunnel — your shareable link will print below:\n");
  tunnel = spawn("npx", ["localtunnel", "--port", String(PORT)], { stdio: "inherit", shell: true });
  tunnel.on("exit", (code) => {
    console.log("\nTunnel closed.");
    preview.kill();
    process.exit(code || 0);
  });
}, 2500);

preview.on("exit", (code) => {
  clearTimeout(openTunnel);
  if (tunnel) tunnel.kill();
  process.exit(code || 0);
});

function shutdown() {
  clearTimeout(openTunnel);
  if (tunnel) tunnel.kill();
  preview.kill();
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
