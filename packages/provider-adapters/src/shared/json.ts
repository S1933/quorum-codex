import { reviewResultSchema, type ReviewResult } from "@quorum-codex/core";

export function parseReviewJson(input: string, defaults: Omit<ReviewResult, "findings" | "summary" | "overallConfidence">): ReviewResult {
  const parsed = JSON.parse(extractJson(input));
  const candidate = {
    ...parsed,
    reviewerId: defaults.reviewerId,
    providerId: defaults.providerId,
    modelId: defaults.modelId,
    diagnostics: defaults.diagnostics ?? [],
    raw: parsed
  };
  return reviewResultSchema.parse(candidate);
}

export function extractJson(input: string): string {
  const trimmed = input.trim();
  if (trimmed.startsWith("{")) {
    return trimmed;
  }

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    return fenced[1].trim();
  }

  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start >= 0 && end > start) {
    return trimmed.slice(start, end + 1);
  }

  throw new Error("Provider output did not contain a JSON object");
}

