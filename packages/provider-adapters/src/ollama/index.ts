import {
  structuredReviewJsonSchema,
  type ProviderAdapter,
  type ProviderCapabilities,
  type ProviderHealth,
  type ReviewResult,
  type ReviewTask
} from "@quorum-codex/core";
import { parseReviewJson } from "../shared/json.js";

export interface OllamaAdapterOptions {
  readonly id: string;
  readonly baseUrl?: string;
}

export class OllamaAdapter implements ProviderAdapter {
  readonly type = "ollama" as const;
  readonly id: string;
  private readonly baseUrl: string;

  constructor(options: OllamaAdapterOptions) {
    this.id = options.id;
    this.baseUrl = options.baseUrl ?? "http://localhost:11434";
  }

  capabilities(): ProviderCapabilities {
    return {
      transport: "http",
      streaming: true,
      nativeStructuredOutput: true,
      toolUse: true,
      mcp: false,
      localExecution: true,
      sandboxModes: ["none"]
    };
  }

  async healthCheck(): Promise<ProviderHealth> {
    try {
      const response = await fetch(`${this.baseUrl}/api/tags`);
      return { ok: response.ok, message: response.ok ? "Ollama is reachable" : `Ollama returned ${response.status}` };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error) };
    }
  }

  async review(task: ReviewTask): Promise<ReviewResult> {
    const response = await fetch(`${this.baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: task.model.model,
        stream: false,
        format: structuredReviewJsonSchema,
        messages: [{ role: "user", content: task.instructions }],
        options: task.model.parameters ?? {}
      })
    });

    if (!response.ok) {
      throw new Error(`Ollama review failed: ${response.status} ${await response.text()}`);
    }
    const json = await response.json() as { message?: { content?: string } };
    const content = json.message?.content;
    if (!content) {
      throw new Error("Ollama response did not include message content");
    }
    return parseReviewJson(content, {
      reviewerId: task.reviewerId,
      providerId: this.id,
      modelId: task.model.id,
      diagnostics: []
    });
  }
}

