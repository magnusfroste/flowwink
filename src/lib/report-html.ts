/**
 * What the platform adds to an HTML report before it is drawn in its sandboxed
 * frame (ReportBody). Two things a `srcdoc` frame gets wrong by itself
 * (2026-12-22, optic's "Trusted – principen": no link in it worked):
 *
 *  - A link `#section` resolves against the PARENT's address (the admin page),
 *    so a click loaded another document into the frame instead of scrolling.
 *    The shim scrolls to the anchor instead.
 *  - A link with no target loaded the admin app inside the frame, where it has
 *    no origin and no session. `<base target="_blank">` opens it in a tab of
 *    its own; a link's own `target` still wins.
 *
 * The shim runs inside the sandbox like the report's own scripts: no origin,
 * no session. It is placed first in <head>, before the report's own code.
 */
export const REPORT_SHIM_MARKER = 'data-flowwink-report-shim';

const SHIM_SCRIPT = `<script ${REPORT_SHIM_MARKER}>document.addEventListener('click',function(e){var t=e.target;var a=t&&t.closest?t.closest('a[href^="#"]'):null;if(!a)return;e.preventDefault();var id=decodeURIComponent(a.getAttribute('href').slice(1));var el=id?(document.getElementById(id)||document.getElementsByName(id)[0]):null;if(el)el.scrollIntoView({behavior:'smooth',block:'start'});else if(!id)window.scrollTo({top:0,behavior:'smooth'});},true);</script>`;

export function prepareReportHtml(content: string): string {
  const base = /<base\b/i.test(content) ? '' : '<base target="_blank">';
  const inject = base + SHIM_SCRIPT;
  if (/<head\b[^>]*>/i.test(content)) return content.replace(/<head\b[^>]*>/i, (m) => m + inject);
  if (/<html\b[^>]*>/i.test(content)) return content.replace(/<html\b[^>]*>/i, (m) => `${m}<head>${inject}</head>`);
  return inject + content;
}
