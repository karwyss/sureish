import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://PLACEHOLDER-DOMAIN.example",
  output: "static",
  trailingSlash: "always",
  build: { format: "directory" },
});
