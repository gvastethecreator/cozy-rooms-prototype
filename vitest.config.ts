import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        // Plazos cortos para la prueba de la sección 8 (en segundos).
        bindings: {
          PLAZO_RETENCION: "3",
          PLAZO_INACTIVIDAD: "5",
          PLAZO_AUSENTE: "1",
          ESPERA_TURNO: "2",
          PLAZO_CIERRE: "1",
          FIRMA_SECRETA: "secreto-de-prueba",
          TURNSTILE_SECRET: "1x0000000000000000000000000000000AA",
        },
      },
    }),
  ],
  test: { testTimeout: 60_000 },
});
