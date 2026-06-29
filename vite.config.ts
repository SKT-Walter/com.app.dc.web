import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "/web/",
  plugins: [react()],
  build: {
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) {
            return undefined;
          }
          if (
            id.includes("@tanstack/react-query")
            || id.includes("zustand")
            || id.includes("zod")
          ) {
            return "state-vendor";
          }
          if (
            id.includes("echarts")
            || id.includes("html-to-image")
            || id.includes("pako")
          ) {
            return "chart-vendor";
          }
          if (
            id.includes("@xyflow/react")
            || id.includes("@dnd-kit/")
            || id.includes("dagre")
          ) {
            return "workflow-vendor";
          }
          return "vendor";
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/gw": {
        target: "http://14.0.47.20:3002",
        changeOrigin: true,
      },
    },
  },
});
