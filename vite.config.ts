import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    base: "/web/",
    plugins: [react()],
    build: {
      modulePreload: false,
      cssCodeSplit: false,
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
    server: {
      port: 5173,
      proxy: {
        "/gw": {
          target: env.VITE_DEV_GATEWAY_TARGET || "http://14.0.47.20:3002",
          changeOrigin: true,
        },
      },
    },
  };
});
