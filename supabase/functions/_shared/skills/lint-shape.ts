// What a skill lint answers (2026-11-29). lint_skill over every enabled skill
// answered each skill's whole report, warnings and notes included — 58 860
// characters on liteit's heartbeat, twice in one run (the second time asked
// `summary_only: true`, which nothing read), and the next three steps carried
// it at 27 000 tokens each. A lint over all skills now lists the blocking
// errors whole and counts the rest by rule, with a few skills named per rule.
// `summary_only` is the counts alone; `full: true` (or include_passing, or one
// skill_name) is every report.

export interface LintFindingLike { severity: string; rule: string; message?: string; fix?: string }
export interface LintReportLike { skill_name: string; findings: LintFindingLike[]; [k: string]: unknown }

export const LINT_EXAMPLES_PER_RULE = 5;

export function shapeLintReports<R extends LintReportLike>(
  reports: R[],
  opts: { full?: boolean; summaryOnly?: boolean } = {},
): { reports?: R[]; blocking_reports?: Array<{ skill_name: string; findings: LintFindingLike[] }>; by_rule?: Array<{ rule: string; severity: string; count: number; skills: string[] }>; note?: string } {
  if (opts.full) return { reports };
  const byRule = new Map<string, { rule: string; severity: string; count: number; skills: string[] }>();
  const blocking: Array<{ skill_name: string; findings: LintFindingLike[] }> = [];
  for (const r of reports) {
    const errors = r.findings.filter((f) => f.severity === 'error');
    if (errors.length) blocking.push({ skill_name: r.skill_name, findings: errors });
    for (const f of r.findings) {
      if (f.severity === 'error') continue;
      const key = `${f.severity}:${f.rule}`;
      const e = byRule.get(key) ?? { rule: f.rule, severity: f.severity, count: 0, skills: [] };
      e.count += 1;
      if (e.skills.length < LINT_EXAMPLES_PER_RULE && !e.skills.includes(r.skill_name)) e.skills.push(r.skill_name);
      byRule.set(key, e);
    }
  }
  const by_rule = [...byRule.values()].sort((a, b) => b.count - a.count);
  const note = 'Warnings and notes are counted by rule with a few skills named; lint one skill (skill_name) or pass full: true for every finding.';
  return opts.summaryOnly ? { by_rule, note } : { blocking_reports: blocking, by_rule, note };
}
