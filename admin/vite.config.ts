import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// 5173 is the web checkout; the admin sits next to it.
export default defineConfig({
  plugins: [react()],
  server: { port: 5174, strictPort: true },
});
