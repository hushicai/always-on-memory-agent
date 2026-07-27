import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import type Database from "better-sqlite3";
import type { MemoryAgent } from "./agents/memory-agent.js";

const TEXT_EXTENSIONS = new Set([".txt", ".md", ".json", ".csv", ".log", ".xml", ".yaml", ".yml"]);

const MEDIA_EXTENSIONS: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".bmp": "image/bmp",
  ".svg": "image/svg+xml",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".flac": "audio/flac",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".avi": "video/x-msvideo",
  ".mkv": "video/x-matroska",
  ".pdf": "application/pdf",
};

const ALL_SUPPORTED = new Set([...TEXT_EXTENSIONS, ...Object.keys(MEDIA_EXTENSIONS)]);

function isProcessed(db: Database.Database, filePath: string): boolean {
  const row = db.prepare("SELECT 1 FROM processed_files WHERE path = ?").get(filePath);
  return !!row;
}

function markProcessed(db: Database.Database, filePath: string): void {
  const now = new Date().toISOString();
  db.prepare("INSERT INTO processed_files (path, processed_at) VALUES (?, ?)").run(filePath, now);
}

export async function watchFolder(
  agent: MemoryAgent,
  db: Database.Database,
  folder: string,
  pollIntervalMs: number = 5000,
): Promise<never> {
  console.log(`[watcher] Watching: ${folder}/ (supports: text, images, audio, video, PDFs)`);

  while (true) {
    try {
      const entries = readdirSync(folder).sort();
      for (const entry of entries) {
        if (entry.startsWith(".")) continue; // skip hidden files

        const fullPath = join(folder, entry);
        const stat = statSync(fullPath);
        if (!stat.isFile()) continue;

        const ext = getExt(entry);
        if (!ALL_SUPPORTED.has(ext)) continue;
        if (isProcessed(db, fullPath)) continue;

        try {
          if (TEXT_EXTENSIONS.has(ext)) {
            console.log(`[watcher] New text file: ${entry}`);
            const text = readFileSync(fullPath, "utf-8").slice(0, 10000);
            if (text.trim()) {
              await agent.ingest(text, entry);
            }
          } else {
            console.log(`[watcher] New media file: ${entry} (${MEDIA_EXTENSIONS[ext] ?? "unknown"})`);
            // Media files: read as text fallback (LLM can't process binary via text API)
            // For true multimodal support, a preprocessor would extract text here
            const text = `[File: ${entry}, type: ${MEDIA_EXTENSIONS[ext] ?? "binary"}, size: ${stat.size} bytes]`;
            await agent.ingest(text, entry);
          }
        } catch (err) {
          console.error(`[watcher] Error ingesting ${entry}:`, err);
        }

        markProcessed(db, fullPath);
      }
    } catch (err) {
      console.error("[watcher] Watch error:", err);
    }

    await sleep(pollIntervalMs);
  }
}

function getExt(filename: string): string {
  const dot = filename.lastIndexOf(".");
  return dot >= 0 ? filename.slice(dot).toLowerCase() : "";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
