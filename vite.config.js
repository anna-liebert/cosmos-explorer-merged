import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // If deploying to a subpath (e.g. GitHub Pages project site),
  // set base to '/your-repo-name/'. Otherwise leave as '/'.
  base: "/",
  // Vite blocks unrecognized Host headers by default (DNS-rebinding protection).
  // A tunnel (localtunnel/cloudflared) forwards requests with ITS hostname instead
  // of "localhost", so both the dev and preview servers need to allow those hosts
  // explicitly, or every request gets a "Blocked request" error like the one that
  // sent you here. `true` disables the check entirely — fine for this app since
  // there's no backend/secrets/auth to protect, just a static demo.
  server: {
    allowedHosts: true,
  },
  preview: {
    allowedHosts: true,
  },
});
