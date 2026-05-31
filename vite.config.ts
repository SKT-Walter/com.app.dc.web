import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "/web/",
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/gw-prod": {
        target: "http://14.0.47.20:3002",
        changeOrigin: true,
      },
    },
  },
});
