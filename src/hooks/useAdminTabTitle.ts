/**
 * The browser tab says where you are (2026-12-25). Every admin page was a tab
 * called "Website" — the brandless `index.html` title — so ten open tabs were
 * ten tabs of the same name. The tab now reads the page's own heading (the
 * record's name on a record, the page's title on a list) and the business:
 * "Erik Lund · Nordbrygg".
 *
 * Read from the page's first <h1>, the one heading every admin page draws, and
 * followed as it changes (a record loads, a page is renamed) — so no page has
 * to remember to set it, and a new page has it from its first day. A page
 * whose heading is not a name says its tab's name with `data-tab-title`
 * (`AdminPageHeader tabTitle`).
 */
import { useEffect } from 'react';
import { useBranding } from '@/providers/BrandingProvider';

const MAX = 60;

export function adminTabTitle(heading: string | null | undefined, site: string): string {
  const h = (heading ?? '').replace(/\s+/g, ' ').trim();
  if (!h || h === site) return site;
  const short = h.length > MAX ? `${h.slice(0, MAX - 1).trimEnd()}…` : h;
  return `${short} · ${site}`;
}

export function useAdminTabTitle(enabled = true) {
  const { branding } = useBranding();
  const site = branding?.organizationName?.trim() || branding?.adminName?.trim() || 'FlowWink';
  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return;
    const previous = document.title;
    let frame = 0;
    const apply = () => {
      frame = 0;
      // A page names its tab itself where its heading is not a name (a
      // greeting, an empty chat's question): `data-tab-title`.
      const named = document.querySelector('[data-tab-title]');
      const h1 = document.querySelector('main h1') ?? document.querySelector('h1');
      const next = adminTabTitle(named?.getAttribute('data-tab-title') || h1?.textContent, site);
      if (document.title !== next) document.title = next;
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(apply);
    };
    apply();
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['data-tab-title'] });
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
      document.title = previous;
    };
  }, [enabled, site]);
}
