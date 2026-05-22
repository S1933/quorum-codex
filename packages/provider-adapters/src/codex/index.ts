import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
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
import { commandExists, runCommand } from "../shared/subprocess.js";

export interface CodexAdapterOptions {
  readonly id: string;
  readonly command?: string;
}

export class CodexAdapter implements ProviderAdapter {
  readonly type = "codex" as const;
  readonly id: string;
  private readonly command: string;

  constructor(options: CodexAdapterOptions) {
    this.id = options.id;
    this.command = options.command ?? "codex";
  }

  capabilities(): ProviderCapabilities {
    return {
      transport: "cli",
      streaming: true,
      nativeStructuredOutput: true,
      toolUse: true,
      mcp: true,
      localExecution: true,
      sandboxModes: ["read-only", "workspace-write"]
    };
  }

  async healthCheck(ctx: ProviderContext): Promise<ProviderHealth> {
    const ok = await commandExists(this.command, ctx.cwd, ctx.env);
    return { ok, message: ok ? "Codex CLI is available" : `Codex CLI not found: ${this.command}` };
  }

  async review(task: ReviewTask, ctx: ProviderContext): Promise<ReviewResult> {
    const temp = await mkdtemp(path.join(os.tmpdir(), "quorum-codex-"));
    const schemaPath = path.join(temp, "review.schema.json");
    await writeFile(schemaPath, JSON.stringify(structuredReviewJsonSchema), "utf8");

    const result = await runCommand({
      command: this.command,
      args: ["exec", "--sandbox", "read-only", "--output-schema", schemaPath, "-m", task.model.model, "-"],
      cwd: task.repositoryRoot,
      env: ctx.env,
      input: task.instructions,
      timeoutMs: task.timeoutMs
    });
    if (result.exitCode !== 0) {
      throw new Error(`Codex CLI failed (${result.exitCode}): ${result.stderr.trim()}`);
    }
    return parseReviewJson(result.stdout, {
      reviewerId: task.reviewerId,
      providerId: this.id,
      modelId: task.model.id,
      diagnostics: result.stderr.trim() ? [result.stderr.trim()] : []
    });
  }
}

