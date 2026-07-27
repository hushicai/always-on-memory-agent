# Always-On Memory Agent

An always-on AI memory agent that actively processes, consolidates, and connects structured memories from text, files, and URLs. Built with [Pi agent harness](https://pi.dev) + [DeepSeek V4 Flash](https://platform.deepseek.com/).

> Ported from the original [Google ADK + Gemini](https://github.com/GoogleCloudPlatform/generative-ai/tree/main/gemini/agents/always-on-memory-agent) implementation.

## The Problem

| Approach | Limitation |
|---|---|
| **Vector DB + RAG** | Passive. Embeds once, retrieves later. No active processing. |
| **Conversation summary** | Loses detail over time. No cross-reference. |
| **Knowledge graphs** | Expensive to build and maintain. |

No system actively consolidates information like a human brain does. Humans don't just store memories — during sleep, the brain replays, connects, and compresses. This agent does the same.

## Architecture

```
                    ┌──────────────────────┐
                    │  memory_orchestrator  │
                    └──────────┬──────────┘
              ┌────────────────┼────────────────┐
              ▼                ▼                ▼
        ┌──────────┐    ┌──────────┐    ┌──────────┐
        │  ingest   │    │consolidate│    │  query    │
        │  agent    │    │ _agent   │    │ _agent    │
        └──────────┘    └──────────┘    └──────────┘
              │
              │  tools
     ┌────────┼────────┬──────────────┐
     ▼        ▼        ▼              ▼
 store_    fetch_   read_all     store_
 memory    url      _memories    consolidation
```

## How It Works

### 1. Ingest

Feed the agent **text**, **URLs**, or **files** (text, images, audio, video, PDFs). The Ingest Agent extracts structured information:

```
Input: "Anthropic reports 62% of Claude usage is code-related."
           │
           ▼
   ┌─────────────────────────────────────────────┐
   │ Summary:  Anthropic reports 62% of Claude   │
   │           usage is code-related...          │
   │ Entities: [Anthropic, Claude, AI agents]    │
   │ Topics:   [AI, code generation, agents]     │
   │ Importance: 0.8                             │
   └─────────────────────────────────────────────┘
```

**Three ways to ingest:**
- **File watcher**: Drop files in `./inbox/`, agent auto-picks up within 5-10s
- **Dashboard**: Paste text, enter a URL, or upload files via the Streamlit UI
- **HTTP API**: `POST /ingest` with `text` or `url`; files go to `./inbox/` and are auto-processed by the watcher

### 2. Consolidate

Runs every 30 minutes (configurable). Reviews unconsolidated memories, finds connections, and generates cross-cutting insights — like the brain during sleep.

### 3. Query

Ask any question. QueryAgent reads all memories and consolidation insights, then synthesizes an answer with source citations.

## Quick Start

```bash
# 1. Install
npm install

# 2. Configure API keys
cp .env.example .env   # edit with your keys

# 3. Build & run
npm run build && npm start

# 4. (Optional) Dashboard
pip install streamlit requests
streamlit run dashboard.py
```

## API

| Endpoint | Method | Description |
|---|---|---|
| `/ingest` | POST | Ingest text or URL (`{ text?, url?, source? }`). Files: drop in `./inbox/` |
| `/query?q=...` | GET | Query memories with natural language |
| `/consolidate` | POST | Trigger manual consolidation |
| `/status` | GET | Memory statistics |
| `/memories` | GET | List all stored memories |
| `/delete` | POST | Delete a memory (`{ memory_id }`) |
| `/clear` | POST | Clear all memories |

### Examples

```bash
# Ingest text
curl -X POST http://localhost:8889/ingest \
  -H "Content-Type: application/json" \
  -d '{"text": "AI agents are the future", "source": "article"}'

# Ingest URL
curl -X POST http://localhost:8889/ingest \
  -H "Content-Type: application/json" \
  -d '{"url": "https://example.com/article"}'

# Query
curl "http://localhost:8889/query?q=what+do+you+know+about+AI"
```

## Configuration

`config.json` — all settings in one place:

```json
{
  "llm": {
    "primary": { "provider": "deepseek", "model": "deepseek-v4-flash" },
    "multimodal": { "provider": "openrouter", "model": "openrouter/free" }
  },
  "db": { "path": "./data/memory.db" },
  "watcher": { "dir": "./inbox", "pollIntervalMs": 5000 },
  "consolidate": { "intervalMs": 1800000 },
  "server": { "port": 8889 }
}
```

API keys via `.env` (never in config files).

## Deployment (pm2)

```bash
npm run build
pm2 start ecosystem.config.cjs
pm2 save

# Logs
pm2 logs memory-agent

# Restart
pm2 restart memory-agent
```

## Project Structure

```
always-on-memory-agent/
├── src/
│   ├── index.ts              # Entry point
│   ├── config.ts             # Config loader
│   ├── server.ts             # Express HTTP API
│   ├── agents/
│   │   └── memory-agent.ts   # Agent definitions & orchestration
│   ├── tools/
│   │   └── memory-tools.ts   # 7 tools: store_memory, fetch_url, read_all, read_unconsolidated,
│   │                          # store_consolidation, read_consolidation_history, get_memory_stats
│   ├── db/
│   │   └── database.ts       # SQLite layer
│   └── llm/
│       └── models.ts         # Pi model setup (DeepSeek + OpenRouter)
├── dashboard.py              # Streamlit UI
├── requirements.txt          # Python deps (streamlit, requests)
├── config.json               # Centralized configuration
├── .env                      # API keys
├── .env.example              # Template for API keys
├── ecosystem.config.cjs      # pm2 deployment
├── .streamlit/config.toml    # Streamlit dark theme config
├── inbox/                    # Drop files here for auto-ingestion
└── data/
    └── memory.db             # SQLite database (auto-created)
```

## LLM Strategy

| Role | Provider | Model | Purpose |
|---|---|---|---|
| Primary | DeepSeek | deepseek-v4-flash | Text processing, extraction, consolidation |
| Multimodal | OpenRouter | openrouter/free | Image/audio/video/PDF processing |

## Differences from Original

| Aspect | Original (Google ADK) | This (Pi + DeepSeek) |
|---|---|---|
| Runtime | Python | TypeScript |
| LLM | Gemini 3.1 Flash-Lite | DeepSeek V4 Flash |
| Agent SDK | google-adk | @earendil-works/pi-agent-core |
| Type Safety | Runtime | TypeBox schemas on all tools |
| Server | aiohttp | Express 5 |
| Deployment | launchd / systemd | pm2 |
| URL Ingestion | Not supported | Built-in via fetch_url tool |

## License

MIT
