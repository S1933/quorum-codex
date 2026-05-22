import { z } from "zod";

export const severitySchema = z.enum(["info", "low", "medium", "high", "critical"]);
export type Severity = z.infer<typeof severitySchema>;

export const providerTypeSchema = z.enum([
  "openrouter",
  "ollama",
  "codex",
  "claude-code",
  "aider"
]);
export type ProviderType = z.infer<typeof providerTypeSchema>;

export const modelRefSchema = z.object({
  id: z.string().min(1),
  provider: z.string().min(1),
  model: z.string().min(1),
  parameters: z.record(z.unknown()).optional()
});
export type ModelRef = z.infer<typeof modelRefSchema>;

export const findingSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(1),
  body: z.string().min(1),
  severity: severitySchema,
  category: z.string().min(1),
  file: z.string().optional(),
  startLine: z.number().int().positive().optional(),
  endLine: z.number().int().positive().optional(),
  confidence: z.number().min(0).max(1).default(0.5),
  recommendation: z.string().optional(),
  contradicts: z.array(z.string()).default([])
});
export type Finding = z.infer<typeof findingSchema>;

export const reviewResultSchema = z.object({
  reviewerId: z.string().min(1),
  providerId: z.string().min(1),
  modelId: z.string().min(1),
  summary: z.string().default(""),
  findings: z.array(findingSchema).default([]),
  overallConfidence: z.number().min(0).max(1).default(0.5),
  raw: z.unknown().optional(),
  usage: z.record(z.unknown()).optional(),
  diagnostics: z.array(z.string()).default([])
});
export type ReviewResult = z.infer<typeof reviewResultSchema>;

export interface ReviewTask {
  readonly runId: string;
  readonly reviewerId: string;
  readonly providerId: string;
  readonly model: ModelRef;
  readonly personaSystemPrompt?: string;
  readonly instructions: string;
  readonly diff: string;
  readonly repositoryRoot: string;
  readonly timeoutMs: number;
}

export interface AgentTask {
  readonly runId: string;
  readonly providerId: string;
  readonly model: ModelRef;
  readonly prompt: string;
  readonly repositoryRoot: string;
  readonly timeoutMs: number;
}

export interface AgentResult {
  readonly providerId: string;
  readonly modelId: string;
  readonly text: string;
  readonly raw?: unknown;
}

export interface ProviderHealth {
  readonly ok: boolean;
  readonly message: string;
}

export interface ProviderContext {
  readonly cwd: string;
  readonly env: NodeJS.ProcessEnv;
  readonly signal?: AbortSignal;
}

export interface ProviderCapabilities {
  readonly transport: "http" | "cli";
  readonly streaming: boolean;
  readonly nativeStructuredOutput: boolean;
  readonly toolUse: boolean;
  readonly mcp: boolean;
  readonly localExecution: boolean;
  readonly sandboxModes: Array<"none" | "read-only" | "workspace-write">;
  readonly maxInputBytes?: number;
}

export interface ProviderAdapter {
  readonly id: string;
  readonly type: ProviderType;
  capabilities(): ProviderCapabilities;
  healthCheck(ctx: ProviderContext): Promise<ProviderHealth>;
  review(task: ReviewTask, ctx: ProviderContext): Promise<ReviewResult>;
  execute?(task: AgentTask, ctx: ProviderContext): Promise<AgentResult>;
}

export interface ReviewerRunConfig {
  readonly id: string;
  readonly model: ModelRef;
  readonly providerId: string;
  readonly personaSystemPrompt?: string;
  readonly weight: number;
  readonly timeoutMs: number;
}

export interface ConsensusFinding {
  readonly id: string;
  readonly title: string;
  readonly body: string;
  readonly severity: Severity;
  readonly category: string;
  readonly file?: string;
  readonly startLine?: number;
  readonly endLine?: number;
  readonly confidence: number;
  readonly consensusScore: number;
  readonly reviewers: string[];
  readonly modelIds: string[];
  readonly findings: Finding[];
  readonly hasConflict: boolean;
}

export interface ConsensusReport {
  readonly runId: string;
  readonly summary: string;
  readonly results: ReviewResult[];
  readonly findings: ConsensusFinding[];
  readonly diagnostics: string[];
}

export const structuredReviewJsonSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    summary: { type: "string" },
    overallConfidence: { type: "number", minimum: 0, maximum: 1 },
    findings: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          title: { type: "string" },
          body: { type: "string" },
          severity: { enum: ["info", "low", "medium", "high", "critical"] },
          category: { type: "string" },
          file: { type: "string" },
          startLine: { type: "integer", minimum: 1 },
          endLine: { type: "integer", minimum: 1 },
          confidence: { type: "number", minimum: 0, maximum: 1 },
          recommendation: { type: "string" },
          contradicts: { type: "array", items: { type: "string" } }
        },
        required: ["title", "body", "severity", "category", "confidence"]
      }
    }
  },
  required: ["summary", "overallConfidence", "findings"]
} as const;

