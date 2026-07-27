import { createModels, type MutableModels } from "@earendil-works/pi-ai";
import { deepseekProvider } from "@earendil-works/pi-ai/providers/deepseek";
import { openrouterProvider } from "@earendil-works/pi-ai/providers/openrouter";
import type { Config } from "../config.js";

let _models: MutableModels | undefined;

export function createLlmModels(config: Config): MutableModels {
  if (_models) return _models;

  const models = createModels();

  // Register DeepSeek provider (text tasks)
  const ds = deepseekProvider();
  models.setProvider(ds);

  // Register OpenRouter provider (multimodal tasks)
  const or = openrouterProvider();
  models.setProvider(or);

  _models = models;
  return _models;
}

export function getPrimaryModel(models: MutableModels, config: Config) {
  const model = models.getModel(config.llm.primary.provider, config.llm.primary.model);
  if (!model) {
    throw new Error(
      `Primary model not found: ${config.llm.primary.provider}/${config.llm.primary.model}. ` +
        `Available: ${models.getModels().map((m) => `${m.provider}/${m.id}`).join(", ")}`,
    );
  }
  return model;
}

export function getMultimodalModel(models: MutableModels, config: Config) {
  const model = models.getModel(config.llm.multimodal.provider, config.llm.multimodal.model);
  if (!model) {
    throw new Error(
      `Multimodal model not found: ${config.llm.multimodal.provider}/${config.llm.multimodal.model}. ` +
        `Available: ${models.getModels().map((m) => `${m.provider}/${m.id}`).join(", ")}`,
    );
  }
  return model;
}
