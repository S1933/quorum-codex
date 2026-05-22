import type { ModelRef, ReviewerRunConfig } from "../domain/types.js";
import type { QuorumConfig } from "./schema.js";

export function resolvePipeline(config: QuorumConfig, name: string) {
  const pipeline = config.review_pipelines[name];
  if (!pipeline) {
    throw new Error(`Unknown review pipeline: ${name}`);
  }
  return pipeline;
}

export function resolveReviewers(config: QuorumConfig, reviewerIds: string[]): ReviewerRunConfig[] {
  return reviewerIds.map((id) => {
    const reviewer = config.reviewers[id];
    if (!reviewer) {
      throw new Error(`Unknown reviewer: ${id}`);
    }
    const model = config.models[reviewer.model];
    if (!model) {
      throw new Error(`Reviewer ${id} references unknown model: ${reviewer.model}`);
    }
    const provider = config.providers[model.provider];
    if (!provider) {
      throw new Error(`Model ${reviewer.model} references unknown provider: ${model.provider}`);
    }
    const persona = reviewer.persona ? config.personas[reviewer.persona] : undefined;
    if (reviewer.persona && !persona) {
      throw new Error(`Reviewer ${id} references unknown persona: ${reviewer.persona}`);
    }

    const modelRef: ModelRef = {
      id: reviewer.model,
      provider: model.provider,
      model: model.model,
      parameters: model.parameters
    };

    return {
      id,
      model: modelRef,
      providerId: model.provider,
      personaSystemPrompt: persona?.system,
      weight: reviewer.weight,
      timeoutMs: reviewer.timeout_ms ?? provider.timeout_ms ?? 120_000
    };
  });
}

