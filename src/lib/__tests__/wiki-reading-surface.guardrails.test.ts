/**
 * Wikin är en läsyta — innehållet först, allt annat när man ber om det.
 *
 * Magnus 2026-12-12, när optics wiki hade vuxit till 90 sidor: "wikins fokus
 * skall ju ligga på själva innehållet men nu blir taggarna, metadata och mer
 * lite distraktion … mer Apple — mindre visuellt kluttar men fortsatt
 * högeffektiv", och dispositionen till höger ska vara valfri. Förebilden är
 * Claude-appen: en låda till höger som visar olika saker, fasta knappar uppe
 * till höger.
 *
 * Det som tidigare låg ovanför texten — adressen som etikett, upphovsraden,
 * ordantal, taggredigeraren, fem knappar — och dispositionen som tog en fast
 * fjärdedel på breda skärmar ligger nu i sidopanelen, stängd tills den öppnas.
 *
 * Kvar från 2026-08-29: bredden på sidlistan är läsarens (dras, minns per
 * enhet), och skapandet är tyst medan sökandet har vikten.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8');
const page = read('src/pages/admin/WikiPage.tsx');
const nav = read('src/components/admin/wiki/WikiNav.tsx');
const panel = read('src/components/admin/side-panel/SidePanel.tsx');
const panelState = read('src/hooks/useSidePanelState.ts');

describe('innehållet först', () => {
  it('texten står i en läskolumn, inte i en ram', () => {
    expect(page).toMatch(/max-w-\[680px\]/);
    expect(page).not.toMatch(/rounded-md border bg-card p-6 cursor-text/);
  });

  it('under rubriken står en rad: vem, när, hur lång', () => {
    expect(page).toMatch(/· Updated \{day\(page\.updated_at\)\} · \{minutes\} min read/);
  });

  it('taggar, adress och dispositionen står inte på sidan — de bor i panelen', () => {
    const article = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
    expect(article).not.toMatch(/<WikiTagEditor|<WikiTOC|<Badge/);
    expect(page).toMatch(/id: 'outline', label: 'Outline'/);
    const info = page.slice(page.indexOf("id: 'info'"), page.indexOf("id: 'history'"));
    expect(info).toMatch(/<WikiTagEditor/);
  });
});

describe('panelen till höger är valfri', () => {
  it('stängd tills den öppnas, och minns per enhet', () => {
    expect(panelState).toMatch(/return \{ open: false, tab: defaultTab \}/);
    expect(panelState).toMatch(/localStorage\.setItem\(key/);
    expect(panelState).toMatch(/\} catch \{/);
  });

  it('en knapp uppe till höger öppnar den, och raden under texten öppnar rätt flik', () => {
    expect(page).toMatch(/onClick=\{panel\.toggle\}/);
    expect(page).toMatch(/aria-pressed=\{panel\.open\}/);
    expect(page).toMatch(/panel\.show\('links'\)/);
    expect(page).toMatch(/panel\.show\('history'\)/);
  });

  it('är en plattformskomponent, inte wikins egen', () => {
    // Nästa yta (en kontakt, en faktura) tar samma panel med sina flikar.
    expect(page).toMatch(/from '@\/components\/admin\/side-panel\/SidePanel'/);
    expect(page).toMatch(/useSidePanelState\('wiki', 'outline'\)/);
    expect(panel + panelState).not.toMatch(/from '@\/components\/admin\/wiki/);
  });

  it('Ask går till FlowPilot — wikin bygger ingen egen AI-kedja (Law 3)', () => {
    expect(read('src/components/admin/wiki/WikiAsk.tsx')).toMatch(/<AskTab/);
    const ask = read('src/components/admin/side-panel/AskTab.tsx');
    expect(ask).toMatch(/\/admin\/flowchat\?prompt=/);
    expect(ask).not.toMatch(/functions\/v1|functions\.invoke/);
  });
});

describe('sidlistan', () => {
  it('kan läggas undan, och valet minns per enhet', () => {
    expect(page).toMatch(/localStorage\.getItem\(NAV_KEY\)/);
    expect(page).toMatch(/aria-label=\{isMobile \? 'Show page list'/);
  });

  it('bredden dras, klamras och nås utan mus', () => {
    expect(page).toMatch(/cursor-col-resize/);
    expect(page).toMatch(/Math\.min\(SIDEBAR_MAX, Math\.max\(SIDEBAR_MIN/);
    expect(page).toMatch(/role="separator"/);
    expect(page).toMatch(/e\.key === 'ArrowLeft'/);
    expect(page).toMatch(/e\.key === 'ArrowRight'/);
    expect(page).toMatch(/localStorage\.getItem\(SIDEBAR_KEY\)/);
  });

  it('handtaget finns bara där det finns en lista att dra', () => {
    expect(page).toMatch(/\{showNav && \(/);
    expect(page).toMatch(/const showNav = !isMobile && navOpen && !writing/);
  });

  it('i redigeringsläge kliver listan och panelen undan — men inte för en ny sida', () => {
    expect(page).toMatch(/const writing = editing && !!page/);
    expect(page).toMatch(/\{!writing && \(\s*<SidePanel/);
  });
});

describe('skapandet är tyst, sökandet har vikten', () => {
  it('ingen fylld knapp för New page — en ikon med namn för skärmläsare', () => {
    expect(nav).toMatch(/onClick=\{onNew\}[\s\S]{0,80}aria-label="New page"/);
    expect(page).not.toMatch(/<Button onClick=\{handleNew\} size="sm" className="w-full">/);
  });

  it('sökningen är listans första och tyngsta rad, och ⌘K öppnar den', () => {
    expect(nav.indexOf('Search pages & content…')).toBeLessThan(nav.indexOf('>Pinned<'));
    expect(nav).toMatch(/⌘K/);
    expect(page).toMatch(/e\.key\.toLowerCase\(\) === 'k'\) \{\s*e\.preventDefault\(\);\s*setSearchOpen\(true\)/);
  });
});
