import type { ProviderConfig } from "@quorum-codex/core";
import { AiderAdapter } from "./aider/index.js";
import { ClaudeCodeAdapter } from "./claude-code/index.js";
import { CodexAdapter } from "./codex/index.js";
import { OllamaAdapter } from "./ollama/index.js";
import { OpenRouterAdapter } from "./openrouter/index.js";

export function createProviderAdapter(id: string, config: ProviderConfig) {
  switch (config.type) {
    case "openrouter":
      return new OpenRouterAdapter({ id, apiKey: config.api_key ?? "", baseUrl: config.base_url });
    case "ollama":
      return new OllamaAdapter({ id, baseUrl: config.base_url });
    case "codex":
      return new CodexAdapter({ id, command: config.command });
    case "claude-code":
      return new ClaudeCodeAdapter({ id, command: config.command });
    case "aider":
      return new AiderAdapter({ id, command: config.command });
  }
}

