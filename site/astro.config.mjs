import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://codeatspeed.github.io",
  base: "/bloodmap",
  // The default drops the space before an inline element on its own line.
  compressHTML: true,
});
