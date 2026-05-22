import { structuredReviewJsonSchema, type ReviewTask } from "../domain/types.js";

export function buildReviewPrompt(task: ReviewTask): string {
  const persona = task.personaSystemPrompt ? `${task.personaSystemPrompt}\n\n` : "";
  return `${persona}You are reviewing a Git diff. Return only valid JSON matching this schema:

${JSON.stringify(structuredReviewJsonSchema, null, 2)}

Reviewer id: ${task.reviewerId}
Model id: ${task.model.id}

Review instructions:
${task.instructions}

Rules:
- Report only actionable issues caused or exposed by this diff.
- Include file and line numbers when they are clear from the diff.
- Do not report style preferences unless they affect maintainability, safety, correctness, or performance.
- Use severity "high" or "critical" only for concrete user-impacting defects, security issues, data loss, or build/runtime breakage.

Git diff:
\`\`\`diff
${task.diff}
\`\`\`
`;
}

export const defaultReviewInstructions =
  "Find correctness, security, performance, maintainability, and architecture issues. Prefer precise findings over broad commentary.";

