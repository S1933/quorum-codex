import {
  structuredReviewJsonSchema,
  type ProviderAdapter,
  type ProviderCapabilities,
  type ProviderContext,
  type ProviderHealth,
  type ReviewResult,
  type ReviewTask
} from "@quorum-codex/core";
import { parseReviewJson } from "../shared/json.js";

export interface OpenRouterAdapterOptions {
  readonly id: string;
  readonly apiKey: string;
  readonly baseUrl?: string;
}

export class OpenRouterAdapter implements ProviderAdapter {
  readonly type = "openrouter" as const;
  readonly id: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;

  constructor(options: OpenRouterAdapterOptions) {
    this.id = options.id;
    this.apiKey = options.apiKey;
    this.baseUrl = options.baseUrl ?? "https://openrouter.ai/api/v1";
  }

  capabilities(): ProviderCapabilities {
    return {
      transport: "http",
      streaming: true,
      nativeStructuredOutput: true,
      toolUse: true,
      mcp: false,
      localExecution: false,
      sandboxModes: ["none"]
    };
  }

  async healthCheck(): Promise<ProviderHealth> {
    return this.apiKey ? { ok: true, message: "OpenRouter API key configured" } : { ok: false, message: "Missing API key" };
  }

  async review(task: ReviewTask): Promise<ReviewResult> {
    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: task.model.model,
        messages: [{ role: "user", content: task.instructions }],
        response_format: {
          type: "json_schema",
          json_schema: {
            name: "quorum_review_result",
            strict: true,
            schema: structuredReviewJsonSchema
          }
        },
        ...(task.model.parameters ?? {})
      })
    });

    if (!response.ok) {
      throw new Error(`OpenRouter review failed: ${response.status} ${await response.text()}`);
    }
    const json = await response.json() as { choices?: Array<{ message?: { content?: string } }>; usage?: unknown };
    const content = json.choices?.[0]?.message?.content;
    if (!content) {
      throw new Error("OpenRouter response did not include message content");
    }
    return {
      ...parseReviewJson(content, {
        reviewerId: task.reviewerId,
        providerId: this.id,
        modelId: task.model.id,
        diagnostics: []
      }),
      usage: typeof json.usage === "object" && json.usage ? json.usage as Record<string, unknown> : undefined
    };
  }
}

