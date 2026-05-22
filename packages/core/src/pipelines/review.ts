import path from "node:path";
import { buildConsensus } from "../consensus/consensus.js";
import type { QuorumConfig } from "../config/schema.js";
import { resolvePipeline, resolveReviewers } from "../config/resolve.js";
import { collectGitDiff, type DiffOptions } from "../diff/git.js";
import type { ConsensusReport, ProviderContext, ReviewResult } from "../domain/types.js";
import { EventBus } from "../events/events.js";
import { buildReviewPrompt, defaultReviewInstructions } from "../prompts/review.js";
import { ProviderRegistry } from "../providers/registry.js";
import { writeMarkdownReport } from "../reports/markdown.js";

export interface RunReviewOptions {
  readonly cwd: string;
  readonly config: QuorumConfig;
  readonly registry: ProviderRegistry;
  readonly pipelineName: string;
  readonly diff?: DiffOptions;
  readonly eventBus?: EventBus;
  readonly reportPath?: string;
}

export async function runReviewPipeline(options: RunReviewOptions): Promise<ConsensusReport> {
  const runId = `qr-${Date.now().toString(36)}`;
  const eventBus = options.eventBus ?? new EventBus();
  eventBus.emit({ type: "run.started", runId });

  const pipeline = resolvePipeline(options.config, options.pipelineName);
  const reviewers = resolveReviewers(options.config, pipeline.reviewers);
  const diff = await collectGitDiff({ cwd: options.cwd, ...options.diff });
  eventBus.emit({ type: "diff.collected", files: diff.files, bytes: diff.bytes });

  if (!diff.text) {
    return buildConsensus(runId, [], {});
  }

  const ctx: ProviderContext = { cwd: options.cwd, env: process.env };
  const weights = Object.fromEntries(reviewers.map((reviewer) => [reviewer.id, reviewer.weight]));

  const runOne = async (reviewer: (typeof reviewers)[number]): Promise<ReviewResult> => {
    const provider = options.registry.get(reviewer.providerId);
    eventBus.emit({ type: "reviewer.started", reviewerId: reviewer.id, providerId: provider.id });
    try {
      const promptTask = {
        runId,
        reviewerId: reviewer.id,
        providerId: reviewer.providerId,
        model: reviewer.model,
        personaSystemPrompt: reviewer.personaSystemPrompt,
        instructions:
          options.config.reviewers[reviewer.id]?.instructions ?? defaultReviewInstructions,
        diff: diff.text,
        repositoryRoot: options.cwd,
        timeoutMs: reviewer.timeoutMs
      };
      const result = await provider.review(
        { ...promptTask, instructions: buildReviewPrompt(promptTask) },
        ctx
      );
      eventBus.emit({ type: "reviewer.completed", reviewerId: reviewer.id, findings: result.findings.length });
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      eventBus.emit({ type: "reviewer.failed", reviewerId: reviewer.id, error: message });
      return {
        reviewerId: reviewer.id,
        providerId: reviewer.providerId,
        modelId: reviewer.model.id,
        summary: "",
        findings: [],
        overallConfidence: 0,
        diagnostics: [message]
      };
    }
  };

  const results = pipeline.parallel
    ? await runWithConcurrency(reviewers, pipeline.concurrency, runOne)
    : await runSequential(reviewers, runOne);

  const report = buildConsensus(runId, results, weights);
  eventBus.emit({ type: "consensus.completed", clusters: report.findings.length });

  const outputPath = path.resolve(options.cwd, options.reportPath ?? pipeline.report_path);
  await writeMarkdownReport(report, outputPath);
  eventBus.emit({ type: "report.written", path: outputPath });

  return report;
}

async function runSequential<T, R>(items: T[], run: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  for (const item of items) {
    results.push(await run(item));
  }
  return results;
}

async function runWithConcurrency<T, R>(
  items: T[],
  concurrency: number,
  run: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        results[index] = await run(items[index]);
      }
    })
  );
  return results;
}

