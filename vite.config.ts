import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Plain single-page app: the same build works on a web host and inside an Android APK wrapper (Capacitor) later.
export default defineConfig({
  plugins: [react()],
  base: "/",
  build: {
    target: "es2019", // works on older Android Chrome
    sourcemap: false,
    chunkSizeWarningLimit: 600,
  },
  server: { port: 5173, host: true },
});
