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

export interface ClaudeCodeAdapterOptions {
  readonly id: string;
  readonly command?: string;
}

export class ClaudeCodeAdapter implements ProviderAdapter {
  readonly type = "claude-code" as const;
  readonly id: string;
  private readonly command: string;

  constructor(options: ClaudeCodeAdapterOptions) {
    this.id = options.id;
    this.command = options.command ?? "claude";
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
    return { ok, message: ok ? "Claude Code CLI is available" : `Claude Code CLI not found: ${this.command}` };
  }

  async review(task: ReviewTask, ctx: ProviderContext): Promise<ReviewResult> {
    const result = await runCommand({
      command: this.command,
      args: [
        "--bare",
        "-p",
        "--output-format",
        "json",
        "--json-schema",
        JSON.stringify(structuredReviewJsonSchema),
        "--model",
        task.model.model,
        "--tools",
        "",
        task.instructions
      ],
      cwd: task.repositoryRoot,
      env: ctx.env,
      timeoutMs: task.timeoutMs
    });
    if (result.exitCode !== 0) {
      throw new Error(`Claude Code CLI failed (${result.exitCode}): ${result.stderr.trim()}`);
    }

    const outer = JSON.parse(result.stdout) as { result?: string };
    return parseReviewJson(outer.result ?? result.stdout, {
      reviewerId: task.reviewerId,
      providerId: this.id,
      modelId: task.model.id,
      diagnostics: result.stderr.trim() ? [result.stderr.trim()] : []
    });
  }
}

