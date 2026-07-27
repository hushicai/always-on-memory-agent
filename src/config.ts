import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export interface LlmConfig {
  provider: string;
  model: string;
}

export interface Config {
  llm: {
    primary: LlmConfig;
    multimodal: LlmConfig;
  };
  db: {
    path: string;
  };
  watcher: {
    dir: string;
    pollIntervalMs: number;
  };
  consolidate: {
    intervalMs: number;
  };
  server: {
    port: number;
  };
}

let _config: Config | undefined;

export function loadConfig(configPath?: string): Config {
  if (_config) return _config;

  const root = process.cwd();
  const path = configPath ?? resolve(root, "config.json");
  const raw = readFileSync(path, "utf-8");
  const parsed = JSON.parse(raw) as Config;

  // Resolve relative db path against cwd
  if (!parsed.db.path.startsWith("/")) {
    parsed.db.path = resolve(root, parsed.db.path);
  }

  _config = parsed;
  return _config;
}

export function getApiKey(envVar: string): string {
  const key = process.env[envVar];
  if (!key) throw new Error(`Missing environment variable: ${envVar}`);
  return key;
}
