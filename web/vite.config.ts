import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Port 5173 is what the backend's CORS_ORIGINS and WEB_BASE_URL expect.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true },
});
