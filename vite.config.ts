import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "/web/",
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/gw-local": {
        target: "http://127.0.0.1:4002",
        changeOrigin: true,
      },
    },
  },
});
