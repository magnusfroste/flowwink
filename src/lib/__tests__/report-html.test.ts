import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { prepareReportHtml, REPORT_HEIGHT_MESSAGE, REPORT_SHIM_MARKER } from '@/lib/report-html';

/** 2026-12-22, optic's "Trusted – principen": no link in an HTML report worked. */
describe('an HTML report gets the platform shim', () => {
  it('goes first in <head>, before the report\'s own code, with a default target', () => {
    const out = prepareReportHtml('<!DOCTYPE html><html lang="sv"><head><meta charset="utf-8"><script>own()</script></head><body></body></html>');
    const head = out.slice(out.indexOf('<head>') + 6);
    expect(head.startsWith('<base target="_blank"><script ' + REPORT_SHIM_MARKER)).toBe(true);
    expect(out.indexOf(REPORT_SHIM_MARKER)).toBeLessThan(out.indexOf('own()'));
  });

  it("keeps the report's own <base>", () => {
    const out = prepareReportHtml('<html><head><base target="_self"></head></html>');
    expect(out.match(/<base\b/g)).toHaveLength(1);
    expect(out).toContain(REPORT_SHIM_MARKER);
  });

  it('a fragment with no <head> or <html> still gets it', () => {
    expect(prepareReportHtml('<h1>Hi</h1>').startsWith('<base target="_blank"><script')).toBe(true);
    expect(prepareReportHtml('<html><body>x</body></html>')).toMatch(/^<html><head><base target="_blank"><script/);
  });

  it('the shim scrolls and tells its height — it reads nothing outside the frame', () => {
    const shim = prepareReportHtml('');
    expect(shim).toMatch(/scrollIntoView/);
    expect(shim).not.toMatch(/top\.|opener|fetch|localStorage|cookie|XMLHttpRequest/);
    // The one word it says to the parent: a height.
    expect(shim.match(/parent/g)).toHaveLength(1);
    expect(shim).toContain(`window.parent.postMessage({type:'${REPORT_HEIGHT_MESSAGE}',height:h},'*')`);
  });
});

describe('a report read as a page', () => {
  const read = (p: string) => readFileSync(p, 'utf8');

  it('the frame takes a height only from its own window, and only a number', () => {
    const body = read('src/components/admin/reports/ReportBody.tsx');
    expect(body).toMatch(/e\.source !== frame\.current\.contentWindow/);
    expect(body).toMatch(/typeof data\.height !== 'number'/);
    expect(body).toMatch(/MAX_FRAME_HEIGHT/);
  });

  it('opened as a page, it is behind every admin gate and still in its frame', () => {
    const page = read('src/pages/admin/ReportFullPage.tsx');
    expect(page).toMatch(/<AdminLayout bare>/);
    expect(page).toMatch(/<ReportBody format="html" content=\{version\.content\} layout="fill" \/>/);
    expect(page).not.toMatch(/dangerouslySetInnerHTML/);
    expect(read('src/App.tsx')).toMatch(/path: "\/admin\/reports\/:slug\/page", element: <ReportFullPage \/>/);
    // bare draws no chrome, but every gate above it still runs.
    const layout = read('src/components/admin/AdminLayout.tsx');
    expect(layout.indexOf('if (bare)')).toBeGreaterThan(layout.indexOf('moduleOffForRoute(location.pathname'));
  });
});

describe('a report follows the platform page', () => {
  it('reads at the document width, written or HTML, on the reports page and as a page', () => {
    const list = readFileSync('src/pages/admin/ReportsPage.tsx', 'utf8');
    expect(list).toMatch(/<ReadingColumn as="article" width="document"/);
    expect(list).not.toMatch(/'full'/);
    const page = readFileSync('src/pages/admin/ReportFullPage.tsx', 'utf8');
    expect(page.match(/<ReadingColumn width="document"/g)).toHaveLength(2);
  });
});
