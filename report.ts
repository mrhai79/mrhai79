/*
 * REPORT · what the client receives.
 * This module formats the analysis findings into a concise Markdown report.
 * The report layout is:
 *   1. Verdict – a short headline summarising the wallet performance.
 *   2. Key numbers – realised PnL for 30 d, 90 d and overall, plus current unrealised PnL.
 *   3. Evidence – bullet list of links or references that back the numbers.
 */
export type Findings = {
  /** Short headline, e.g. "Positive performance" or "Losses observed" */
  title: string;
  /** Human‑readable bullet points with the main numbers */
  points: string[];
  /** URLs or citations that support the points */
  evidence: string[];
  /** Optional raw data that callers may use programmatically */
  data?: unknown;
};

/**
 * Render a Findings object as Markdown.
 * The output starts with a level‑2 heading (the verdict), then a blank line,
 * then each point as a list item, another blank line, and finally the evidence
 * list prefixed with "Evidence:".  This keeps the report easy to read and
 * copy‑paste for downstream tools.
 */
export function render(f: Findings): string {
  const verdict = `## ${f.title}`;
  const numbers = f.points.map(p => `- ${p}`).join("\n");
  const evidenceHeader = "Evidence:";
  const evidenceList = f.evidence.map(e => `- ${e}`).join("\n");
  return [verdict, "", numbers, "", evidenceHeader, evidenceList].join("\n");
}
