import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import dotenv from "dotenv";

const { BACKEND_URL } = dotenv.config().parsed;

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
