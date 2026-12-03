import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import dotenv from "dotenv";

const parsedEnv = dotenv.config().parsed || {};
const BACKEND_URL = parsedEnv.BACKEND_URL || process.env.BACKEND_URL || "http://localhost:5000";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    proxy: {
      "/api": {
        target: BACKEND_URL,
        changeOrigin: true
      },
      "/uploads": {
        target: BACKEND_URL,
        changeOrigin: true
      }
    }
  }
});
