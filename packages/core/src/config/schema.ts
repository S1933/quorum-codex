import { z } from "zod";
import { providerTypeSchema } from "../domain/types.js";

const providerBaseSchema = z.object({
  type: providerTypeSchema,
  model: z.string().optional(),
  command: z.string().optional(),
  api_key: z.string().optional(),
  base_url: z.string().url().optional(),
  timeout_ms: z.number().int().positive().optional(),
  options: z.record(z.unknown()).optional()
});

export const quorumConfigSchema = z.object({
  default_model: z.string().optional(),
  default_provider: z.string().optional(),
  providers: z.record(providerBaseSchema).default({}),
  models: z
    .record(
      z.object({
        provider: z.string().min(1),
        model: z.string().min(1),
        parameters: z.record(z.unknown()).optional()
      })
    )
    .default({}),
  personas: z
    .record(
      z.object({
        system: z.string().min(1)
      })
    )
    .default({}),
  reviewers: z
    .record(
      z.object({
        model: z.string().min(1),
        persona: z.string().optional(),
        weight: z.number().positive().default(1),
        timeout_ms: z.number().int().positive().optional(),
        instructions: z.string().optional()
      })
    )
    .default({}),
  review_pipelines: z
    .record(
      z.object({
        input: z.literal("git-diff").default("git-diff"),
        parallel: z.boolean().default(true),
        concurrency: z.number().int().positive().default(8),
        reviewers: z.array(z.string().min(1)).min(1),
        fail_on: z.enum(["info", "low", "medium", "high", "critical"]).default("high"),
        report_path: z.string().default("reports/quorum-review.md")
      })
    )
    .default({})
});

export type QuorumConfig = z.infer<typeof quorumConfigSchema>;
export type ProviderConfig = QuorumConfig["providers"][string];
export type PipelineConfig = QuorumConfig["review_pipelines"][string];

