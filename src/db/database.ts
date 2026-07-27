import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

let _db: Database.Database | undefined;

export function getDb(dbPath: string): Database.Database {
  if (_db) return _db;

  mkdirSync(dirname(dbPath), { recursive: true });
  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");

  db.exec(`
    CREATE TABLE IF NOT EXISTS memories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL DEFAULT '',
      raw_text TEXT NOT NULL,
      summary TEXT NOT NULL,
      entities TEXT NOT NULL DEFAULT '[]',
      topics TEXT NOT NULL DEFAULT '[]',
      connections TEXT NOT NULL DEFAULT '[]',
      importance REAL NOT NULL DEFAULT 0.5,
      created_at TEXT NOT NULL,
      consolidated INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS consolidations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source_ids TEXT NOT NULL,
      summary TEXT NOT NULL,
      insight TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS processed_files (
      path TEXT PRIMARY KEY,
      processed_at TEXT NOT NULL
    );
  `);

  _db = db;
  return db;
}

export interface MemoryRow {
  id: number;
  source: string;
  raw_text: string;
  summary: string;
  entities: string;
  topics: string;
  connections: string;
  importance: number;
  created_at: string;
  consolidated: number;
}

export interface ConsolidationRow {
  id: number;
  source_ids: string;
  summary: string;
  insight: string;
  created_at: string;
}

export function storeMemory(
  db: Database.Database,
  rawText: string,
  summary: string,
  entities: string[],
  topics: string[],
  importance: number,
  source: string = "",
): { memory_id: number; status: string; summary: string } {
  const now = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO memories (source, raw_text, summary, entities, topics, importance, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(source, rawText, summary, JSON.stringify(entities), JSON.stringify(topics), importance, now);
  const mid = Number(result.lastInsertRowid);
  console.log(`[db] Stored memory #${mid}: ${summary.slice(0, 60)}...`);
  return { memory_id: mid, status: "stored", summary };
}

export function readAllMemories(
  db: Database.Database,
  limit = 50,
): { memories: Record<string, unknown>[]; count: number } {
  const rows = db
    .prepare("SELECT * FROM memories ORDER BY created_at DESC LIMIT ?")
    .all(limit) as MemoryRow[];
  const memories = rows.map((r) => ({
    id: r.id,
    source: r.source,
    summary: r.summary,
    entities: JSON.parse(r.entities),
    topics: JSON.parse(r.topics),
    importance: r.importance,
    connections: JSON.parse(r.connections),
    created_at: r.created_at,
    consolidated: Boolean(r.consolidated),
  }));
  return { memories, count: memories.length };
}

export function readUnconsolidatedMemories(
  db: Database.Database,
  limit = 10,
): { memories: Record<string, unknown>[]; count: number } {
  const rows = db
    .prepare("SELECT * FROM memories WHERE consolidated = 0 ORDER BY created_at DESC LIMIT ?")
    .all(limit) as MemoryRow[];
  const memories = rows.map((r) => ({
    id: r.id,
    summary: r.summary,
    entities: JSON.parse(r.entities),
    topics: JSON.parse(r.topics),
    importance: r.importance,
    created_at: r.created_at,
  }));
  return { memories, count: memories.length };
}

export function storeConsolidation(
  db: Database.Database,
  sourceIds: number[],
  summary: string,
  insight: string,
  connections: Array<{ from_id: number; to_id: number; relationship: string }>,
): { status: string; memories_processed: number; insight: string } {
  const now = new Date().toISOString();

  const insertConsolidation = db.prepare(
    "INSERT INTO consolidations (source_ids, summary, insight, created_at) VALUES (?, ?, ?, ?)",
  );
  insertConsolidation.run(JSON.stringify(sourceIds), summary, insight, now);

  // Update connections on source memories
  const getConnections = db.prepare("SELECT connections FROM memories WHERE id = ?");
  const updateConnections = db.prepare("UPDATE memories SET connections = ? WHERE id = ?");

  for (const conn of connections) {
    const fromId = conn.from_id;
    const toId = conn.to_id;
    const rel = conn.relationship;
    if (!fromId || !toId) continue;

    for (const mid of [fromId, toId]) {
      const row = getConnections.get(mid) as { connections: string } | undefined;
      if (!row) continue;
      const existing = JSON.parse(row.connections);
      existing.push({
        linked_to: mid === fromId ? toId : fromId,
        relationship: rel,
      });
      updateConnections.run(JSON.stringify(existing), mid);
    }
  }

  // Mark memories as consolidated
  const placeholders = sourceIds.map(() => "?").join(",");
  db.prepare(`UPDATE memories SET consolidated = 1 WHERE id IN (${placeholders})`).run(...sourceIds);

  console.log(`[db] Consolidated ${sourceIds.length} memories. Insight: ${insight.slice(0, 80)}...`);
  return { status: "consolidated", memories_processed: sourceIds.length, insight };
}

export function readConsolidationHistory(
  db: Database.Database,
  limit = 10,
): { consolidations: Record<string, unknown>[]; count: number } {
  const rows = db
    .prepare("SELECT * FROM consolidations ORDER BY created_at DESC LIMIT ?")
    .all(limit) as ConsolidationRow[];
  const result = rows.map((r) => ({
    summary: r.summary,
    insight: r.insight,
    source_ids: r.source_ids,
  }));
  return { consolidations: result, count: result.length };
}

export function getMemoryStats(
  db: Database.Database,
): { total_memories: number; unconsolidated: number; consolidations: number } {
  const total = (db.prepare("SELECT COUNT(*) as c FROM memories").get() as { c: number }).c;
  const unconsolidated = (
    db.prepare("SELECT COUNT(*) as c FROM memories WHERE consolidated = 0").get() as { c: number }
  ).c;
  const consolidations = (db.prepare("SELECT COUNT(*) as c FROM consolidations").get() as { c: number }).c;
  return { total_memories: total, unconsolidated, consolidations };
}

export function deleteMemory(
  db: Database.Database,
  memoryId: number,
): { status: string; memory_id: number } {
  const row = db.prepare("SELECT 1 FROM memories WHERE id = ?").get(memoryId);
  if (!row) return { status: "not_found", memory_id: memoryId };
  db.prepare("DELETE FROM memories WHERE id = ?").run(memoryId);
  console.log(`[db] Deleted memory #${memoryId}`);
  return { status: "deleted", memory_id: memoryId };
}

export function clearAllMemories(
  db: Database.Database,
): { status: string; memories_deleted: number; files_deleted: number } {
  const memCount = (db.prepare("SELECT COUNT(*) as c FROM memories").get() as { c: number }).c;
  db.exec("DELETE FROM memories");
  db.exec("DELETE FROM consolidations");
  db.exec("DELETE FROM processed_files");
  console.log(`[db] Cleared all ${memCount} memories`);
  return { status: "cleared", memories_deleted: memCount, files_deleted: 0 };
}
