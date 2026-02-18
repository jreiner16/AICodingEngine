import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // IMPORTANT: In Electron production we load `dist/index.html` via `file://`.
  // Use a relative base so `/assets/...` doesn't break in that context.
  base: "./",
  server: {
    host: "127.0.0.1",
    port: 5174,
    strictPort: true
  }
});

