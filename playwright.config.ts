import { defineConfig } from "@playwright/test";

// Never the real model: any key in this machine is left out, and the one used here is false.
const env = { ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^ANTHROPIC|^ACCESS|^ASSISTANT|^AI_|^SUPABASE_(URL|KEY)|^PRIVACY|^NEXTO/.test(name))), NEXT_TELEMETRY_DISABLED: "1" } as Record<string, string>;

// Only when asked: a machine without Docker and PostgreSQL can still do the rest.
const accounts = !process.env.SIN_CUENTAS;

export default defineConfig({
  testDir: "e2e",
  testIgnore: accounts ? [] : "cuenta.spec.js",
  outputDir: ".playwright",
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  retries: 0,
  timeout: 90_000,
  reporter: [["list"]],
  projects: [
    { name: "recorridos", grepInvert: /@velocidad/ },
    // Measured alone, once nothing else is using the machine.
    { name: "velocidad", grep: /@velocidad/, dependencies: ["recorridos"], workers: 1 },
  ],
  webServer: [
    { command: "npx next start -p 3100", port: 3100, env },
    { command: "npx next start -p 3101", port: 3101, env: { ...env, ANTHROPIC_API_KEY: "falsa", ACCESS_CODE: "codigo-de-prueba", AI_PER_MINUTE: "1000", AI_PER_DAY: "100000", ANTHROPIC_BASE_URL: "http://127.0.0.1:3200" } },
    { command: "node e2e/fake-model.mjs", port: 3200, env },
    // With accounts. The services are the real ones of Supabase, with an empty database that is thrown away.
    ...(accounts ? [{ command: "node supabase/local.mjs", url: "http://127.0.0.1:3300/preparado", env, timeout: 180_000, gracefulShutdown: { signal: "SIGTERM" as const, timeout: 4000 } },
    { command: "npx next start -p 3102", port: 3102, env: { ...env, SUPABASE_URL: "http://127.0.0.1:3300", SUPABASE_KEY: "clave-publica-de-prueba", ANTHROPIC_API_KEY: "falsa", AI_PER_MINUTE: "1000", AI_PER_DAY: "100000", ANTHROPIC_BASE_URL: "http://127.0.0.1:3200" } }] : []),
  ],
});
