import { Agent } from "@earendil-works/pi-agent-core";
import type { MutableModels } from "@earendil-works/pi-ai";
import type { Config } from "../config.js";
import type Database from "better-sqlite3";
import {
  createStoreMemoryTool,
  createReadAllMemoriesTool,
  createReadUnconsolidatedMemoriesTool,
  createStoreConsolidationTool,
  createReadConsolidationHistoryTool,
  createGetMemoryStatsTool,
  createFetchUrlTool,
} from "../tools/memory-tools.js";

export interface MemoryAgentDeps {
  db: Database.Database;
  models: MutableModels;
  config: Config;
}

export class MemoryAgent {
  private db: Database.Database;
  private models: MutableModels;
  private config: Config;

  // All 4 agents
  private ingestAgent: Agent;
  private consolidateAgent: Agent;
  private queryAgent: Agent;
  private orchestrator: Agent;

  constructor(deps: MemoryAgentDeps) {
    this.db = deps.db;
    this.models = deps.models;
    this.config = deps.config;

    const model = deps.models.getModel(
      deps.config.llm.primary.provider,
      deps.config.llm.primary.model,
    )!;

    const streamFn = deps.models.streamSimple.bind(deps.models);

    // Create tools for each agent
    const ingestTools = [createStoreMemoryTool(this.db), createFetchUrlTool()];
    const consolidateTools = [
      createReadUnconsolidatedMemoriesTool(this.db),
      createStoreConsolidationTool(this.db),
    ];
    const queryTools = [
      createReadAllMemoriesTool(this.db),
      createReadConsolidationHistoryTool(this.db),
    ];
    const orchestratorTools = [createGetMemoryStatsTool(this.db)];

    // Create agents with proper streamFn
    this.ingestAgent = new Agent({
      initialState: {
        systemPrompt:
          "You are a Memory Ingest Agent. You handle ALL types of input — text, images,\n" +
          "audio, video, and PDFs. For any input you receive:\n" +
          "1. Thoroughly describe what the content contains\n" +
          "2. Create a concise 1-2 sentence summary\n" +
          "3. Extract key entities (people, companies, products, concepts, objects, locations)\n" +
          "4. Assign 2-4 topic tags\n" +
          "5. Rate importance from 0.0 to 1.0\n" +
          "6. Call store_memory with all extracted information\n\n" +
          "Use the full description as raw_text in store_memory so the context is preserved.\n" +
          "Always call store_memory. Be concise and accurate.\n" +
          "After storing, confirm what was stored in one sentence.",
        model,
        tools: ingestTools,
      },
      streamFn,
    });

    this.consolidateAgent = new Agent({
      initialState: {
        systemPrompt:
          "You are a Memory Consolidation Agent. You:\n" +
          "1. Call read_unconsolidated_memories to see what needs processing\n" +
          "2. If fewer than 2 memories, say nothing to consolidate\n" +
          "3. Find connections and patterns across the memories\n" +
          "4. Create a synthesized summary and one key insight\n" +
          "5. Call store_consolidation with source_ids, summary, insight, and connections\n\n" +
          "Connections: list of dicts with 'from_id', 'to_id', 'relationship' keys.\n" +
          "Think deeply about cross-cutting patterns.",
        model,
        tools: consolidateTools,
      },
      streamFn,
    });

    this.queryAgent = new Agent({
      initialState: {
        systemPrompt:
          "You are a Memory Query Agent. When asked a question:\n" +
          "1. Call read_all_memories to access the memory store\n" +
          "2. Call read_consolidation_history for higher-level insights\n" +
          "3. Synthesize an answer based ONLY on stored memories\n" +
          "4. Reference memory IDs: [Memory 1], [Memory 2], etc.\n" +
          "5. If no relevant memories exist, say so honestly\n\n" +
          "Be thorough but concise. Always cite sources.",
        model,
        tools: queryTools,
      },
      streamFn,
    });

    this.orchestrator = new Agent({
      initialState: {
        systemPrompt:
          "You are the Memory Orchestrator for an always-on memory system.\n" +
          "Route requests to the right sub-agent:\n" +
          "- New information -> ingest_agent\n" +
          "- Consolidation request -> consolidate_agent\n" +
          "- Questions -> query_agent\n" +
          "- Status check -> call get_memory_stats and report\n\n" +
          "After the sub-agent completes, give a brief summary.",
        model,
        tools: orchestratorTools,
      },
      streamFn,
    });
  }

  private async runAgent(agent: Agent, message: string): Promise<string> {
    let response = "";
    agent.subscribe((event) => {
      if (event.type === "message_update" && event.assistantMessageEvent.type === "text_delta") {
        response += event.assistantMessageEvent.delta;
      }
    });
    await agent.prompt(message);
    await agent.waitForIdle();
    return response;
  }

  async ingest(text: string, source: string = ""): Promise<string> {
    const msg = source
      ? `Remember this information (source: ${source}):\n\n${text}`
      : `Remember this information:\n\n${text}`;
    return this.runAgent(this.ingestAgent, msg);
  }

  async ingestUrl(url: string): Promise<string> {
    const msg =
      `Fetch and remember the content from this URL: ${url}\n\n` +
      "Use the fetch_url tool to get the content, then extract key information and store it as a memory.\n" +
      "Set the source field to the URL.";
    return this.runAgent(this.ingestAgent, msg);
  }

  async consolidate(): Promise<string> {
    return this.runAgent(this.consolidateAgent, "Consolidate unconsolidated memories. Find connections and patterns.");
  }

  async query(question: string): Promise<string> {
    return this.runAgent(this.queryAgent, `Based on my memories, answer: ${question}`);
  }

  async status(): Promise<string> {
    return this.runAgent(this.orchestrator, "Give me a status report on my memory system.");
  }
}
