import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  type ProviderAdapter,
  type ProviderCapabilities,
  type ProviderContext,
  type ProviderHealth,
  type ReviewResult,
  type ReviewTask
} from "@quorum-codex/core";
import { parseReviewJson } from "../shared/json.js";
import { commandExists, runCommand } from "../shared/subprocess.js";

export interface AiderAdapterOptions {
  readonly id: string;
  readonly command?: string;
}

export class AiderAdapter implements ProviderAdapter {
  readonly type = "aider" as const;
  readonly id: string;
  private readonly command: string;

  constructor(options: AiderAdapterOptions) {
    this.id = options.id;
    this.command = options.command ?? "aider";
  }

  capabilities(): ProviderCapabilities {
    return {
      transport: "cli",
      streaming: false,
      nativeStructuredOutput: false,
      toolUse: false,
      mcp: false,
      localExecution: true,
      sandboxModes: ["read-only"]
    };
  }

  async healthCheck(ctx: ProviderContext): Promise<ProviderHealth> {
    const ok = await commandExists(this.command, ctx.cwd, ctx.env);
    return { ok, message: ok ? "Aider CLI is available" : `Aider CLI not found: ${this.command}` };
  }

  async review(task: ReviewTask, ctx: ProviderContext): Promise<ReviewResult> {
    const temp = await mkdtemp(path.join(os.tmpdir(), "quorum-aider-"));
    const promptPath = path.join(temp, "prompt.md");
    await writeFile(promptPath, task.instructions, "utf8");

    const result = await runCommand({
      command: this.command,
      args: [
        "--model",
        task.model.model,
        "--chat-mode",
        "ask",
        "--message-file",
        promptPath,
        "--no-auto-commits",
        "--no-dirty-commits",
        "--yes"
      ],
      cwd: task.repositoryRoot,
      env: ctx.env,
      timeoutMs: task.timeoutMs
    });
    if (result.exitCode !== 0) {
      throw new Error(`Aider CLI failed (${result.exitCode}): ${result.stderr.trim()}`);
    }
    return parseReviewJson(result.stdout, {
      reviewerId: task.reviewerId,
      providerId: this.id,
      modelId: task.model.id,
      diagnostics: result.stderr.trim() ? [result.stderr.trim()] : []
    });
  }
}

