import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // The Pi runs Raspberry Pi OS Buster with Chromium 86.
  build: { target: "chrome86", cssTarget: "chrome86" },
  server: { port: 5173, host: true },
});
