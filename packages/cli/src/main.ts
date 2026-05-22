#!/usr/bin/env node
import path from "node:path";
import {
  defaultConfigPath,
  EventBus,
  loadConfig,
  ProviderRegistry,
  renderTerminalReport,
  runReviewPipeline,
  shouldFail,
  type Severity
} from "@quorum-codex/core";
import { createProviderAdapter } from "@quorum-codex/provider-adapters";

interface CliOptions {
  readonly command: string;
  readonly configPath: string;
  readonly pipeline: string;
  readonly base?: string;
  readonly staged: boolean;
  readonly uncommitted: boolean;
  readonly reportPath?: string;
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2), process.cwd());

  if (options.command === "init") {
    printInitHint();
    return;
  }

  if (options.command === "help") {
    printHelp();
    return;
  }

  if (options.command !== "review" && options.command !== "doctor" && options.command !== "config") {
    printHelp();
    process.exitCode = 2;
    return;
  }

  const config = await loadConfig(options.configPath, process.env);
  const registry = new ProviderRegistry();
  for (const [id, providerConfig] of Object.entries(config.providers)) {
    registry.register(createProviderAdapter(id, providerConfig));
  }

  if (options.command === "config") {
    console.log(JSON.stringify(config, null, 2));
    return;
  }

  if (options.command === "doctor") {
    let ok = true;
    for (const provider of registry.list()) {
      const health = await provider.healthCheck({ cwd: process.cwd(), env: process.env });
      ok = ok && health.ok;
      console.log(`${health.ok ? "ok" : "fail"} ${provider.id} (${provider.type}): ${health.message}`);
    }
    process.exitCode = ok ? 0 : 2;
    return;
  }

  const eventBus = new EventBus();
  eventBus.on((event) => {
    if (event.type === "reviewer.started") {
      console.error(`starting reviewer ${event.reviewerId} via ${event.providerId}`);
    }
    if (event.type === "reviewer.failed") {
      console.error(`reviewer ${event.reviewerId} failed: ${event.error}`);
    }
    if (event.type === "report.written") {
      console.error(`report written: ${event.path}`);
    }
  });

  const report = await runReviewPipeline({
    cwd: process.cwd(),
    config,
    registry,
    pipelineName: options.pipeline,
    diff: { cwd: process.cwd(), base: options.base, staged: options.staged, uncommitted: options.uncommitted },
    eventBus,
    reportPath: options.reportPath
  });
  console.log(renderTerminalReport(report));

  const failOn = config.review_pipelines[options.pipeline]?.fail_on as Severity | undefined;
  process.exitCode = shouldFail(report, failOn ?? "high") ? 1 : 0;
}

function parseArgs(args: string[], cwd: string): CliOptions {
  const command = args[0] ?? "help";
  if (command === "--help" || command === "-h") {
    return {
      command: "help",
      configPath: defaultConfigPath(cwd),
      pipeline: "default",
      staged: false,
      uncommitted: false
    };
  }
  let configPath = defaultConfigPath(cwd);
  let pipeline = "default";
  let base: string | undefined;
  let reportPath: string | undefined;
  let staged = false;
  let uncommitted = false;

  for (let index = 1; index < args.length; index++) {
    const arg = args[index];
    if (arg === "--config" || arg === "-c") {
      configPath = path.resolve(args[++index]);
    } else if (arg === "--pipeline" || arg === "-p") {
      pipeline = args[++index];
    } else if (arg === "--base") {
      base = args[++index];
    } else if (arg === "--staged") {
      staged = true;
    } else if (arg === "--uncommitted") {
      uncommitted = true;
    } else if (arg === "--report") {
      reportPath = args[++index];
    } else if (arg === "--help" || arg === "-h") {
      return { command: "help", configPath, pipeline, staged, uncommitted };
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return { command, configPath, pipeline, base, staged, uncommitted, reportPath };
}

function printHelp(): void {
  console.log(`Usage:
  quorum review [--config quorum.yaml] [--pipeline default] [--base main] [--staged] [--uncommitted] [--report path]
  quorum doctor [--config quorum.yaml]
  quorum config [--config quorum.yaml]
  quorum init
`);
}

function printInitHint(): void {
  console.log(`Create quorum.yaml:

providers:
  codex: { type: codex, command: codex }

models:
  codex-review: { provider: codex, model: gpt-5.5 }

reviewers:
  codex: { model: codex-review, weight: 1 }

review_pipelines:
  default:
    input: git-diff
    parallel: true
    reviewers: [codex]
    fail_on: high
`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 2;
});
