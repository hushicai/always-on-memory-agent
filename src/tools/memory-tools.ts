import Database from "better-sqlite3";
import { Type, type Static } from "@sinclair/typebox";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import {
  storeMemory,
  readAllMemories,
  readUnconsolidatedMemories,
  storeConsolidation,
  readConsolidationHistory,
  getMemoryStats,
  deleteMemory,
} from "../db/database.js";

// --- StoreMemory ---

const StoreMemoryParams = Type.Object({
  raw_text: Type.String({ description: "The original input text" }),
  summary: Type.String({ description: "A concise 1-2 sentence summary" }),
  entities: Type.Array(Type.String(), { description: "Key people, companies, products, or concepts" }),
  topics: Type.Array(Type.String(), { description: "2-4 topic tags" }),
  importance: Type.Number({ description: "Float 0.0 to 1.0 indicating importance" }),
  source: Type.Optional(Type.String({ description: "Where this memory came from (filename, URL, etc)" })),
});
type StoreMemoryParams = Static<typeof StoreMemoryParams>;

export function createStoreMemoryTool(db: Database.Database): AgentTool<typeof StoreMemoryParams> {
  return {
    name: "store_memory",
    label: "Store Memory",
    description: "Store a processed memory in the database. Call this after extracting structured information from input.",
    parameters: StoreMemoryParams,
    execute: async (_toolCallId, params) => {
      const result = storeMemory(db, params.raw_text, params.summary, params.entities, params.topics, params.importance, params.source ?? "");
      return { content: [{ type: "text", text: JSON.stringify(result) }], details: result };
    },
  };
}

// --- ReadAllMemories ---

const ReadAllParams = Type.Object({});

export function createReadAllMemoriesTool(db: Database.Database): AgentTool<typeof ReadAllParams> {
  return {
    name: "read_all_memories",
    label: "Read All Memories",
    description: "Read all stored memories from the database, most recent first.",
    parameters: ReadAllParams,
    execute: async () => {
      const result = readAllMemories(db);
      return { content: [{ type: "text", text: JSON.stringify(result) }], details: result };
    },
  };
}

// --- ReadUnconsolidatedMemories ---

const ReadUnconsolidatedParams = Type.Object({});

export function createReadUnconsolidatedMemoriesTool(db: Database.Database): AgentTool<typeof ReadUnconsolidatedParams> {
  return {
    name: "read_unconsolidated_memories",
    label: "Read Unconsolidated Memories",
    description: "Read memories that haven't been consolidated yet.",
    parameters: ReadUnconsolidatedParams,
    execute: async () => {
      const result = readUnconsolidatedMemories(db);
      return { content: [{ type: "text", text: JSON.stringify(result) }], details: result };
    },
  };
}

// --- StoreConsolidation ---

const ConnectionObj = Type.Object({
  from_id: Type.Number(),
  to_id: Type.Number(),
  relationship: Type.String(),
});

const StoreConsolidationParams = Type.Object({
  source_ids: Type.Array(Type.Number(), { description: "List of memory IDs that were consolidated" }),
  summary: Type.String({ description: "A synthesized summary across all source memories" }),
  insight: Type.String({ description: "One key pattern or insight discovered" }),
  connections: Type.Array(ConnectionObj, { description: "List of connections between memories" }),
});
type StoreConsolidationParams = Static<typeof StoreConsolidationParams>;

export function createStoreConsolidationTool(db: Database.Database): AgentTool<typeof StoreConsolidationParams> {
  return {
    name: "store_consolidation",
    label: "Store Consolidation",
    description: "Store a consolidation result and mark source memories as consolidated.",
    parameters: StoreConsolidationParams,
    execute: async (_toolCallId, params) => {
      const result = storeConsolidation(db, params.source_ids, params.summary, params.insight, params.connections);
      return { content: [{ type: "text", text: JSON.stringify(result) }], details: result };
    },
  };
}

// --- ReadConsolidationHistory ---

const ReadConsolidationHistoryParams = Type.Object({});

export function createReadConsolidationHistoryTool(db: Database.Database): AgentTool<typeof ReadConsolidationHistoryParams> {
  return {
    name: "read_consolidation_history",
    label: "Read Consolidation History",
    description: "Read past consolidation insights.",
    parameters: ReadConsolidationHistoryParams,
    execute: async () => {
      const result = readConsolidationHistory(db);
      return { content: [{ type: "text", text: JSON.stringify(result) }], details: result };
    },
  };
}

// --- GetMemoryStats ---

const GetMemoryStatsParams = Type.Object({});

export function createGetMemoryStatsTool(db: Database.Database): AgentTool<typeof GetMemoryStatsParams> {
  return {
    name: "get_memory_stats",
    label: "Get Memory Stats",
    description: "Get current memory statistics.",
    parameters: GetMemoryStatsParams,
    execute: async () => {
      const result = getMemoryStats(db);
      return { content: [{ type: "text", text: JSON.stringify(result) }], details: result };
    },
  };
}

// --- DeleteMemory ---

const DeleteMemoryParams = Type.Object({
  memory_id: Type.Number({ description: "The ID of the memory to delete" }),
});
type DeleteMemoryParams = Static<typeof DeleteMemoryParams>;

export function createDeleteMemoryTool(db: Database.Database): AgentTool<typeof DeleteMemoryParams> {
  return {
    name: "delete_memory",
    label: "Delete Memory",
    description: "Delete a memory by ID.",
    parameters: DeleteMemoryParams,
    execute: async (_toolCallId, params) => {
      const result = deleteMemory(db, params.memory_id);
      return { content: [{ type: "text", text: JSON.stringify(result) }], details: result };
    },
  };
}

// --- FetchUrl ---

const FetchUrlParams = Type.Object({
  url: Type.String({ description: "The URL to fetch content from" }),
});
type FetchUrlParams = Static<typeof FetchUrlParams>;

function extractTextFromHtml(html: string): string {
  // Remove script and style elements
  let text = html.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "");
  text = text.replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, "");

  // Remove HTML tags
  text = text.replace(/<[^>]+>/g, " ");

  // Decode HTML entities
  text = text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");

  // Clean up whitespace
  text = text.replace(/\s+/g, " ").trim();

  return text;
}

export function createFetchUrlTool(): AgentTool<typeof FetchUrlParams> {
  return {
    name: "fetch_url",
    label: "Fetch URL",
    description: "Fetch and extract text content from a URL. Returns the main text content of the webpage.",
    parameters: FetchUrlParams,
    execute: async (_toolCallId, params) => {
      try {
        const response = await fetch(params.url, {
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; MemoryAgent/1.0)",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,text/plain;q=0.8",
          },
          signal: AbortSignal.timeout(30000),
        });

        if (!response.ok) {
          return {
            content: [{ type: "text", text: `Failed to fetch URL: ${response.status} ${response.statusText}` }],
            details: { error: `HTTP ${response.status}` },
          };
        }

        const contentType = response.headers.get("content-type") ?? "";
        const html = await response.text();

        let extractedText: string;
        if (contentType.includes("text/html") || contentType.includes("application/xhtml")) {
          extractedText = extractTextFromHtml(html);
        } else {
          // For plain text, JSON, etc., use as-is
          extractedText = html;
        }

        // Truncate if too long (keep first 10000 chars)
        if (extractedText.length > 10000) {
          extractedText = extractedText.slice(0, 10000) + "\n\n[Content truncated...]";
        }

        return {
          content: [{ type: "text", text: extractedText }],
          details: { url: params.url, length: extractedText.length },
        };
      } catch (err) {
        return {
          content: [{ type: "text", text: `Error fetching URL: ${String(err)}` }],
          details: { error: String(err) },
        };
      }
    },
  };
}
