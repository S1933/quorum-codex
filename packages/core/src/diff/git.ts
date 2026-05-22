import { spawn } from "node:child_process";

export interface DiffOptions {
  readonly cwd: string;
  readonly base?: string;
  readonly staged?: boolean;
  readonly uncommitted?: boolean;
}

export interface CollectedDiff {
  readonly text: string;
  readonly files: number;
  readonly bytes: number;
}

export async function collectGitDiff(options: DiffOptions): Promise<CollectedDiff> {
  const args = ["diff", "--no-ext-diff", "--no-color"];
  if (options.staged) {
    args.push("--staged");
  } else if (options.base) {
    args.push(`${options.base}...HEAD`);
  }

  const text = await runGit(args, options.cwd);
  const withUntracked =
    options.uncommitted || (!options.staged && !options.base)
      ? `${text}${await collectUntrackedDiff(options.cwd)}`
      : text;

  return {
    text: withUntracked.trim(),
    files: countDiffFiles(withUntracked),
    bytes: Buffer.byteLength(withUntracked)
  };
}

function countDiffFiles(diff: string): number {
  return new Set(
    diff
      .split("\n")
      .filter((line) => line.startsWith("diff --git "))
      .map((line) => line)
  ).size;
}

async function collectUntrackedDiff(cwd: string): Promise<string> {
  const files = (await runGit(["ls-files", "--others", "--exclude-standard"], cwd))
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  if (files.length === 0) {
    return "";
  }

  const chunks = await Promise.all(
    files.map(async (file) => {
      const content = await runGit(["--no-pager", "diff", "--no-index", "--", "/dev/null", file], cwd, true);
      return content.replaceAll("/dev/null", "a/dev/null");
    })
  );
  return `\n${chunks.join("\n")}`;
}

function runGit(args: string[], cwd: string, allowExitOne = false): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn("git", args, { cwd, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0 || (allowExitOne && code === 1)) {
        resolve(stdout);
      } else {
        reject(new Error(`git ${args.join(" ")} failed (${code}): ${stderr.trim()}`));
      }
    });
  });
}

