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
    expect(page).toMatch(/<ReadingColumn as="article" width=\{writing && splitPreview \? 'full' : 'document'\}/);
    expect(page).not.toMatch(/rounded-md border bg-card p-6 cursor-text/);
  });

  it('under rubriken står en rad: vem, när, hur lång', () => {
    expect(page).toMatch(/· Updated \{day\(page\.updated_at\)\} · \{minutes\} min read/);
  });

  it('taggar, adress och dispositionen står inte på sidan — de bor i panelen', () => {
    const article = page.slice(page.indexOf('<main'), page.indexOf('</main>'));
    expect(article).not.toMatch(/<WikiTagEditor|<WikiTOC|<Badge/);
    expect(page).toMatch(/id: 'outline', label: 'Outline'/);
    const info = page.slice(page.indexOf("id: 'info'"), page.indexOf("id: 'links'"));
    expect(info).toMatch(/<WikiTagEditor/);
  });
});

describe('panelen till höger är valfri', () => {
  it('stängd tills den öppnas, och minns per enhet', () => {
    // Closed unless a surface asks otherwise — and the wiki does not.
    expect(panelState).toMatch(/defaultOpen = false/);
    expect(panelState).toMatch(/return \{ open: defaultOpen && docks, tab: defaultTab \}/);
    expect(page).toMatch(/useSidePanelState\('wiki', '[a-z]+'\)/);
    expect(panelState).toMatch(/localStorage\.setItem\(key/);
    expect(panelState).toMatch(/\} catch \{/);
  });

  it('en knapp uppe till höger öppnar den, och raden under texten öppnar rätt del', () => {
    expect(page).toMatch(/onClick=\{\(\) => togglePanel\('details'\)\}/);
    expect(page).toMatch(/aria-pressed=\{panel\.open\}/);
    expect(page).toMatch(/showPanel\('details', 'links'\)/);
    expect(page).toMatch(/showPanel\('activity', 'history'\)/);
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
    expect(page).toMatch(/const showNav = !isMobile && navOpen;/);
  });

  it('i redigeringsläge står listan kvar (inget sidledshopp), panelen kliver undan', () => {
    expect(page).toMatch(/const writing = editing && !!page/);
    expect(page.match(/\{!writing && \(\s*<SidePanel/g)?.length).toBe(2);
    // Listan är klickbar medan man skriver — att lämna osparad text frågar först.
    expect(page).toMatch(/useUnsavedChanges\(\{ hasChanges: dirty \}\)/);
    expect(page).toMatch(/<UnsavedChangesDialog blocker=\{blocker\} \/>/);
  });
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

/*
 * Redigering på samma sida (Magnus 2026-12-13, efter att ha skrivit i optics
 * wiki): "det enda som skaver nu är edit — där blir det väldigt mycket en
 * begränsad ruta för långa dokument … ungefär som om man står på samma sida".
 * Rutan var 60 % av skärmen med egen rullning, kolumnen bredare, texten 14 px
 * monospace, och man hamnade överst.
 */
describe('redigering är samma sida som läsning', () => {
  const editor = read('src/components/admin/wiki/WikiSourceEditor.tsx');
  const md = read('src/components/admin/wiki/WikiMarkdown.tsx');

  it('ingen ruta: fältet växer med texten och sidan rullar', () => {
    expect(page).not.toMatch(/min-h-\[60vh\]/);
    expect(editor).toMatch(/ta\.style\.height = `\$\{ta\.scrollHeight\}px`/);
    expect(editor).toMatch(/overflow-hidden/);
    expect(editor).toMatch(/useLayoutEffect\(fit, \[value\]\)/);
  });

  it('samma kolumn och samma typ som läsläget', () => {
    expect(page).not.toMatch(/writing \? 'max-w-3xl'/);
    // Samma storlek som läsläget — läsarens egen (READING_TEXT, 2026-12-13).
    expect(page).toMatch(/<WikiSourceEditor[\s\S]{0,200}className=\{READING_TEXT\}/);
    expect(page).not.toMatch(/font-mono text-sm leading-relaxed/);
  });

  it('platsen följer med: blocken bär sin källrad, och bytet rättar rullningen', () => {
    expect(md).toMatch(/rehypePlugins=\{\[rehypeSourceLines\]\}/);
    expect(page).toMatch(/onDoubleClick=\{\(e\) => startEditing\(e\.target as HTMLElement\)\}/);
    expect(page).toMatch(/rememberSourcePosition\(\);\s*setEditing\(false\)/);
    expect(page).toMatch(/scrollParent\(ta\)\.scrollTop \+= y - anchor\.top/);
  });

  it('en omhämtning medan man skriver kastar inte ut en ur texten', () => {
    expect(page).toMatch(/if \(editingRef\.current && hydratedSlug\.current === slug\) return;/);
  });

  it('AI-verktygen hittar fortfarande fältet', () => {
    expect(editor).toMatch(/data-ai-md-target/);
  });
});

/*
 * Rubrikerna bröts nästan alltid (Magnus 2026-12-13): "svenska ord är
 * långa". H1 36 px och prose-H2 1.5em i en 720 px-kolumn.
 */
describe('rubrikerna ryms', () => {
  const md = read('src/components/admin/wiki/WikiMarkdown.tsx');

  it('titeln är 30 px som på kontakt- och företagssidan, och bryts jämnt', () => {
    expect(page).toMatch(/<h1 className="text-balance break-words text-3xl/);
    expect(page).not.toMatch(/text-4xl/);
  });

  it('brödtextens rubriker har en lugnare skala än prose', () => {
    expect(md).toMatch(/prose-headings:text-balance/);
    expect(md).toMatch(/prose-h2:text-\[1\.3em\]/);
  });
});

/*
 * Som en kontakt (Magnus 2026-12-14): "jag noterar att vi har minimenu i side
 * panel och att revisioner inte ligger i en activity panel … skall vi inte
 * försöka likna contacts". Två paneler — Activity (sidans versioner) och
 * detaljerna (disposition, info, länkar, Ask) — delar i stället för flikar,
 * och sidans namn är menyn.
 */
describe('wikin är byggd som en kontakt', () => {
  it('versionerna står i Activity-panelen, inte bland detaljerna', () => {
    expect(page).toMatch(/useSidePanelState\('wiki-activity', 'history'\)/);
    const activity = page.slice(page.indexOf('const activitySections'), page.indexOf('const sections'));
    expect(activity).toMatch(/<WikiHistoryList/);
    const details = page.slice(page.indexOf('const sections'), page.indexOf('const ask ='));
    expect(details).not.toMatch(/<WikiHistoryList/);
  });

  it('detaljerna är delar, inte flikar — och Ask sitter i panelens huvud', () => {
    expect(page).not.toMatch(/SidePanelTab|tabs=\{/);
    expect(page).toMatch(/sections=\{sections\}\s*ask=\{ask\}/);
    expect(page).not.toMatch(/id: 'ask'/);
  });

  it('sidans namn är menyn; ingen ··· uppe till höger', () => {
    expect(page).toMatch(/<RecordTitleMenu name=\{page\.title \|\| slug\}/);
    expect(page).not.toMatch(/MoreHorizontal/);
    const menu = page.slice(page.indexOf('<RecordTitleMenu'), page.indexOf('</RecordTitleMenu>'));
    // Radera sist, efter en avdelare.
    expect(menu.trimEnd().endsWith('Delete page</DropdownMenuItem>')).toBe(true);
    expect(menu).toMatch(/<ReadingTextSize \/>/);
  });

  it('under BOTH_FIT är en panel öppen i taget', () => {
    expect(page).toMatch(/const BOTH_FIT = \d+;/);
    expect(page).toMatch(/other\.open && window\.innerWidth < BOTH_FIT\) other\.setOpen\(false\)/);
  });
});
