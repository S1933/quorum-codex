import type { ConsensusFinding, ConsensusReport, Finding, ReviewResult } from "../domain/types.js";

const severityRank = { info: 0, low: 1, medium: 2, high: 3, critical: 4 } as const;

export function buildConsensus(
  runId: string,
  results: ReviewResult[],
  weights: Record<string, number>
): ConsensusReport {
  const clusters: Array<{ key: string; findings: Array<Finding & { reviewerId: string; modelId: string }> }> = [];

  for (const result of results) {
    for (const finding of result.findings) {
      const enriched = { ...finding, reviewerId: result.reviewerId, modelId: result.modelId };
      const match = clusters.find((cluster) => isSimilar(cluster.findings[0], enriched));
      if (match) {
        match.findings.push(enriched);
      } else {
        clusters.push({ key: clusterKey(enriched), findings: [enriched] });
      }
    }
  }

  const findings: ConsensusFinding[] = clusters
    .map((cluster, index) => {
      const reviewers = [...new Set(cluster.findings.map((finding) => finding.reviewerId))];
      const modelIds = [...new Set(cluster.findings.map((finding) => finding.modelId))];
      const representative = cluster.findings
        .slice()
        .sort((a, b) => severityRank[b.severity] - severityRank[a.severity] || b.confidence - a.confidence)[0];
      const weight = reviewers.reduce((sum, reviewer) => sum + (weights[reviewer] ?? 1), 0);
      const maxWeight = Object.values(weights).reduce((sum, item) => sum + item, 0) || weight || 1;
      const medianConfidence = median(cluster.findings.map((finding) => finding.confidence));

      return {
        id: `QF-${String(index + 1).padStart(3, "0")}`,
        title: representative.title,
        body: representative.body,
        severity: representative.severity,
        category: representative.category,
        file: representative.file,
        startLine: representative.startLine,
        endLine: representative.endLine,
        confidence: medianConfidence,
        consensusScore: round((weight / maxWeight) * medianConfidence),
        reviewers,
        modelIds,
        findings: cluster.findings,
        hasConflict: cluster.findings.some((finding) => finding.contradicts.length > 0)
      };
    })
    .sort((a, b) => severityRank[b.severity] - severityRank[a.severity] || b.consensusScore - a.consensusScore);

  return {
    runId,
    summary: summarize(results, findings),
    results,
    findings,
    diagnostics: results.flatMap((result) => result.diagnostics)
  };
}

function summarize(results: ReviewResult[], findings: ConsensusFinding[]): string {
  if (findings.length === 0) {
    return `No actionable findings from ${results.length} reviewer(s).`;
  }
  return `${findings.length} consensus finding(s) from ${results.length} reviewer(s).`;
}

function isSimilar(a: Finding, b: Finding): boolean {
  if (a.file && b.file && normalizePath(a.file) !== normalizePath(b.file)) {
    return false;
  }
  if (a.category.toLowerCase() !== b.category.toLowerCase()) {
    return false;
  }
  if (a.startLine && b.startLine && Math.abs(a.startLine - b.startLine) > 8) {
    return false;
  }
  return tokenSimilarity(a.title, b.title) >= 0.45 || tokenSimilarity(a.body, b.body) >= 0.35;
}

function clusterKey(finding: Finding): string {
  return [normalizePath(finding.file ?? "workspace"), finding.category.toLowerCase(), finding.startLine ?? 0].join(":");
}

function normalizePath(file: string): string {
  return file.replace(/^a\//, "").replace(/^b\//, "");
}

function tokenSimilarity(a: string, b: string): number {
  const left = new Set(tokens(a));
  const right = new Set(tokens(b));
  if (left.size === 0 || right.size === 0) return 0;
  const intersection = [...left].filter((token) => right.has(token)).length;
  return intersection / Math.max(left.size, right.size);
}

function tokens(value: string): string[] {
  return value.toLowerCase().match(/[a-z0-9_]{4,}/g) ?? [];
}

function median(values: number[]): number {
  const sorted = values.slice().sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? round((sorted[middle - 1] + sorted[middle]) / 2) : sorted[middle];
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

