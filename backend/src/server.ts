import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { openDb } from "./db.ts";

const config = loadConfig();
const db = openDb(config.dbPath);
const server = serve({ fetch: createApp({ config, db }).fetch, port: config.port }, (i) =>
  console.log(`Listening on :${i.port}; Porio sign-in ${config.porio ? "on" : "off"}`));

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => server.close(() => { db.close(); process.exit(0); }));
}
