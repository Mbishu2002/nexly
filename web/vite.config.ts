import { fileURLToPath, URL } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// The web app shares the mobile app's API client, wire types and FR/EN copy
// (frontend/lib) so the two never drift. Those files import two modules that
// are React Native specific; the aliases below swap in web versions.
//
// Port 5173 is what the backend's CORS_ORIGINS and WEB_BASE_URL expect.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  return {
    plugins: [react()],
    resolve: {
      alias: [
        { find: "@/lib/auth/session", replacement: here("./src/lib/session.ts") },
        { find: "@/components/ui", replacement: here("./src/lib/iconName.ts") },
        { find: /^@shared\//, replacement: here("../frontend/lib/") },
      ],
    },
    define: {
      // frontend/lib/api/httpAdapter.ts reads the API base from Expo's variable.
      "process.env.EXPO_PUBLIC_API_URL": JSON.stringify(env.VITE_API_URL ?? "http://localhost:8000"),
    },
    server: { port: 5173, strictPort: true, fs: { allow: [here("..")] } },
  };
});
