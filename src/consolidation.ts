import type Database from "better-sqlite3";
import type { MemoryAgent } from "./agents/memory-agent.js";

export async function consolidationLoop(
  agent: MemoryAgent,
  db: Database.Database,
  intervalMs: number = 1800000,
): Promise<never> {
  const intervalMin = intervalMs / 60000;
  console.log(`[consolidate] Running every ${intervalMin} minutes`);

  while (true) {
    await sleep(intervalMs);

    try {
      const row = db
        .prepare("SELECT COUNT(*) as c FROM memories WHERE consolidated = 0")
        .get() as { c: number };
      const count = row.c;

      if (count >= 2) {
        console.log(`[consolidate] Running consolidation (${count} unconsolidated memories)...`);
        const result = await agent.consolidate();
        console.log(`[consolidate] ${result.slice(0, 100)}`);
      } else {
        console.log(`[consolidate] Skipping (${count} unconsolidated memories)`);
      }
    } catch (err) {
      console.error("[consolidate] Error:", err);
    }
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
