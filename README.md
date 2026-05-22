# Quorum-Codex

Provider-agnostic orchestration for multi-model coding reviews.

V1 ships a reusable TypeScript core, a CLI, and a Claude Code plugin wrapper. It supports local Git diff review, YAML configuration, parallel reviewers, deterministic consensus, terminal output, and Markdown reports.

```sh
pnpm install
pnpm build
pnpm --filter @quorum-codex/cli quorum review --config quorum.yaml
```

