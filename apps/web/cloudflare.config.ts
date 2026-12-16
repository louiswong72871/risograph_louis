import { bindings, defineConfig, defineWorker, triggers } from "cf/config";

/** Public demo origin only. Never put secrets or payment links in this file. */
const DEMO_APP_URL = "https://risograph-studio.louis72871.workers.dev";

export default defineConfig({
  accountId: "ac15bc3ca2ccfea35c335e3e1b51d818",
  worker: defineWorker({
    name: "risograph-studio",
    entrypoint: "./worker/index.ts",
    triggers: [triggers.scheduled({ schedule: "*/5 * * * *" })],
    compatibilityDate: "2026-11-29",
    compatibilityFlags: ["nodejs_compat"],
    observability: {
      enabled: true,
      traces: {
        enabled: true,
      },
    },
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      DEMO_STORE: bindings.kv({ id: "db4e6d63190e4ec296182bd0b4e9090f" }),
      VINEXT_KV_CACHE: bindings.kv({ id: "f603f838d5a448cc87c2cecba82994d8" }),
      NEXT_PUBLIC_APP_URL: bindings.text(DEMO_APP_URL),
      R2_DOCUMENTS: bindings.r2({ name: "risograph-prints" }),
    },
  }),
});
