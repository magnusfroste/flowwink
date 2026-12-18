import { createHash } from 'node:crypto';
import type { Scenario, ScenarioModule } from '../lib';

/**
 * Sign-to-Serve: a 24-month service agreement at 10 000 kr a month with one
 * appendix is drafted from a template, sent for signature and signed by the
 * customer on the public token endpoint. A second agreement is declined.
 * The end state that must hold: the signature's content hash covers body AND
 * appendix and still verifies afterwards (a signed agreement cannot be changed),
 * exactly one service is born from the signature (provider = contract, 24
 * months, 10 000 kr), the contract bills it (12 500 kr incl. VAT, once per
 * period) and the subscription biller refuses it, and a declined agreement
 * gives birth to nothing.
 */
const FN_URL = (process.env.BATTERY_FN_URL ?? 'http://127.0.0.1:54321/functions/v1').replace(/\/$/, '');

async function run(s: Scenario): Promise<void> {
  // Where a person sees the outcome — proven to the screen by `npm run qa:process-views`.
  s.shows('the agreement is in the contract list', '/admin/contracts', `Fiberavtal ${s.tag}`);
  const customerEmail = `fiber-${s.tag}@example.test`;
  const customerName = `Battery Fiber AB ${s.tag}`;

  // ── Template ──────────────────────────────────────────────────────────────
  await s.mustRefuse('a template without a body is refused', 'manage_contract_template',
    { action: 'create', name: `Battery tom mall ${s.tag}`, body_markdown: '' }, /body|empty|required/i);
  const body = [
    '**Avtalsnummer:** {{contract.number}} · **Upprättat:** {{today}}',
    '**Leverantör:** {{supplier.name}} · **Kund:** {{counterparty.name}} ({{counterparty.email}})',
    '## §1 Tjänsten', 'Leverantören levererar fiberanslutning enligt Bilaga 1 till Kunden under avtalstiden.',
    '## §4 Avtalade rader', '{{quote.lines}}',
    '## §5 Avtalstid', 'Avtalet gäller från {{start_date}} till {{end_date}}. Avtalets totala värde är {{value}} {{currency}}.',
    '## §6 Betalning', 'Tjänsten faktureras månadsvis i förskott med 30 dagars betalningsvillkor.',
  ].join('\n\n');
  const tpl = await s.must('the organisation authors its service agreement template', 'manage_contract_template', {
    action: 'create', name: `Battery serviceavtal ${s.tag}`, description: 'process battery', contract_type: 'service', language: 'sv', body_markdown: body,
  });
  const templateId = s.idOf(tpl, 'template');
  s.check('every token in the template is one the renderer knows', ((tpl.unrendered_tokens ?? []) as unknown[]).length === 0, JSON.stringify(tpl.unrendered_tokens));
  const listed = await s.must('the template is discoverable', 'list_contract_templates', { contract_type: 'service' });
  s.check('list_contract_templates returns it', JSON.stringify(listed).includes(templateId), JSON.stringify(listed).slice(0, 200));

  // An unsaid language was 'sv' on every site; the signing page and the mails now follow it.
  const unsaid = await s.must('a template that does not say its language', 'manage_contract_template', {
    action: 'create', name: `Battery utan språk ${s.tag}`, contract_type: 'other', body_markdown: '# Text' });
  const siteLang = (await s.one<{ l: string | null }>(`select lower(split_part(value->>'default', '-', 1)) as l from site_settings where key = 'site_languages'`))?.l ?? 'en';
  s.equal('is born in the site\'s language', unsaid.language, siteLang);

  // ── The terms page ────────────────────────────────────────────────────────
  // is_public decides what the website shows; an agent could not set it until 2026-12-15 (optic).
  const onTermsPage = async (id: string) => !!(await s.one<{ id: string }>('select id from public.get_public_terms() where id = $1', [id]));
  const publicTerms = (name: string, text: string) => ({ action: 'create', name: `${name} ${s.tag}`, contract_type: 'other', language: 'sv',
    description: 'internal note', body_markdown: `# ${name}\n\n${text}`, is_public: true });
  await s.mustRefuse('terms with an undecided value are not published', 'manage_contract_template',
    publicTerms('Battery utkast', 'Fel avhjälps inom [X dagar].'), /\[X dagar\]/);
  const termsIds: string[] = [];
  for (const name of ['Battery villkor', 'Battery produktspecifikation']) {
    const doc = await s.must(`${name} is published`, 'manage_contract_template', publicTerms(name, '*Bilaga till Order nr [HUVUDAVTALETS NUMMER]*\n\nFel avhjälps inom 5 dagar. Se [villkoren](https://example.test).'));
    termsIds.push(s.idOf(doc, 'template'));
  }
  s.check('both documents of the same type are on the terms page', (await onTermsPage(termsIds[0])) && (await onTermsPage(termsIds[1])), termsIds.join(', '));
  // FINDING 2026-12-15 (optic): the terms are also the order's appendix, so their first line names an order the visitor does not have.
  const shown = (await s.one<{ b: string }>('select body_markdown as b from public.get_public_terms() where id = $1', [termsIds[0]]))?.b ?? '';
  s.check('a visitor reads the terms without the line about an order', shown.includes('Fel avhjälps inom 5 dagar') && !/HUVUDAVTALETS|Bilaga till Order/.test(shown), shown.slice(0, 200));
  s.check('the internal description is not handed to visitors',
    (await s.one<{ description: string | null }>('select description from public.get_public_terms() where id = $1', [termsIds[0]]))?.description === null, 'description');
  await s.mustRefuse('a published text is not given an undecided value', 'manage_contract_template',
    { action: 'update', template: termsIds[0], body_markdown: 'Fel avhjälps inom [X dagar].' }, /\[X dagar\]/);
  for (const id of termsIds) await s.must('it is taken off the page', 'manage_contract_template', { action: 'update', template: id, is_public: false });
  s.check('and is gone from it', !(await onTermsPage(termsIds[0])) && !(await onTermsPage(termsIds[1])), termsIds.join(', '));

  // ── Quote → contract ──────────────────────────────────────────────────────
  const quote = await s.must('a quote carries the agreed line', 'manage_quote', {
    action: 'create', customer_name: customerName, customer_email: customerEmail, title: `Fiber ${s.tag}`,
    items: [{ description: `Fiber 1000/1000 ${s.tag}`, quantity: 1, unit_price_cents: 1_000_000, tax_rate_pct: 25 }],
  });
  const quoteId = s.idOf(quote, 'quote');
  // The deal behind the quote (2026-12-16): the signed agreement is what wins it.
  const dealLead = (await s.one<{ lead_id: string | null }>('select lead_id from quotes where id = $1', [quoteId]))?.lead_id
    ?? s.idOf(await s.must('the customer is a contact', 'add_lead', { email: customerEmail, name: customerName, source: 'manual' }), 'lead');
  const dealId = s.idOf(await s.must('with a deal being worked', 'manage_deal', {
    action: 'create', lead_id: dealLead, stage: 'negotiation', value_cents: 24_000_000, notes: `battery sign-to-serve ${s.tag}` }), 'deal');
  await s.sql('update quotes set deal_id = $1 where id = $2', [dealId, quoteId]);

  await s.mustRefuse('an agreement with no text is refused', 'manage_contract',
    { action: 'create', counterparty_name: customerName, title: `Battery tomt ${s.tag}` }, /empty contract|template_id|body/i);
  const created = await s.must('the agreement is drafted from the template and the quote', 'manage_contract', {
    action: 'create', template_id: templateId, quote_id: quoteId, counterparty_name: customerName, counterparty_email: customerEmail,
    title: `Fiberavtal ${s.tag}`, start_date: '2026-10-01', end_date: '2028-10-01', value_cents: 24_000_000, currency: 'SEK',
  });
  const contractId = s.idOf(created, 'contract');
  const draft = await s.one<{ contract_number: string; status: string; body_markdown: string; quote_id: string | null; value_cents: string }>(
    'select contract_number, status, body_markdown, quote_id, value_cents from contracts where id = $1', [contractId]);
  s.check('it is a numbered draft (AGR-…)', /^AGR-/.test(draft?.contract_number ?? '') && draft?.status === 'draft', JSON.stringify({ n: draft?.contract_number, s: draft?.status }));
  s.check('the body names the customer, its own number and the term — no token survives',
    !!draft && draft.body_markdown.includes(customerName) && draft.body_markdown.includes(draft.contract_number)
      && draft.body_markdown.includes('2026-10-01') && !/\{\{(?!quote\.lines)/.test(draft.body_markdown), draft?.body_markdown.slice(0, 400));
  // FINDING 2026-09-19: create_contract_from_template reads p_overrides.quote_id, but manage_contract neither declares
  // quote_id nor forwards it (only title/start/end/value/currency) — an agent cannot draft "from the quote": no link, no §4 lines.
  s.check('the agreement is linked to its quote and §4 carries the quoted line',
    draft?.quote_id === quoteId && (draft?.body_markdown ?? '').includes(`Fiber 1000/1000 ${s.tag}`), `quote_id=${draft?.quote_id}; §4: ${(draft?.body_markdown ?? '').match(/§4[\s\S]{0,120}/)?.[0]}`);

  s.check('the line and its sum are both excl. VAT, as the table says',
    /\| Post \| Antal \| À-pris \| Summa exkl\. moms \|/.test(draft?.body_markdown ?? '') && /\| 1 \| 10.000.00 \| 10.000.00 \|/.test(draft?.body_markdown ?? ''),
    (draft?.body_markdown ?? '').match(/\| Post[\s\S]{0,260}/)?.[0] ?? 'no table');

  // FINDING 2026-12-15 (optic): an English order carried the quote's prices under Swedish headings, a monthly
  // price read as a one-off one, and the customer's contact person had no place in the text.
  const monthly = s.idOf(await s.must('a service is sold by the month', 'manage_product', {
    action: 'create', name: `Battery Internet ${s.tag}`, price_cents: 300_000, type: 'recurring' }), 'product');
  const contactEmail = `kim-${s.tag}@example.test`;
  await s.must('the customer has a contact person', 'add_lead', { email: contactEmail, name: `Kim Kontakt ${s.tag}`, phone: '+46 70 000 00 00' });
  const mixedQuote = s.idOf(await s.must('a quote has a one-off fee and a monthly one', 'manage_quote', {
    action: 'create', customer_name: customerName, customer_email: contactEmail, title: `Internet ${s.tag}`,
    items: [{ description: 'Installation', quantity: 1, unit_price_cents: 500_000, tax_rate_pct: 25 },
      { product_id: monthly, description: 'Internet 1 Gbit/s', quantity: 1, unit_price_cents: 300_000, discount_pct: 10, tax_rate_pct: 25 }],
  }), 'quote');
  const enTpl = await s.must('the order has an English template', 'manage_contract_template', {
    action: 'create', name: `Battery order, English ${s.tag}`, contract_type: 'service', language: 'en',
    body_markdown: '# Order\n\nCustomer: {{counterparty.name}}, contact person {{counterparty.contact}}.\n\n## 3. Fees\n\n{{quote.lines}}' });
  s.check('the contact person is a token the platform knows', ((enTpl.unrendered_tokens ?? []) as unknown[]).length === 0, JSON.stringify(enTpl.unrendered_tokens));
  const enOrder = s.idOf(await s.must('the English order is drafted from the quote', 'manage_contract', {
    action: 'create', template_id: s.idOf(enTpl, 'template'), quote_id: mixedQuote, counterparty_name: customerName, counterparty_email: contactEmail, title: `Order EN ${s.tag}` }), 'contract');
  const en = (await s.one<{ b: string }>('select body_markdown as b from contracts where id = $1', [enOrder]))?.b ?? '';
  s.check('its prices are in English, the monthly fee says so, and the discount is on the line',
    /\| Item \| Quantity \| Unit price \| Amount excl\. VAT \|/.test(en) && /3.000.00 per month, 10% discount \| 2.700.00 per month/.test(en)
      && !/moms|Enligt|Antal|accepted quote/i.test(en), en.slice(0, 700));
  s.check('one-off and monthly fees are not added together', /One-off fees excl\. VAT:\*\* 5.000.00/.test(en) && /Per month excl\. VAT:\*\* 2.700.00/.test(en), en.slice(-400));
  // FINDING 2026-12-15: the price was in the text and nowhere else — a service signed from an agent's order cost 0 kr.
  const bills = async (id: string) => {
    const c = await s.one<{ a: string | null; i: string | null; on: boolean }>('select billing_amount_cents as a, billing_interval as i, billing_enabled as on from contracts where id = $1', [id]);
    return `${c?.a}/${c?.i}/${c?.on}`;
  };
  s.equal('the order bills the monthly fee after its discount, not the one-off fee, and not until somebody starts it', await bills(enOrder), '270000/month/false');
  const ownTerms = s.idOf(await s.must('an order states other terms than the quote', 'manage_contract', {
    action: 'create', template_id: s.idOf(enTpl, 'template'), quote_id: mixedQuote, counterparty_name: customerName, counterparty_email: contactEmail,
    title: `Order egna villkor ${s.tag}`, billing_amount_cents: 2_500_000, billing_interval: 'year' }), 'contract');
  s.equal('what was said wins over the quote', await bills(ownTerms), '2500000/year/false');
  s.check('and it names the contact person', en.includes(`contact person Kim Kontakt ${s.tag}`), en.slice(0, 200));

  // FINDING 2026-12-17 (optic): the first order drafted from an accepted quote had 27 [brackets] left. The service, the
  // fees, the term, the interval and the phone were on the quote and the contact; the template had no way to ask for them
  // in tables of its own.
  await s.sql('update quotes set default_term_months = 36 where id = $1', [mixedQuote]);
  const rowsBody = (w: { person: string; once: string; qty: string }) => `# Order {{contract.number}}\n\n${w.person}: {{counterparty.contact}}, {{counterparty.phone}}. Term: {{term}}. Interval: {{billing_interval}}. Last day {{end_date}}.\n\n`
    + `| No | Service | Delivery |\n|---|---|---|\n| {{service.number}} | {{service.name}}, ${w.qty} {{service.quantity}} | [Date] |\n\n`
    + `| No | Item | ${w.once} | Recurring |\n|---|---|---|---|\n| {{line.number}} | {{line.name}} | {{line.one_time_fee}} | {{line.recurring_fee}} |\n\nAfter the tables.`;
  const ownAppendix = `Battery own language ${s.tag}`;
  await s.must('an appendix says the term too', 'manage_contract_template', {
    action: 'create', name: ownAppendix, contract_type: 'other', language: 'en', body_markdown: '# Annex\n\nOrder [HUVUDAVTALETS NUMMER], invoiced {{billing_interval}}, runs {{term}}.' });
  const rowTpl = await s.must('an order has tables of its own', 'manage_contract_template', {
    action: 'create', name: `Battery order, own tables ${s.tag}`, contract_type: 'service', language: 'en', attached_templates: [ownAppendix],
    body_markdown: rowsBody({ person: 'Contact', once: 'One-time', qty: 'quantity' }) });
  s.check('its tokens are ones the platform fills', ((rowTpl.unrendered_tokens ?? []) as unknown[]).length === 0, JSON.stringify(rowTpl.unrendered_tokens));
  const rowOrder = s.idOf(await s.must('it is drafted from the quote, with no dates said', 'manage_contract', {
    action: 'create', template_id: s.idOf(rowTpl, 'template'), quote_id: mixedQuote, counterparty_name: customerName, counterparty_email: contactEmail, title: `Order rows ${s.tag}` }), 'contract');
  const row = await s.one<{ b: string; a: string | null; term: boolean }>(
    `select c.body_markdown as b, (select d.body_markdown from contract_documents d where d.contract_id = c.id limit 1) as a,
            c.end_date = (c.start_date + interval '36 months')::date as term from contracts c where c.id = $1`, [rowOrder]);
  const own = (row?.b ?? '').replace(/[\u00a0\u202f]/g, ' ');
  s.check('the service table has the recurring line only, the fee table both, each with its own number',
    /\| 2 \| Internet 1 Gbit\/s, quantity 1 \| \[Date\] \|/.test(own) && !/Installation, quantity/.test(own)
      && /\| 1 \| Installation \| 5.000.00 \| – \|/.test(own) && /\| 2 \| Internet 1 Gbit\/s \| – \| 2.700.00 per month \|/.test(own)
      && own.endsWith('After the tables.'), own);
  s.check('the phone, the term and the interval come from the sale', own.includes('+46 70 000 00 00. Term: 36 months. Interval: Monthly.') && row?.term === true, own.slice(0, 300));
  s.check('only what a person must decide is left open', JSON.stringify(own.match(/\[[^\]]+\]/g)) === '["[Date]"]' && !own.includes('{{'), own);
  s.check('the appendix says the same, in the order\'s language', /invoiced Monthly, runs 36 months\.$/.test(row?.a ?? ''), row?.a ?? 'no appendix');

  // FINDING 2026-12-17 (optic): one order for fibre and a private AI service asked an AI customer for a route, and each
  // service's product specification was a document the seller had to remember. A part follows the products now, and so
  // does the specification.
  const aiName = `Battery AI ${s.tag}`;
  const netName = `Battery Internet ${s.tag}`;
  const ai = s.idOf(await s.must('a second kind of service is sold', 'manage_product', { action: 'create', name: aiName, price_cents: 900_000, type: 'recurring' }), 'product');
  await s.must('the internet service has its specification, in English', 'manage_contract_template', {
    action: 'create', name: `Battery spec internet ${s.tag}`, contract_type: 'other', language: 'en', products: [netName], body_markdown: '# Internet specification\n\nFor order [HUVUDAVTALETS NUMMER].' });
  const aiSpec = await s.must('the AI service has one, in Swedish only', 'manage_contract_template', {
    action: 'create', name: `Battery spec AI ${s.tag}`, contract_type: 'other', language: 'sv', products: [ai], body_markdown: '# Produktspecifikation AI' });
  s.check('a document names the products it comes with', JSON.stringify(aiSpec.products).includes(aiName), JSON.stringify(aiSpec));
  const partsBody = `# Order\n\n| No | Service |\n|---|---|\n| {{service.number}} | {{service.name}} |\n\n{{#product ${netName}, Battery Fibre that is not sold}}\n## Route\n\n| No | Route |\n|---|---|\n| {{service.number}} | {{service.name}}: [Route] |\n{{/product}}\n\n{{#product ${aiName}}}\n## Model\n\n| No | Model |\n|---|---|\n| {{line.number}} | {{line.name}}: [Model] |\n{{/product}}\n\n{{^product ${aiName}}}\nNo AI in this order.\n{{/product}}\n\nThe end.`;
  const partsTpl = await s.must('one order has parts for each kind of product', 'manage_contract_template', {
    action: 'create', name: `Battery order, parts ${s.tag}`, contract_type: 'service', language: 'en', body_markdown: partsBody });
  s.check('a part that names no product is pointed out, and no part is a token', JSON.stringify(partsTpl.unknown_products) === '["Battery Fibre that is not sold"]'
    && ((partsTpl.unrendered_tokens ?? []) as unknown[]).length === 0, JSON.stringify(partsTpl));
  const bothQuote = s.idOf(await s.must('a deal has both kinds', 'manage_quote', {
    action: 'create', customer_name: customerName, customer_email: contactEmail, title: `Both ${s.tag}`,
    items: [{ description: 'Installation', quantity: 1, unit_price_cents: 500_000, tax_rate_pct: 25 },
      { product_id: monthly, description: 'Internet 1 Gbit/s', quantity: 1, unit_price_cents: 300_000, tax_rate_pct: 25 },
      { product_id: ai, description: 'Private AI, 4 GPU', quantity: 1, unit_price_cents: 900_000, tax_rate_pct: 25 }] }), 'quote');
  const draftParts = async (quote: string, title: string) => {
    const id = s.idOf(await s.must(`the order is drafted: ${title}`, 'manage_contract', {
      action: 'create', template_id: s.idOf(partsTpl, 'template'), quote_id: quote, counterparty_name: customerName, counterparty_email: contactEmail, title: `${title} ${s.tag}` }), 'contract');
    const r = await s.one<{ b: string; docs: string | null }>(
      `select c.body_markdown as b, (select string_agg(d.label, ' + ' order by d.sort_order) from contract_documents d where d.contract_id = c.id) as docs
         from contracts c where c.id = $1`, [id]);
    return { body: r?.b ?? '', docs: r?.docs ?? '' };
  };
  const both = await draftParts(bothQuote, 'both');
  s.check('with both kinds, each part is there with its own service only, and the numbers stay the services\' own',
    /## Route[\s\S]*\| 2 \| Internet 1 Gbit\/s: \[Route\] \|/.test(both.body) && !/Private AI, 4 GPU: \[Route\]/.test(both.body)
      && /## Model[\s\S]*\| 3 \| Private AI, 4 GPU: \[Model\] \|/.test(both.body) && !/Internet 1 Gbit\/s: \[Model\]/.test(both.body)
      && !both.body.includes('No AI in this order.') && !both.body.includes('{{') && both.body.endsWith('The end.'), both.body);
  s.check('and it brings each service\'s specification, the AI one in Swedish since that is the one there is',
    both.docs === `Battery spec internet ${s.tag} + Battery spec AI ${s.tag}`, both.docs);
  const netOnly = await draftParts(mixedQuote, 'internet only');
  s.check('without the AI service, its part is gone and the other side of it is there',
    netOnly.body.includes('## Route') && !netOnly.body.includes('## Model') && netOnly.body.includes('No AI in this order.'), netOnly.body);
  s.check('and only the internet specification comes with it', netOnly.docs === `Battery spec internet ${s.tag}`, netOnly.docs);
  // The orders below are about other things: the internet service stops bringing its specification.
  const unlinked = await s.must('a document can stop coming with a product', 'manage_contract_template', { action: 'update', template: `Battery spec internet ${s.tag}`, products: [] });
  s.check('and says so', JSON.stringify(unlinked.products) === '[]', JSON.stringify(unlinked));

  // Billing dates are the database's calendar, not the file's: the first period opens on the first
  // of THIS month (due today, whatever today is) and the next on the first of next month (never due
  // yet). A literal '2026-09-01' here passed every day of September and billed the period twice on
  // 2026-10-01 — the nightly fresh install's first run, and its first finding about the battery itself.
  const period = await s.one<{ first: string; next: string }>(
    `select date_trunc('month', public.platform_today())::date::text as first,
            (date_trunc('month', public.platform_today()) + interval '1 month')::date::text as next`);
  if (!period) throw new Error('sign-to-serve: could not read the billing calendar from the database');
  await s.must('the recurring fee is seeded: 10 000 kr a month, 25 % VAT, billing on', 'manage_contract', {
    action: 'update', contract_id: contractId, billing_enabled: true, billing_amount_cents: 1_000_000, billing_interval: 'month',
    billing_interval_count: 1, billing_next_date: period.first, billing_tax_rate: 0.25, billing_due_in_days: 30,
  });

  // ── Appendix: part of the agreement ───────────────────────────────────────
  await s.mustRefuse('an appendix without content is refused', 'manage_contract_appendix',
    { action: 'create', contract_id: contractId, label: 'Bilaga 1', title: 'Tom' }, /needs content/i);
  const appendix = await s.must('Bilaga 1 — the service description — is attached', 'manage_contract_appendix', {
    action: 'create', contract_id: contractId, label: 'Bilaga 1', title: 'Tjänstebeskrivning',
    body_markdown: 'Fiberanslutning 1000/1000 Mbit/s, tillgänglighet 99,9 % per kalendermånad.',
  });
  const appendixId = s.idOf(appendix, 'appendix');
  s.equal('the agreement has one appendix, labelled as the body calls it',
    (await s.sql<{ label: string }>('select label from contract_documents where contract_id = $1', [contractId])).map((r) => r.label).join(), 'Bilaga 1');

  // FINDING 2026-10-19 (optic): an appendix attached from a template was stored RAW — a data-processing
  // appendix read "{{counterparty.name}}" where the customer's name belongs — and nothing stopped a
  // half-finished agreement going out (the only check was "the text is not empty"). Proved on an
  // agreement of its own, so the main one keeps exactly the appendices the rest of this scenario counts.
  const probeId = s.idOf(await s.must('a probe agreement is drafted from the same template', 'manage_contract', {
    action: 'create', template_id: templateId, quote_id: quoteId, counterparty_name: customerName, counterparty_email: customerEmail,
    title: `Bilageprov ${s.tag}`, start_date: '2026-10-01', end_date: '2028-10-01', value_cents: 24_000_000, currency: 'SEK',
  }), 'contract');
  const probe = await s.one<{ contract_number: string; body_markdown: string }>(
    'select contract_number, body_markdown from contracts where id = $1', [probeId]);
  const appendixTpl = await s.must('the organisation authors an appendix template', 'manage_contract_template', {
    action: 'create', name: `Battery bilaga ${s.tag}`, contract_type: 'other', language: 'sv',
    body_markdown: '# Bilaga — Kontaktpersoner\n\n**Till avtal:** [HUVUDAVTALETS NUMMER]\n**Upprättat:** {{today}}\n\nKundens kontakt för {{counterparty.name}}: {{counterparty.email}}.',
  });
  s.check('the appendix template uses only tokens the renderer knows', ((appendixTpl.unrendered_tokens ?? []) as unknown[]).length === 0, JSON.stringify(appendixTpl.unrendered_tokens));
  await s.must('Bilaga 1 is attached from the template', 'manage_contract_appendix', {
    action: 'create', contract_id: probeId, label: 'Bilaga 1', title: 'Kontaktpersoner', template: `Battery bilaga ${s.tag}`,
  });
  const fromTemplate = await s.one<{ body_markdown: string }>(
    `select body_markdown from contract_documents where contract_id = $1 and label = 'Bilaga 1'`, [probeId]);
  s.check('an appendix from a template is rendered with the agreement\'s own facts — no token, and it names its parent',
    !!fromTemplate && !/\{\{/.test(fromTemplate.body_markdown) && fromTemplate.body_markdown.includes(customerName)
      && fromTemplate.body_markdown.includes(probe?.contract_number ?? '#') && !fromTemplate.body_markdown.includes('HUVUDAVTALETS'),
    fromTemplate?.body_markdown.slice(0, 300));
  await s.must('a human decision is still open in the text', 'manage_contract', {
    action: 'update', contract_id: probeId, body_markdown: `${probe?.body_markdown ?? ''}\n\nKapacitet: [ANTAL] anslutningar, villkor version [x.x], löptid [36] månader. Se [villkoren](https://example.test).`,
  });
  await s.mustRefuse('an agreement with an unresolved [BRACKET] is not sent for signature', 'send_contract_for_signature',
    { contract_id: probeId }, /not ready to send[\s\S]*\[ANTAL\]/i);
  // "[x.x]" and "[36]" passed until 2026-12-15: only a bracket that began with a capital stopped the send (optic's order).
  const undecided = await s.one<{ items: string }>(
    `select (public._contract_signing_readiness($1)->'blocking')::text as items`, [probeId]);
  s.check('a value in lower case or a number in brackets is undecided too, a link is not',
    !!undecided && undecided.items.includes('[x.x]') && undecided.items.includes('[36]') && !undecided.items.includes('[villkoren]'), undecided?.items ?? 'no answer');
  s.equal('the refused send leaves it a draft',
    (await s.one<{ status: string }>('select status from contracts where id = $1', [probeId]))?.status, 'draft');

  // ── What the agreement asks for ───────────────────────────────────────────
  // FINDING 2026-12-16 (optic): a draft read "[KUNDENS ORGNR]" and "[KUNDENS ADRESS]", and nothing had asked for
  // either. The seller typed them into the text; the company still had none, so the next agreement asked again.
  const partyName = `Battery Part AB ${s.tag}`;
  const partyId = s.idOf(await s.must('a customer company has neither org number nor address', 'manage_company', { action: 'create', name: partyName }), 'company');
  const placeName = `Battery leveransplats ${s.tag}`;
  await s.must('an appendix prints the customer\'s address', 'manage_contract_template', {
    action: 'create', name: placeName, contract_type: 'other', language: 'sv', body_markdown: '# Leveransplats\n\nTjänsten levereras till {{counterparty.address}}.' });
  const partyTpl = s.idOf(await s.must('an order prints the org number and brings the appendix', 'manage_contract_template', {
    action: 'create', name: `Battery order med part ${s.tag}`, contract_type: 'service', language: 'sv', attached_templates: [placeName],
    body_markdown: '# Order {{contract.number}}\n\nKund: {{counterparty.name}}, org.nr {{counterparty.org_number}}.' }), 'template');
  const asks = async (company: string | null, name: string | null) => (await s.asService<{ a: { asks: string[]; company: { id: string } | null } }>(
    'select public.contract_draft_asks($1, null, $2, $3) as a', [partyTpl, name, company]))[0]?.a;
  const first = await asks(partyId, null);
  s.check('before the draft, the question is both: what the texts print and the company lacks',
    first?.asks.join() === 'org_number,address' && first.company?.id === partyId, JSON.stringify(first));
  const bare = await s.must('drafted without them, the answer says what is left open', 'manage_contract', {
    action: 'create', template_id: partyTpl, counterparty_name: partyName, title: `Order utan part ${s.tag}` });
  s.check('the open values are named in the answer, not first when the send is refused',
    [...((bare.undecided ?? []) as string[])].sort().join() === '[KUNDENS ADRESS],[KUNDENS ORGNR]' && /org_number/.test(String(bare.undecided_hint ?? '')), JSON.stringify({ u: bare.undecided, h: bare.undecided_hint }));
  const asked = s.idOf(await s.must('drafted with what the person said', 'manage_contract', {
    action: 'create', template_id: partyTpl, counterparty_name: partyName, title: `Order med part ${s.tag}`,
    org_number: '556677-8899', counterparty_address: 'Storgatan 1, 111 22 Stockholm' }), 'contract');
  const said = await s.one<{ body: string; appendix: string | null; company_id: string | null }>(
    `select c.body_markdown as body, c.company_id, (select d.body_markdown from contract_documents d where d.contract_id = c.id limit 1) as appendix from contracts c where c.id = $1`, [asked]);
  s.check('the text and its appendix carry them',
    !!said && said.body.includes('org.nr 556677-8899.') && (said.appendix ?? '').includes('Storgatan 1, 111 22 Stockholm') && said.company_id === partyId, JSON.stringify(said).slice(0, 400));
  s.equal('and the company keeps them',
    (await s.one<{ v: string }>(`select org_number || '|' || address as v from companies where id = $1`, [partyId]))?.v, '556677-8899|Storgatan 1, 111 22 Stockholm');
  s.equal('so the next draft asks for nothing', (await asks(partyId, null))?.asks.join(), '');
  await s.must('another figure on a later draft', 'manage_contract', {
    action: 'create', template_id: partyTpl, counterparty_name: partyName, title: `Order igen ${s.tag}`, org_number: '111111-1111', counterparty_address: 'Annan gata 2' });
  s.equal('does not overwrite what the company has',
    (await s.one<{ v: string }>(`select org_number || '|' || address as v from companies where id = $1`, [partyId]))?.v, '556677-8899|Storgatan 1, 111 22 Stockholm');
  const person = await asks(null, `Privatperson ${s.tag}`);
  s.check('a contact without a company is asked too, with no company to keep it on', person?.asks.join() === 'org_number,address' && person.company === null, JSON.stringify(person));

  // ── Documents that always follow ──────────────────────────────────────────
  // Optic's order (2026-12-15) says the general terms are part of it; nothing attached them, and nothing noticed.
  const termsName = `Battery allmänna villkor 2026 ${s.tag}`;
  await s.must('the general terms are a template', 'manage_contract_template', {
    action: 'create', name: termsName, contract_type: 'other', language: 'sv', body_markdown: '# Villkor\n\nGäller order [HUVUDAVTALETS NUMMER] med {{counterparty.name}}.' });
  await s.mustRefuse('a document nobody has cannot be attached', 'manage_contract_template',
    { action: 'update', template: templateId, attached_templates: [`Finns inte ${s.tag}`] }, /no active template/i);
  const orderTpl = await s.must('the order always brings them', 'manage_contract_template', {
    action: 'create', name: `Battery order ${s.tag}`, contract_type: 'service', language: 'sv', attached_templates: [termsName],
    body_markdown: '# Order\n\nOrdernr {{contract.number}} för {{counterparty.name}}. Allmänna villkoren ingår i avtalet.\n\n## Bilaga 1. Anläggningar\n\nEn anläggning, enligt överenskommelse.' });
  const orderId = s.idOf(await s.must('an order is drafted', 'manage_contract', {
    action: 'create', template_id: s.idOf(orderTpl, 'template'), counterparty_name: customerName, counterparty_email: customerEmail, title: `Order ${s.tag}` }), 'contract');
  const brought = await s.sql<{ id: string; label: string; body_markdown: string }>(
    'select id, label, body_markdown from contract_documents where contract_id = $1', [orderId]);
  s.check('it is born with the terms, under their own name and with its own facts',
    brought.length === 1 && brought[0].label === termsName && brought[0].body_markdown.includes(customerName) && !/\{\{|HUVUDAVTALETS/.test(brought[0].body_markdown),
    JSON.stringify(brought).slice(0, 300));
  const spec = await s.must('a product specification is added for this customer', 'manage_contract_appendix',
    { action: 'create', contract_id: orderId, title: 'Produktspecifikation', body_markdown: 'Internet 1 Gbit/s.' });
  s.equal('it takes the next free number: the order has a Bilaga 1 of its own', spec.label, 'Bilaga 2');
  await s.mustRefuse('terms an order brings are not archived', 'manage_contract_template', { action: 'archive', template: termsName }, /attached to every agreement/i);
  await s.must('somebody removes the terms from the order', 'manage_contract_appendix', { action: 'delete', appendix_id: brought[0]?.id });
  await s.mustRefuse('the order is not sent without its terms', 'send_contract_for_signature', { contract_id: orderId }, /not ready to send[\s\S]*Battery allmänna villkor/i);
  await s.must('they are put back', 'manage_contract_appendix', { action: 'create', contract_id: orderId, template: termsName });
  s.equal('and the order is ready',
    (await s.one<{ ready: string }>(`select public._contract_signing_readiness($1)->>'ready' as ready`, [orderId]))?.ready, 'true');

  await s.mustRefuse('an unsigned agreement cannot be invoiced', 'generate_contract_invoice', { contract_id: contractId }, /not active/i);

  // ── Send ──────────────────────────────────────────────────────────────────
  let sent = await s.skill('send_contract_for_signature', { contract_id: contractId });
  if (!sent.ok && /Public Site URL is not configured/i.test(sent.error)) {
    // FINDING 2026-09-19: the skill flips the contract to pending_signature and stores the token FIRST, and only then
    // discovers it cannot build the link — the operator is told it failed, the agreement says it was sent.
    s.equal('a send that fails leaves the agreement a draft',
      (await s.one<{ status: string }>('select status from contracts where id = $1', [contractId]))?.status, 'draft');
    // A fresh install has no site_settings.general row at all; the operator sets the public URL and sends again.
    const general = await s.skill('manage_site_settings', { action: 'get', key: 'general' });
    const current = ((general.data.value ?? (general.data.item as { value?: unknown } | undefined)?.value ?? {}) as Record<string, unknown>);
    await s.must('the operator sets the Public Site URL', 'manage_site_settings', { action: 'update', key: 'general', value: { ...current, siteUrl: 'http://localhost:5173' } });
    sent = await s.skill('send_contract_for_signature', { contract_id: contractId });
  } else {
    s.skip('a send that fails leaves the agreement a draft', 'the Public Site URL is already configured on this stack — the half-done send only reproduces on a virgin install');
  }
  s.check('send_contract_for_signature answers with the signing link', sent.ok && /\/contract\/[0-9a-f]{48}$/.test(String(sent.data.url ?? '')), sent.error || JSON.stringify(sent.data).slice(0, 200));
  const afterSend = await s.one<{ status: string; accept_token: string | null }>('select status, accept_token from contracts where id = $1', [contractId]);
  s.equal('the agreement awaits signature', afterSend?.status, 'pending_signature');
  const token = String(afterSend?.accept_token ?? '');
  // FINDING 2026-11-17: only the admin's button mailed the link. An agent that "sent" the
  // agreement got a URL back and the counterparty got nothing — and this step was skipped as
  // "no e-mail provider locally", though the mail rail logs a simulated send all the same.
  s.check('sending says the counterparty was e-mailed', sent.ok && sent.data.email_sent === true, `email_sent ${String(sent.data.email_sent)} — ${String(sent.data.email_error ?? '')}`);
  const counterparty = (await s.one<{ counterparty_email: string | null }>('select counterparty_email from contracts where id = $1', [contractId]))?.counterparty_email ?? '';
  const signMail = await s.mail(counterparty);
  s.check('the counterparty is e-mailed the agreement', !!signMail, `nothing in outbound_communications for ${counterparty}`);
  s.check('…and the mail carries the signing link that was issued', !!signMail?.links.some((l) => l.endsWith(`/contract/${token}`)), `links in the mail: ${JSON.stringify(signMail?.links ?? [])}`);

  // ── Sign ──────────────────────────────────────────────────────────────────
  const wrong = await sign({ accept_token: `${'0'.repeat(47)}1`, action: 'accept', signer_name: 'Nobody', signer_email: customerEmail });
  s.equal('an unknown token signs nothing', wrong.status, 404);
  const expectedHash = await contentHash(s, contractId);
  const signed = await sign({ accept_token: token, action: 'accept', signer_name: 'Frida Fiber', signer_email: customerEmail });
  s.check('the customer signs on the public token endpoint', signed.status === 200, JSON.stringify(signed));
  const twice = await sign({ accept_token: token, action: 'accept', signer_name: 'Frida Fiber', signer_email: customerEmail });
  s.equal('a second signature on the same agreement is refused', twice.status, 409);

  const active = await s.one<{ status: string; signed_at: string | null; signer_email: string }>('select status, signed_at::text, signer_email from contracts where id = $1', [contractId]);
  s.check('the agreement is active, signed by the customer', active?.status === 'active' && active.signed_at != null && active.signer_email === customerEmail, JSON.stringify(active));
  // FINDING 2026-12-16: the customer signed and the deal stayed in Negotiation until somebody dragged it.
  const wonDeal = await s.one<{ stage: string; value_source: string; value_quote_id: string | null; closed: boolean; n: number; reason: string | null; contact: string }>(
    `select d.stage::text as stage, d.value_source, d.value_quote_id, d.closed_at is not null as closed, jsonb_array_length(d.line_items) as n,
            (select h.reason from deal_history h where h.deal_id = d.id and h.field = 'stage' order by h.changed_at desc limit 1) as reason,
            (select l.status::text from leads l where l.id = d.lead_id) as contact
       from deals d where d.id = $1`, [dealId]);
  s.equal('the signature won the deal: Won, closed, its figures the signed quote\'s line', `${wonDeal?.stage}|${wonDeal?.value_source}|${wonDeal?.value_quote_id}|${wonDeal?.closed}|${wonDeal?.n}`, `closed_won|signed|${quoteId}|true|1`);
  s.check('the history says which agreement', /^Agreement .+ was signed\.$/.test(wonDeal?.reason ?? ''), String(wonDeal?.reason));
  s.equal('and the contact is a customer', wonDeal?.contact, 'customer');
  // FINDING 2026-12-17: the deal listed its quotes and nothing after them; the agreement, the service and what was next were on three other pages.
  const hub = await s.must('the deal is read', 'manage_deal', { action: 'get', deal_id: dealId });
  const hubNext = (hub.next_step ?? {}) as { step?: string; contract_id?: string; waiting?: number };
  s.check('the deal says what is next after the signature, from the same facts',
    hubNext.contract_id === contractId && (hubNext.step === 'deliver' ? Number(hubNext.waiting) >= 1 : hubNext.step === 'invoicing' || hubNext.step === 'none'), JSON.stringify(hubNext));
  s.equal('and lists its quote and its agreement',
    `${((hub.quotes ?? []) as Array<{ id: string }>).some((q) => q.id === quoteId)}|${((hub.agreements ?? []) as Array<{ id: string; status: string }>).find((c) => c.id === contractId)?.status}`, 'true|active');
  const sig = await s.sql<{ action: string; content_hash: string }>('select action, content_hash from contract_signatures where contract_id = $1', [contractId]);
  s.equal('one signature is on record', sig.map((r) => r.action).join(), 'accept');
  s.equal('its content hash covers title, body, value, version AND the appendix', sig[0]?.content_hash, expectedHash);
  const frozen = await s.one<{ n: string }>(
    `select jsonb_array_length(snapshot->'appendices') as n from contract_versions where contract_id = $1 and reason = 'signed_by_counterparty'`, [contractId]);
  s.equal('the frozen version carries the appendix', frozen?.n, 1);

  // ── Service is born ───────────────────────────────────────────────────────
  const service = await s.sql<Record<string, string>>(
    `select id, provider, status::text, unit_amount_cents, billing_interval, commitment_months, commitment_start::text, commitment_end::date::text as commitment_end, customer_email
       from subscriptions where contract_id = $1`, [contractId]);
  // FINDING 2026-09-19: no service is born. subscriptions_provider_needs_reference (migration 20260901210000) rejects every
  // provider <> 'manual' without a provider_subscription_id — which is exactly what create_subscription_from_contract
  // inserts (provider = 'contract'). contract-sign logs the error and answers 200, so the customer signs and gets nothing.
  s.equal('exactly one service is born from the signature', service.length, 1);
  const svc = service[0] ?? {};
  if (svc.id) {
    s.equal('it is the contract\'s to bill: 10 000 kr a month, 24 months from 2026-10-01',
      `${svc.provider}/${svc.unit_amount_cents}/${svc.billing_interval}/${svc.commitment_months}/${svc.commitment_start}/${svc.commitment_end}`,
      'contract/1000000/month/24/2026-10-01/2028-10-01');
    s.equal('the service belongs to the customer who signed', svc.customer_email, customerEmail);
    const refire = await s.asService<{ id: string }>('select public.create_subscription_from_contract($1) as id', [contractId]);
    s.check('a double fire returns the same service', refire[0]?.id === svc.id
      && (await s.one<{ n: string }>('select count(*) as n from subscriptions where contract_id = $1', [contractId]))?.n === '1', JSON.stringify(refire));
  } else {
    for (const name of ['the service carries the contract\'s fee and term (10 000 kr/month, 24 months)', 'a double fire returns the same service',
      'a ticket is raised on the service (ticket → service → agreement)', 'the subscription biller refuses a contract-born service']) {
      s.skip(name, 'no service was born — see the failed check above');
    }
  }
  // The repair door (create_service_from_contract, 2026-09-19): idempotent on a contract that has
  // its service, and closed to a contract nobody signed.
  const repair = await s.must('the repair door finds the service already there', 'create_service_from_contract', { p_contract_id: contractId });
  s.equal('…and mints no second one', `${repair.already_existed}/${(await s.one<{ n: string }>('select count(*) as n from subscriptions where contract_id = $1', [contractId]))?.n}`, 'true/1');

  const portal = await s.one<{ users: string; roles: string }>(
    `select (select count(*) from auth.users where email = $1) as users,
            (select count(*) from user_roles r join auth.users u on u.id = r.user_id where u.email = $1 and r.role::text = 'customer') as roles`, [customerEmail]);
  s.equal('a portal account exists for the customer, with the customer role', `${portal?.users}/${portal?.roles}`, '1/1');
  s.skip('the portal invite mail is delivered', 'no e-mail provider locally');

  // ── Support on the service ────────────────────────────────────────────────
  if (svc.id) {
    const ticket = await s.must('a ticket is raised on the service', 'manage_ticket', {
      action: 'create', subject: `Fiber nere ${s.tag}`, contact_email: customerEmail, priority: 'high', subscription_id: svc.id,
    });
    const chain = await s.one<{ contract_id: string }>(
      'select sub.contract_id from tickets t join subscriptions sub on sub.id = t.subscription_id where t.id = $1', [s.idOf(ticket, 'ticket')]);
    s.equal('support sees ticket → service → agreement', chain?.contract_id, contractId);
  }

  // ── Billed by the contract, and only by the contract ──────────────────────
  // FINDING 2026-12-15: an agreement with billing on invoiced a service the customer had not got yet.
  await s.mustRefuse('a service that is not delivered is not invoiced', 'generate_contract_invoice', { contract_id: contractId }, /no delivered service/i);
  const firstDelivery = await s.must('the service is delivered', 'mark_service_delivered', { p_subscription_id: svc.id, p_delivered_on: period.first });
  s.equal('and the agreement is invoiced from that day', `${firstDelivery.billing}/${firstDelivery.next_invoice_date}`, `started/${period.first}`);
  const invoice = await s.must('the contract bills the first period', 'generate_contract_invoice', { contract_id: contractId });
  const inv = await s.one<Record<string, string>>(
    'select invoice_number, subtotal_cents, tax_cents, total_cents, contract_id, customer_email, status from invoices where id = $1', [String(invoice.invoice_id)]);
  s.equal('10 000 kr + 25 % VAT = 12 500 kr, on the CTR series, to the customer',
    `${inv?.subtotal_cents}/${inv?.tax_cents}/${inv?.total_cents}/${inv?.contract_id === contractId}/${inv?.customer_email}/${/^CTR-\d{4}-\d{5}$/.test(inv?.invoice_number ?? '')}`,
    `1000000/250000/1250000/true/${customerEmail}/true`);
  // FINDING 2026-11-19: the customer's invoice page read "Notes — Generated from contract <uuid>".
  const told = await s.one<{ notes: string | null; origin_note: string | null }>('select notes, origin_note from invoices where id = $1', [String(invoice.invoice_id)]);
  s.check('where the invoice came from is the business\'s note, not the customer\'s',
    !/generated/i.test(told?.notes ?? '') && /contract/i.test(told?.origin_note ?? ''), JSON.stringify(told ?? null));
  s.equal('the next period starts a month later',
    (await s.one<{ d: string }>('select billing_next_date::text as d from contracts where id = $1', [contractId]))?.d, period.next);
  await s.mustRefuse('the same period is not billed twice', 'generate_contract_invoice', { contract_id: contractId }, /not due until/i);
  if (svc.id) await s.mustRefuse('the subscription biller refuses a contract-born service', 'generate_subscription_invoice', { subscription_id: svc.id }, /only applies to manual/i);
  s.equal('one invoice exists for the agreement', (await s.one<{ n: string }>('select count(*) as n from invoices where contract_id = $1', [contractId]))?.n, 1);

  // ── A signed agreement cannot be changed ──────────────────────────────────
  // FINDING 2026-09-19: nothing guards a signed agreement — manage_contract update rewrites body/value on an active,
  // signed contract, manage_contract_appendix rewrites or deletes what the signature covers (the skill's own
  // instructions say "do not": that is advice to the caller, not a refusal), and the certificate's hash no longer matches.
  await s.mustRefuse('the body of a signed agreement cannot be rewritten', 'manage_contract',
    { action: 'update', contract_id: contractId, body_markdown: `${draft?.body_markdown ?? ''}\n\n## §7 Tillägg\n\nKunden betalar dubbelt.`, value_cents: 48_000_000 }, /signed|active|locked|immutable/i);
  await s.mustRefuse('an appendix of a signed agreement cannot be rewritten', 'manage_contract_appendix',
    { action: 'update', appendix_id: appendixId, body_markdown: 'Tillgänglighet 90 %.' }, /signed|active|locked|immutable/i);
  s.equal('the signed content still hashes to what the customer signed', await contentHash(s, contractId), expectedHash);
  // FINDING 2026-09-19: send_contract_for_signature has no status guard — an ACTIVE, signed agreement goes back to
  // pending_signature and can be signed a second time.
  await s.mustRefuse('a signed agreement cannot be sent for signature again', 'send_contract_for_signature', { contract_id: contractId }, /signed|active|already/i);
  const reopened = (await s.one<{ status: string }>('select status from contracts where id = $1', [contractId]))?.status;
  if (reopened !== 'active') await s.skill('manage_contract', { action: 'update', contract_id: contractId, status: 'active' }); // put it back so the rest reads a signed agreement
  await s.must('an amendment is a NEW appendix', 'manage_contract_appendix', {
    action: 'create', contract_id: contractId, label: 'Bilaga 2', title: 'Tillägg', body_markdown: 'Tillägg: en extra anslutning från 2027-01-01.',
  });

  // ── The customer who says no ──────────────────────────────────────────────
  const noEmail = `nej-${s.tag}@example.test`;
  // Drafted from its OWN quote: without one, {{quote.lines}} renders "[PRISER ENLIGT ACCEPTERAD OFFERT]",
  // and since 2026-10-23 an agreement with an unresolved bracket is not sent (contract_sent_only_when_ready).
  // The night of 2026-10-24 caught exactly that here — the send was refused, silently, because it was not a
  // `must`, and the decline then failed on a missing token. Sending is a step that has to succeed.
  const noQuote = s.idOf(await s.must('the second customer has a quote of its own', 'manage_quote', {
    action: 'create', customer_name: `Battery Nej AB ${s.tag}`, customer_email: noEmail, title: `Fiber nej ${s.tag}`,
    items: [{ description: `Fiber 100/100 ${s.tag}`, quantity: 1, unit_price_cents: 500_000, tax_rate_pct: 25 }],
  }), 'quote');
  const second = s.idOf(await s.must('a second agreement is drafted', 'manage_contract', {
    action: 'create', template_id: templateId, quote_id: noQuote, counterparty_name: `Battery Nej AB ${s.tag}`, counterparty_email: noEmail, start_date: '2026-10-01', end_date: '2027-10-01', value_cents: 12_000_000,
  }), 'contract');
  await s.mustRefuse('an unsigned agreement gets no service through the repair door', 'create_service_from_contract', { p_contract_id: second }, /SIGNED, active contract only/i);
  await s.must('the second agreement is sent for signature', 'send_contract_for_signature', { contract_id: second });
  const secondToken = (await s.one<{ t: string }>('select accept_token as t from contracts where id = $1', [second]))?.t ?? '';
  // FINDING 2026-12-15 (optic): the page around an English order had Swedish buttons — it only knew the site's language.
  await s.must('the English order is sent for signature', 'send_contract_for_signature', { contract_id: enOrder });
  const enMail = await s.mail(contactEmail, 'ready to sign');
  s.check('the mail with the link is in the order\'s language', !!enMail, `no "ready to sign" mail for ${contactEmail}: ${(await s.mail(contactEmail))?.subject ?? 'nothing'}`);
  const toldLanguage = async (id: string) => (await s.one<{ l: string }>(
    'select p.language as l from contracts c, public.get_public_contract(c.accept_token) p where c.id = $1', [id]))?.l;
  s.equal('each signing page is told its agreement\'s language', `${await toldLanguage(enOrder)}/${await toldLanguage(second)}`, 'en/sv');
  const enToken = (await s.one<{ t: string }>('select accept_token as t from contracts where id = $1', [enOrder]))?.t ?? '';
  const enSigned = await sign({ accept_token: enToken, action: 'accept', signer_name: 'Kim Kontakt', signer_email: contactEmail, signature_data: 'Kim Kontakt' });
  s.check('the English order is signed', enSigned.status === 200, JSON.stringify(enSigned));
  const born = await s.one<{ a: string; i: string }>('select unit_amount_cents as a, billing_interval as i from subscriptions where contract_id = $1', [enOrder]);
  s.equal('the service it gives birth to costs what the customer signed', `${born?.a}/${born?.i}`, '270000/month');

  // ── An order with several services ────────────────────────────────────────
  // FINDING 2026-12-15 (optic): an order gave ONE service with the order's title, one lump sum and no product. A customer
  // with internet and colocation could not say which one the case was about, and neither could be delivered alone.
  const net = s.idOf(await s.must('a service comes in variants', 'manage_product', { action: 'create', name: `Battery Access ${s.tag}`, price_cents: 200_000, type: 'recurring' }), 'product');
  await s.must('two of them', 'manage_variant', { p_action: 'generate', p_product_id: net, p_attributes: [{ name: `Typ ${s.tag}`, values: ['Open', 'Dedicated'] }] });
  const variants = await s.sql<{ id: string; v: string }>(
    `select pv.id, av.value as v from product_variants pv join product_variant_values x on x.variant_id = pv.id join product_attribute_values av on av.id = x.attribute_value_id where pv.product_id = $1`, [net]);
  const dedicated = variants.find((v) => v.v === 'Dedicated')?.id ?? '';
  await s.must('one costs more', 'manage_variant', { p_action: 'update', p_variant_id: dedicated, p_price_delta_cents: 50_000 });
  await s.mustRefuse('another product\'s variant is refused', 'manage_quote', {
    action: 'create', customer_name: customerName, customer_email: contactEmail, items: [{ product_id: monthly, variant_id: dedicated, quantity: 1 }] }, /not a variant of/i);
  const twoQuote = s.idOf(await s.must('a quote sells a variant and another service', 'manage_quote', {
    action: 'create', customer_name: customerName, customer_email: contactEmail, title: `Två tjänster ${s.tag}`,
    items: [{ description: 'Installation', quantity: 1, unit_price_cents: 500_000, tax_rate_pct: 25 }, { variant_id: dedicated, quantity: 1 }, { product_id: monthly, quantity: 2 }],
  }), 'quote');
  const sold = await s.one<{ d: string; p: string }>('select description as d, unit_price_cents as p from quote_items where quote_id = $1 and variant_id is not null', [twoQuote]);
  s.equal('the variant is on the line: its name and its price', `${sold?.d}/${sold?.p}`, `Battery Access ${s.tag} – Dedicated/250000`);
  const twoOrder = s.idOf(await s.must('the order is drafted from it', 'manage_contract', {
    action: 'create', template_id: s.idOf(enTpl, 'template'), quote_id: twoQuote, counterparty_name: customerName, counterparty_email: contactEmail, title: `Order två ${s.tag}` }), 'contract');
  await s.must('it is sent', 'send_contract_for_signature', { contract_id: twoOrder });
  const twoToken = (await s.one<{ t: string }>('select accept_token as t from contracts where id = $1', [twoOrder]))?.t ?? '';
  const twoSigned = await sign({ accept_token: twoToken, action: 'accept', signer_name: 'Kim Kontakt', signer_email: contactEmail, signature_data: 'Kim Kontakt' });
  s.check('and signed', twoSigned.status === 200, JSON.stringify(twoSigned));
  const services = await s.sql<{ id: string; n: string; a: string; st: string; p: string; v: string | null }>(
    'select id, product_name as n, unit_amount_cents as a, status::text as st, product_id as p, variant_id as v from subscriptions where contract_id = $1 order by contract_line', [twoOrder]);
  s.equal('one service per monthly line, with its product and variant', services.map((x) => `${x.n}/${x.a}/${x.st}/${x.p === net ? 'net' : x.p === monthly ? 'monthly' : '-'}/${x.v === dedicated}`).join('; '),
    `Battery Access ${s.tag} – Dedicated/250000/provisioning/net/true; Battery Internet ${s.tag} × 2/600000/provisioning/monthly/false`);
  s.equal('together they cost what the order bills', await bills(twoOrder), `${services.reduce((sum, x) => sum + Number(x.a), 0)}/month/false`);
  const again = await s.must('the repair door names them and makes no more', 'create_service_from_contract', { p_contract_id: twoOrder });
  s.equal('…two', `${again.already_existed}/${(again.services as unknown[] | undefined)?.length}/${(await s.one<{ n: string }>('select count(*) as n from subscriptions where contract_id = $1', [twoOrder]))?.n}`, 'true/2/2');
  // FINDING 2026-12-15: delivery started nothing. Somebody had to switch billing on and type a date on the agreement; the
  // invoice was one line, carried no company, left out the installation and was marked sent without being mailed.
  const started = await s.must('the first is delivered', 'mark_service_delivered', { p_subscription_id: services[0]?.id });
  const today = (await s.one<{ d: string }>('select public.platform_today()::text as d'))?.d ?? '';
  s.equal('and the agreement is invoiced from today', `${started.billing}/${started.next_invoice_date}`, `started/${today}`);
  s.equal('one is delivered, the other is still on its way', (await s.sql<{ st: string }>('select status::text as st from subscriptions where contract_id = $1 order by contract_line', [twoOrder])).map((x) => x.st).join('/'), 'active/provisioning');
  // FINDING 2026-12-17: the customer's first word about a delivery was the invoice.
  await s.pulse('event-dispatcher', async () => !!(await s.mail(contactEmail, 'Delivered:')));
  const delivery = await s.mail(contactEmail, 'Delivered:');
  s.check('the customer is told that the service is delivered, in the order\'s language',
    delivery?.count === 1 && delivery.subject === `Delivered: Battery Access ${s.tag} – Dedicated` && /is delivered as of/.test(delivery.html) && /invoiced from that day/.test(delivery.html),
    delivery ? `${delivery.count} mails, last "${delivery.subject}"` : `no delivery notice to ${contactEmail}`);
  const toldTwice = await s.must('telling them again', 'send_service_delivered', { subscription_id: services[0]?.id });
  s.equal('sends nothing', `${toldTwice.skipped}/${(await s.mail(contactEmail, 'Delivered:'))?.count}`, 'already_told/1');
  await s.sql('update subscriptions set delivery_notice_sent_at = null, delivered_on = public.platform_today() - 10 where id = $1', [services[0]?.id]);
  const hindsight = await s.must('a delivery day entered ten days back', 'send_service_delivered', { subscription_id: services[0]?.id });
  s.equal('is not news to the customer', `${hindsight.skipped}/${(await s.mail(contactEmail, 'Delivered:'))?.count}`, 'delivered_long_ago/1');
  await s.sql('update subscriptions set delivery_notice_sent_at = now(), delivered_on = public.platform_today() where id = $1', [services[0]?.id]);
  const waits = await s.must('a service that is not delivered', 'send_service_delivered', { subscription_id: services[1]?.id });
  s.equal('is not announced', waits.skipped, 'not_delivered');
  await s.sql('update contracts set company_id = $2 where id = $1', [twoOrder, s.idOf(await s.must('the customer is a company', 'manage_company', {
    action: 'create', name: `Battery Två AB ${s.tag}`, org_number: '556677-8899' }), 'company')]);
  type Line = { description: string; total_cents: number };
  const linesOf = async (id: unknown) => ((await s.one<{ l: Line[] }>('select line_items as l from invoices where id = $1', [String(id)]))?.l ?? [])
    .map((l) => `${l.description.replace(/ \(\d.*$/, '')}=${l.total_cents}`).join('; ');
  const queued = await s.asService<{ r: { enqueued: number } }>('select public.enqueue_contract_billing_tasks() as r');
  s.check('the morning billing picks it up', (queued[0]?.r?.enqueued ?? 0) >= 1 && !!(await s.one<{ id: string }>(
    `select id from agent_tasks where skill_name = 'generate_contract_invoice' and subject_id = $1`, [twoOrder])), JSON.stringify(queued));
  await s.sql(`delete from agent_tasks where subject_id = $1`, [twoOrder]); // made by hand below
  const firstInvoice = await s.must('the first invoice is made', 'generate_contract_invoice', { contract_id: twoOrder });
  s.equal('it has the delivered service and the installation, not the service on its way', await linesOf(firstInvoice.invoice_id), `Battery Access ${s.tag} – Dedicated=250000; Installation=500000`);
  const basis = await s.must('the invoice basis lists it', 'list_invoice_basis', { p_from: today, p_to: today, p_limit: 2000 });
  const mine = ((basis.invoices ?? []) as Array<{ invoice_id: string; org_number: string | null }>).find((x) => x.invoice_id === firstInvoice.invoice_id);
  s.equal('with the customer\'s organisation number', mine?.org_number, '556677-8899');
  const number = String(firstInvoice.invoice_number);
  await s.pulse('event-dispatcher', async () => !!(await s.mail(contactEmail, number)));
  const invoiceMail = await s.mail(contactEmail, number);
  s.check('the customer is e-mailed the invoice, with a link to it', !!invoiceMail?.links.some((l) => /\/invoice\/[A-Za-z0-9]+/.test(l)), JSON.stringify(invoiceMail?.links ?? 'no mail'));
  const askedAgain = await s.must('asking for the mail again', 'send_contract_invoice', { invoice_id: firstInvoice.invoice_id });
  s.equal('sends nothing', `${askedAgain.skipped}/${(await s.mail(contactEmail, number))?.count}`, 'already_mailed/1');

  // FINDING 2026-12-17: the agreement's switch "Send payment reminders" was read by a loop no schedule called. Nobody was ever reminded.
  type Due = { invoice_number: string; offset_days: number; days_from_due: number; recipient: string };
  type Sent = { invoice_number: string; sent: boolean; error?: string };
  const invoiceId = String(firstInvoice.invoice_id);
  const dueNow = async () => (((await s.must('which reminders are due', 'send_contract_invoice_reminders', { dry_run: true })).due ?? []) as Due[]).find((d) => d.invoice_number === number);
  s.equal('a new agreement reminds 7 and 14 days after the due date',
    (await s.one<{ plan: string }>(`select array_to_string(billing_reminder_offsets, ',') as plan from contracts where id = $1`, [twoOrder]))?.plan, '7,14');
  s.check('an invoice that is not due is not reminded', !(await dueNow()), JSON.stringify(await dueNow()));
  await s.sql('update invoices set due_date = public.platform_today() - 7 where id = $1', [invoiceId]);
  const due7 = await dueNow();
  s.equal('seven days after the due date it is due for its first reminder', `${due7?.offset_days}/${due7?.days_from_due}/${due7?.recipient}`, `7/7/${contactEmail}`);
  const run = await s.must('the morning run sends the reminders', 'send_contract_invoice_reminders', {});
  const reminded = ((run.results ?? []) as Sent[]).find((x) => x.invoice_number === number);
  s.check('the customer is reminded', reminded?.sent === true, JSON.stringify(reminded ?? run));
  const reminder = await s.mail(contactEmail, number);
  s.check('with the reminder mail and the link to the invoice', reminder?.count === 2 && /^(Reminder|Påminnelse)/.test(reminder.subject) && reminder.links.some((l) => /\/invoice\/[A-Za-z0-9]+/.test(l)),
    `${reminder?.count} mails, last "${reminder?.subject}"`);
  s.equal('the ledger says it went', (await s.one<{ st: string }>('select string_agg(offset_days || \':\' || status, \',\') as st from contract_invoice_reminders where invoice_id = $1', [invoiceId]))?.st, '7:sent');
  const rerun = await s.must('a second run the same morning', 'send_contract_invoice_reminders', {});
  s.check('reminds nobody twice', !((rerun.results ?? []) as Sent[]).some((x) => x.invoice_number === number) && (await s.mail(contactEmail, number))?.count === 2, JSON.stringify(rerun.results));
  await s.sql('update invoices set due_date = public.platform_today() - 14 where id = $1', [invoiceId]);
  s.check('the next day of the plan waits: nobody is reminded twice within two days', !(await dueNow()), JSON.stringify(await dueNow()));
  await s.sql(`update audit_logs set created_at = now() - interval '3 days' where entity_type = 'invoice' and entity_id::text = $1 and action = 'invoice.reminder_sent'`, [invoiceId]);
  s.equal('then the second reminder is due', (await dueNow())?.offset_days, 14);
  await s.must('the agreement\'s reminders are switched off', 'manage_contract', { action: 'update', contract_id: twoOrder, billing_reminders_enabled: false });
  s.check('and its invoice is not reminded', !(await dueNow()), JSON.stringify(await dueNow()));
  await s.must('…and on again, with a plan of its own', 'manage_contract', { action: 'update', contract_id: twoOrder, billing_reminders_enabled: true, billing_reminder_offsets: [12, 20] });
  // The invoice is 14 days late: day 12 of this plan came two days ago, inside the three days a missed morning is made up for.
  s.equal('the plan is the agreement\'s: twelve days after', (await dueNow())?.offset_days, 12);
  await s.sql('update invoices set due_date = public.platform_today() - 60 where id = $1', [invoiceId]);
  s.check('a day that passed long ago is never reminded in hindsight', !(await dueNow()), JSON.stringify(await dueNow()));
  await s.sql(`update invoices set due_date = public.platform_today() + 30 where id = $1`, [invoiceId]);
  await s.sql(`update contracts set billing_reminder_offsets = '{7,14}' where id = $1`, [twoOrder]);
  const joined = await s.must('the second is delivered', 'mark_service_delivered', { p_subscription_id: services[1]?.id });
  s.equal('it joins the next invoice', `${joined.billing}/${joined.next_invoice_date}`, `joins/${firstInvoice.next_invoice_date}`);
  // The next period, a month early: the two services, the second also for the days it had already.
  await s.sql('update contracts set billing_next_date = public.platform_today() where id = $1', [twoOrder]);
  const second2 = await s.must('the next invoice is made', 'generate_contract_invoice', { contract_id: twoOrder });
  s.equal('one line per service, and the installation is not charged again', await linesOf(second2.invoice_id), `Battery Access ${s.tag} – Dedicated=250000; Battery Internet ${s.tag} × 2=600000`);

  // ── An agreement straight from the deal ───────────────────────────────────
  // FINDING 2026-12-17: prices, the recurring fee, the services and the one-off fees reached an agreement only through a
  // quote. A business whose customer signs an order had to quote first, and the customer answered twice.
  const kimId = (await s.one<{ id: string }>('select id from leads where email = $1', [contactEmail]))?.id ?? '';
  const bareDeal = s.idOf(await s.must('a deal with nothing priced', 'manage_deal', { action: 'create', lead_id: kimId, stage: 'qualified', notes: `battery bare deal ${s.tag}` }), 'deal');
  await s.mustRefuse('a deal that does not say what is sold gives no agreement', 'manage_contract', {
    action: 'create', template_id: s.idOf(enTpl, 'template'), deal_id: bareDeal, counterparty_name: customerName, counterparty_email: contactEmail }, /no lines/i);
  const directLines = [
    { description: 'Installation', qty: 1, unit_price_cents: 500_000, recurrence: 'one_time' },
    { description: `Battery Internet ${s.tag}`, qty: 2, unit_price_cents: 300_000, recurrence: 'month', product_id: monthly },
    { description: 'Colocation 2U', qty: 1, unit_price_cents: 100_000, discount_pct: 10, recurrence: 'month' },
  ];
  const directDeal = s.idOf(await s.must('a deal says what is sold', 'manage_deal', {
    action: 'create', lead_id: kimId, stage: 'qualified', term_months: 24, notes: `battery direct deal ${s.tag}`, line_items: directLines }), 'deal');
  type DirectNext = { step?: string; has_lines?: boolean; because?: string; waiting?: number };
  const directNext = async () => ((await s.must('the deal is read', 'manage_deal', { action: 'get', deal_id: directDeal })).next_step ?? {}) as DirectNext;
  const before = await directNext();
  s.equal('it says a quote is next, and that an agreement can be drafted from its lines', `${before.step}/${before.has_lines}`, 'create_quote/true');
  const directOrder = s.idOf(await s.must('the agreement is drafted straight from the deal', 'manage_contract', {
    action: 'create', template_id: s.idOf(enTpl, 'template'), deal_id: directDeal, counterparty_name: customerName, counterparty_email: contactEmail, title: `Order direkt ${s.tag}` }), 'contract');
  const directRow = async () => await s.one<{ own: boolean; quote: string | null; n: number; b: string; months: string; v: string }>(
    `select deal_id = $2 as own, quote_id as quote, jsonb_array_length(line_items) as n, body_markdown as b, value_cents::text as v,
            (end_date = (start_date + interval '24 months')::date)::text as months from contracts where id = $1`, [directOrder, directDeal]);
  const drafted = await directRow();
  s.equal('it knows its deal, has no quote and carries the three lines', `${drafted?.own}/${drafted?.quote}/${drafted?.n}`, 'true/null/3');
  // 5 000 once + (2 × 3 000 + 1 000 − 10 %) × 24 months.
  s.equal('it runs the deal\'s term and is worth the deal', `${drafted?.months}/${drafted?.v}`, `true/${500_000 + 690_000 * 24}`);
  const directText = drafted?.b ?? '';
  s.check('its text prices the deal\'s lines, with the discount on the line',
    /\| Item \| Quantity \| Unit price \| Amount excl\. VAT \|/.test(directText) && directText.includes(`| Battery Internet ${s.tag} | 2 | `)
      && /1.000.00 per month, 10% discount \| 900.00 per month/.test(directText), directText.slice(0, 700));
  s.check('one-off and monthly sums, and no quote is named', /One-off fees excl\. VAT:\*\* 5.000.00/.test(directText) && /Per month excl\. VAT:\*\* 6.900.00/.test(directText)
    && !/quote|VAT is added/i.test(directText), directText.slice(-400));
  s.equal('it bills what recurs, and not until somebody starts it', await bills(directOrder), '690000/month/false');

  await s.must('the deal is changed afterwards', 'manage_deal', { action: 'update', deal_id: directDeal,
    line_items: [{ description: 'Something else', qty: 1, unit_price_cents: 100, recurrence: 'month' }] });
  s.equal('the agreement keeps what it was drafted with', `${(await directRow())?.n}/${await bills(directOrder)}`, '3/690000/month/false');
  const stageOf = async () => (await s.one<{ st: string; src: string; n: number; q: string | null }>(
    'select stage::text as st, value_source as src, jsonb_array_length(line_items) as n, value_quote_id as q from deals where id = $1', [directDeal]));
  // FINDING 2026-12-17: the deal still read "Estimate" with an agreement out for signature, and nothing told what
  // customers had been offered from what sellers hoped for.
  type Side = { count?: number; total_cents?: number };
  const openBySource = async () => ((await s.must('the pipeline is reviewed', 'lead_pipeline_review', { status_filter: 'all', limit: 1 })).forecast as
    { open_pipeline_cents?: number; open_by_source?: { quoted?: Side; estimate?: Side } } | undefined);
  const forecastBefore = await openBySource();
  const draftStand = await stageOf();
  s.equal('a draft is nothing the customer has: the deal is still an estimate', `${draftStand?.src}/${draftStand?.n}`, 'estimate/1');
  await s.must('it is sent for signature', 'send_contract_for_signature', { contract_id: directOrder });
  const sentStand = await stageOf();
  s.equal('sent for signature moves the deal to negotiation', sentStand?.st, 'negotiation');
  s.equal('and its figures are what the customer was sent: the agreement\'s three lines, with no quote', `${sentStand?.src}/${sentStand?.n}/${sentStand?.q}`, 'quoted/3/null');
  await s.mustRefuse('what the customer is reading is not edited on the deal', 'manage_deal', { action: 'update', deal_id: directDeal, term_months: 12 }, /sent to sign/i);
  const forecastAfter = await openBySource();
  s.check('the forecast counts it among what customers have in hand, and the two sides add up to the open pipeline',
    Number(forecastAfter?.open_by_source?.quoted?.count ?? 0) === Number(forecastBefore?.open_by_source?.quoted?.count ?? 0) + 1
      && Number(forecastAfter?.open_by_source?.quoted?.total_cents ?? 0) + Number(forecastAfter?.open_by_source?.estimate?.total_cents ?? 0) === Number(forecastAfter?.open_pipeline_cents ?? -1),
    JSON.stringify({ before: forecastBefore?.open_by_source, after: forecastAfter?.open_by_source, open: forecastAfter?.open_pipeline_cents }));
  await s.sql("update contracts set status = 'draft' where id = $1", [directOrder]);
  s.equal('withdrawn, the deal is an estimate again', (await stageOf())?.src, 'estimate');
  await s.sql("update contracts set status = 'pending_signature' where id = $1", [directOrder]);
  s.equal('…and sent again, quoted again', (await stageOf())?.src, 'quoted');
  const directToken = (await s.one<{ t: string }>('select accept_token as t from contracts where id = $1', [directOrder]))?.t ?? '';
  const directSigned = await sign({ accept_token: directToken, action: 'accept', signer_name: 'Kim Kontakt', signer_email: contactEmail, signature_data: 'Kim Kontakt' });
  s.check('the customer signs, once', directSigned.status === 200, JSON.stringify(directSigned));
  const won = await stageOf();
  s.equal('the signature wins the deal, and the deal\'s lines are what was signed', `${won?.st}/${won?.src}/${won?.n}/${won?.q}`, 'closed_won/signed/3/null');
  await s.mustRefuse('what was signed is not edited on the deal', 'manage_deal', { action: 'update', deal_id: directDeal, term_months: 12 }, /what the customer signed/i);
  const directServices = await s.sql<{ id: string; n: string; a: string; st: string; p: string | null }>(
    'select id, product_name as n, unit_amount_cents as a, status::text as st, product_id as p from subscriptions where contract_id = $1 order by contract_line', [directOrder]);
  s.equal('one service per recurring line of the deal, with its product', directServices.map((x) => `${x.n}/${x.a}/${x.st}/${x.p === monthly ? 'monthly' : '-'}`).join('; '),
    `Battery Internet ${s.tag} × 2/600000/provisioning/monthly; Colocation 2U/90000/provisioning/-`);
  const after = await directNext();
  s.equal('the deal says deliver, two services waiting', `${after.step}/${after.waiting}`, 'deliver/2');
  await s.must('the first is delivered', 'mark_service_delivered', { p_subscription_id: directServices[0]?.id });
  const directInvoice = await s.must('the first invoice is made', 'generate_contract_invoice', { contract_id: directOrder });
  s.equal('it has the delivered service and the deal\'s one-off fee, not the service on its way', await linesOf(directInvoice.invoice_id),
    `Battery Internet ${s.tag} × 2=600000; Installation=500000`);

  const declined = await sign({ accept_token: secondToken, action: 'reject', signer_name: 'Nils Nej', signer_email: noEmail, comment: 'too expensive' });
  s.check('the customer declines', declined.status === 200, JSON.stringify(declined));
  const no = await s.one<{ status: string; services: string; sigs: string }>(
    `select status, (select count(*) from subscriptions where contract_id = $1) as services,
            (select string_agg(action, ',') from contract_signatures where contract_id = $1) as sigs from contracts where id = $1`, [second]);
  s.equal('a declined agreement is terminated, the refusal is on record, no service is born', `${no?.status}/${no?.sigs}/${no?.services}`, 'terminated/reject/0');
  await s.mustRefuse('a declined agreement cannot be invoiced', 'generate_contract_invoice', { contract_id: second }, /billing enabled|not active/i);
}

/** The customer on the public signing page: contract-sign is a public endpoint (verify_jwt = false), no key involved. */
async function sign(body: Record<string, unknown>): Promise<{ status: number; body: unknown }> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${FN_URL}/contract-sign`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(90_000) });
    const text = await res.text();
    if ((res.status === 546 || res.status === 503 || /WORKER_LIMIT/.test(text)) && attempt < 3) { await new Promise((r) => setTimeout(r, 1500 * (attempt + 1))); continue; }
    let parsed: unknown = text;
    try { parsed = JSON.parse(text); } catch { /* keep the text */ }
    return { status: res.status, body: parsed };
  }
}

/** The hash contract-sign records, recomputed from what the database holds NOW (same fields, same order). */
async function contentHash(s: Scenario, contractId: string): Promise<string> {
  const c = await s.one<Record<string, unknown>>('select title, counterparty_name, body_markdown, value_cents, currency, version from contracts where id = $1', [contractId]);
  const appendices = await s.sql<Record<string, unknown>>(
    'select label, title, kind, body_markdown, file_url from contract_documents where contract_id = $1 and label = $2 order by sort_order', [contractId, 'Bilaga 1']);
  const payload = {
    title: c?.title, counterparty_name: c?.counterparty_name, body_markdown: c?.body_markdown ?? null,
    value_cents: Number(c?.value_cents ?? 0), currency: c?.currency, version: Number(c?.version ?? 1),
    appendices: appendices.map((a) => ({ label: a.label ?? null, title: a.title ?? null, kind: a.kind, body_markdown: a.body_markdown ?? null, file_url: a.file_url ?? null })),
  };
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

export default { process: 'sign-to-serve', run } satisfies ScenarioModule;
