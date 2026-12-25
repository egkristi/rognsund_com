import { defineConfig } from "vitest/config";
import { cloudflareTest } from "@cloudflare/vitest-plugin";

/* Testene kjører i workerd — samme kjøretid som i produksjon — slik at
   caches.default, AbortSignal.timeout og bindingene oppfører seg likt.
   Oppsettet leses fra wrangler.jsonc, så testene og nettstedet deler
   konfigurasjon. */
export default defineConfig({
  plugins: [
    cloudflareTest({
      main: "./src/index.js",
      wrangler: { configPath: "./wrangler.jsonc" },
    }),
  ],
  test: {
    include: ["tests/**/*.test.js"],
    // kilder.live.test.js går mot nettet og hører til `npm run test:live`.
    exclude: ["tests/**/*.live.test.js"],
  },
});
