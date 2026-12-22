import { describe, it, expect } from 'vitest';
import { prepareReportHtml, REPORT_SHIM_MARKER } from '@/lib/report-html';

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

  it('the shim only scrolls: it reads nothing outside the frame', () => {
    const shim = prepareReportHtml('');
    expect(shim).toMatch(/scrollIntoView/);
    expect(shim).not.toMatch(/parent|top\.|opener|postMessage|fetch|localStorage|cookie/);
  });
});
