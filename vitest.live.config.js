import { defineConfig } from "vitest/config";
import { cloudflareTest } from "@cloudflare/vitest-plugin";

/* Går mot de ekte kildene. Ikke med i `npm test` og ikke i CI — den krever
   nett og feiler når en kilde er nede, noe som ikke er vår feil. Kjør den
   med `npm run test:live` når du har rørt en parser. */
export default defineConfig({
  plugins: [
    cloudflareTest({
      main: "./src/index.js",
      wrangler: { configPath: "./wrangler.jsonc" },
    }),
  ],
  test: {
    include: ["tests/**/*.live.test.js"],
    testTimeout: 30000,
  },
});
