import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { shapeLintReports } from '../../../supabase/functions/_shared/skills/lint-shape.ts';

/** lint_skill over every skill answered 58 860 characters on liteit (2026-11-29). */
const report = (name: string, findings: Array<{ severity: string; rule: string }>) => ({ skill_name: name, handler: 'x', findings: findings.map((f) => ({ ...f, message: 'm'.repeat(200), fix: 'f'.repeat(200) })) });

describe('a lint over all skills', () => {
  const reports = [
    report('a', [{ severity: 'error', rule: 'rpc-args' }, { severity: 'warn', rule: 'no-not-for' }]),
    ...Array.from({ length: 40 }, (_, i) => report(`s${i}`, [{ severity: 'warn', rule: 'no-not-for' }, { severity: 'info', rule: 'no-instructions' }])),
  ];
  it('lists the errors whole and counts the rest by rule', () => {
    const r = shapeLintReports(reports);
    expect(r.blocking_reports).toEqual([{ skill_name: 'a', findings: [reports[0].findings[0]] }]);
    expect(r.by_rule?.[0]).toMatchObject({ rule: 'no-not-for', count: 41 });
    expect(r.by_rule?.[0].skills).toHaveLength(5);
    expect(JSON.stringify(r).length).toBeLessThan(JSON.stringify(reports).length / 10);
  });
  it('summary_only is the counts; full over many skills is still capped; one skill is whole', () => {
    expect(shapeLintReports(reports, { summaryOnly: true }).blocking_reports).toBeUndefined();
    // nordbrygg, 2026-12-05: full: true over 688 skills answered 80 800 characters twice a day.
    expect(shapeLintReports(reports, { full: true }).reports).toBeUndefined();
    expect(shapeLintReports(reports.slice(0, 10), { full: true }).reports).toHaveLength(10);
    expect(shapeLintReports(reports, { full: true, single: true }).reports).toHaveLength(41);
    const many = Array.from({ length: 60 }, (_, i) => report(`e${i}`, [{ severity: 'error', rule: 'not-null' }]));
    const r = shapeLintReports(many);
    expect(r.blocking_reports).toHaveLength(25);
    expect(r.blocking_total).toBe(60);
    expect(r.by_rule?.[0]).toMatchObject({ rule: 'not-null', count: 60 });
  });
  it('the handler reads summary_only and full, and one skill is answered whole', () => {
    const core = readFileSync('supabase/functions/_shared/execute/core.ts', 'utf8');
    expect(core).toMatch(/full: Boolean\(targetName\) \|\| includePassing \|\| args\.full === true,\n\s+single: Boolean\(targetName\),\n\s+summaryOnly: args\.summary_only === true,/);
    const dev = readFileSync('src/lib/modules/developer-module.ts', 'utf8');
    expect(dev).toMatch(/"summary_only":\{"type":"boolean"/);
    // "all" means every skill (nordbrygg asked for skill "all" and was told it did not exist).
    expect(core).toMatch(/const targetName = \/\^\(all\|\\\*\|every\|any\)\$\/i\.test\(rawTarget\) \? '' : rawTarget;/);
  });
});
