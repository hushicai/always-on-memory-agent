import { loadConfig } from "./config.js";
import { getDb } from "./db/database.js";
import { createLlmModels, getPrimaryModel } from "./llm/models.js";
import { MemoryAgent } from "./agents/memory-agent.js";
import { watchFolder } from "./watcher.js";
import { consolidationLoop } from "./consolidation.js";
import { createServer } from "./server.js";

async function main() {
  const config = loadConfig();
  console.log("[boot] Loading config...");

  // Load env vars
  try {
    const dotenv = await import("dotenv");
    dotenv.config();
  } catch {
    // dotenv is optional
  }

  // Init database
  const db = getDb(config.db.path);
  console.log(`[boot] Database: ${config.db.path}`);

  // Init LLM models
  const models = createLlmModels(config);
  const primaryModel = getPrimaryModel(models, config);
  console.log(`[boot] Primary model: ${primaryModel.provider}/${primaryModel.id}`);

  // Check available models
  const available = await models.getAvailable();
  console.log(
    `[boot] Available providers: ${[...new Set(available.map((m) => m.provider))].join(", ")}`,
  );

  // Create memory agent
  const agent = new MemoryAgent({ db, models, config });
  console.log("[boot] Memory agent created");

  // Start file watcher (background)
  const inboxDir = config.watcher.dir;
  watchFolder(agent, db, inboxDir, config.watcher.pollIntervalMs).catch((err) => {
    console.error("[watcher] Fatal error:", err);
  });

  // Start consolidation loop (background)
  consolidationLoop(agent, db, config.consolidate.intervalMs).catch((err) => {
    console.error("[consolidate] Fatal error:", err);
  });

  // Start HTTP server
  const app = createServer(agent, config.db.path);
  const port = config.server.port;

  app.listen(port, "0.0.0.0", () => {
    console.log(`[server] API running at http://localhost:${port}`);
    console.log(`[boot] Agent ready. Drop files in ${inboxDir}/ or POST to http://localhost:${port}/ingest`);
    console.log("");
  });
}

main().catch((err) => {
  console.error("[fatal]", err);
  process.exit(1);
});
