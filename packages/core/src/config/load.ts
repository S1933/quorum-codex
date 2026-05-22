import { readFile } from "node:fs/promises";
import path from "node:path";
import yaml from "js-yaml";
import { quorumConfigSchema, type QuorumConfig } from "./schema.js";

export async function loadConfig(configPath: string, env: NodeJS.ProcessEnv): Promise<QuorumConfig> {
  const absolute = path.resolve(configPath);
  const text = await readFile(absolute, "utf8");
  const parsed = yaml.load(text);
  const resolved = resolveEnvRefs(parsed, env);
  return quorumConfigSchema.parse(resolved);
}

export function resolveEnvRefs(value: unknown, env: NodeJS.ProcessEnv): unknown {
  if (typeof value === "string" && value.startsWith("env:")) {
    const name = value.slice("env:".length);
    const resolved = env[name];
    if (!resolved) {
      throw new Error(`Missing required environment variable: ${name}`);
    }
    return resolved;
  }

  if (Array.isArray(value)) {
    return value.map((item) => resolveEnvRefs(item, env));
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, resolveEnvRefs(item, env)])
    );
  }

  return value;
}

export function defaultConfigPath(cwd: string): string {
  return path.join(cwd, "quorum.yaml");
}

