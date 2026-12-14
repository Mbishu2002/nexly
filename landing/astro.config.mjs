// @ts-check
import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";

// Static output: `npm run build` writes dist/, which Nginx serves as is.
export default defineConfig({
  site: "https://nexly.app",
  trailingSlash: "always",
  build: { format: "directory" },
  i18n: {
    defaultLocale: "fr",
    locales: ["fr", "en"],
    routing: { prefixDefaultLocale: false },
  },
  integrations: [
    sitemap({
      i18n: { defaultLocale: "fr", locales: { fr: "fr-CM", en: "en" } },
    }),
  ],
});
