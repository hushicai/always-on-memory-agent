import express from "express";
import type { MemoryAgent } from "./agents/memory-agent.js";
import { getMemoryStats, readAllMemories, deleteMemory, clearAllMemories } from "./db/database.js";

export function createServer(agent: MemoryAgent, dbPath: string): express.Express {
  const app = express();
  app.use(express.json());

  // Lazy-load db to avoid circular dep
  let _db: Awaited<ReturnType<typeof import("./db/database.js").getDb>> | undefined;
  async function getDb() {
    if (!_db) {
      const mod = await import("./db/database.js");
      _db = mod.getDb(dbPath);
    }
    return _db;
  }

  app.get("/query", async (req, res) => {
    const q = (req.query.q as string ?? "").trim();
    if (!q) {
      res.status(400).json({ error: "missing ?q= parameter" });
      return;
    }
    try {
      const answer = await agent.query(q);
      res.json({ question: q, answer });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  app.post("/ingest", async (req, res) => {
    const { text, url, file, source } = req.body ?? {};

    if (url && typeof url === "string" && url.trim()) {
      try {
        const result = await agent.ingestUrl(url.trim());
        res.json({ status: "ingested", response: result });
      } catch (err) {
        res.status(500).json({ error: String(err) });
      }
    } else if (file && typeof file === "string" && file.trim()) {
      // file: base64-encoded content with optional filename
      const { filename, content } = req.body;
      const decoded = Buffer.from(file, "base64").toString("utf-8");
      const src = filename ?? "uploaded-file";
      try {
        const result = await agent.ingest(decoded, src);
        res.json({ status: "ingested", response: result });
      } catch (err) {
        res.status(500).json({ error: String(err) });
      }
    } else if (text && typeof text === "string" && text.trim()) {
      try {
        const result = await agent.ingest(text.trim(), source ?? "dashboard");
        res.json({ status: "ingested", response: result });
      } catch (err) {
        res.status(500).json({ error: String(err) });
      }
    } else {
      res.status(400).json({ error: "provide one of: 'text', 'url', or 'file' (base64)" });
    }
  });

  app.post("/consolidate", async (_req, res) => {
    try {
      const result = await agent.consolidate();
      res.json({ status: "done", response: result });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  app.get("/status", async (_req, res) => {
    try {
      const db = await getDb();
      const stats = getMemoryStats(db);
      res.json(stats);
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  app.get("/memories", async (_req, res) => {
    try {
      const db = await getDb();
      const data = readAllMemories(db);
      res.json(data);
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  app.post("/delete", async (req, res) => {
    const { memory_id } = req.body ?? {};
    if (!memory_id) {
      res.status(400).json({ error: "missing 'memory_id' field" });
      return;
    }
    try {
      const db = await getDb();
      const result = deleteMemory(db, Number(memory_id));
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  app.post("/clear", async (_req, res) => {
    try {
      const db = await getDb();
      const result = clearAllMemories(db);
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  return app;
}
