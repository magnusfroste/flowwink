import type { Scenario, ScenarioModule } from '../lib';

/**
 * Quote-to-Cash: a quote is drafted, sent, signed by the customer, becomes ONE
 * draft invoice, is issued, paid in a deposit and a rest, and partly credited.
 * Beside it: hours become an invoice, and an unpaid invoice is dunned.
 * The end state that must hold: the invoice bills exactly what was signed, the
 * receivable is booked when issued and settled with every payment, no more is
 * paid or credited than was billed, a credit carries its share of the VAT, and
 * a reminder that is logged "sent" was in fact handed to the mail rail.
 */
const FN_URL = (process.env.BATTERY_FN_URL ?? 'http://127.0.0.1:54321/functions/v1').replace(/\/$/, '');

/** The customer's hop: the public signing page posts here with the accept token — no login. */
async function signQuote(token: string, action: 'accept' | 'reject', email: string): Promise<{ status: number; body: Record<string, unknown> }> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`${FN_URL}/quote-sign`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accept_token: token, action, signer_name: 'Battery Kund', signer_email: email, signature_data: 'Battery Kund' }),
      signal: AbortSignal.timeout(90_000),
    });
    const text = await res.text();
    if ((res.status === 546 || res.status === 503 || /WORKER_LIMIT/.test(text)) && attempt < 3) {
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      continue;
    }
    let body: Record<string, unknown> = {};
    try { body = JSON.parse(text); } catch { body = { error: text.slice(0, 200) }; }
    return { status: res.status, body };
  }
}

/**
 * A monthly service beside a one-time fee: what the customer's page, the portal and
 * the mail are handed. FINDING 2026-12-16: none of them carried the period or the
 * term — 24 000 kr a month for 36 months was accepted as "Total 24 000 kr".
 */
async function priceIsSaid(s: Scenario): Promise<void> {
  const email = `kund-manad-${s.tag}@example.test`;
  const product = await s.must('a service is sold by the month', 'manage_product', { action: 'create', name: `Battery line ${s.tag}`, price_cents: 2_400_000, type: 'recurring' });
  const quote = await s.must('a quote has it beside a one-time fee, for 36 months', 'manage_quote', {
    action: 'create', customer_name: `Battery Kund ${s.tag}`, customer_email: email, title: `Battery monthly offer ${s.tag}`, default_term_months: 36,
    items: [{ product_id: s.idOf(product, 'product'), description: 'Internet', quantity: 1, unit_price_cents: 240_000, tax_rate_pct: 25 },
      { description: 'Installation', quantity: 1, unit_price_cents: 50_000, tax_rate_pct: 25 },
      { description: 'Extra router', quantity: 1, unit_price_cents: 10_000, tax_rate_pct: 25, is_optional: true }],
  });
  const id = s.idOf(quote, 'quote');
  await s.sql("update quote_items set is_optional = true, selected_by_customer = false where quote_id = $1 and description = 'Extra router'", [id]);
  const sent = await s.must('it is sent', 'manage_quote', { action: 'send', id });
  type Group = { recurrence: string; subtotal_cents: number; tax_cents: number; total_cents: number };
  const say = (split?: Group[]) => (split ?? []).map((g) => `${g.recurrence}=${g.subtotal_cents}+${g.tax_cents}=${g.total_cents}`).join('; ');
  const expected = 'month=240000+60000=300000; one_time=50000+12500=62500';
  const view = (await s.one<{ q: { quote: { default_term_months: number; price_split: Group[] }; items: Array<{ description: string; recurrence: string; line_total_cents: number }> } }>('select public.get_public_quote($1) as q', [String(sent.accept_token)]))?.q;
  s.equal('the customer is told what is paid per month and what once, without the option not chosen', say(view?.quote.price_split), expected);
  s.equal('and for how long', view?.quote.default_term_months, 36);
  s.equal('each line says its period', view?.items.map((i) => `${i.description}=${i.recurrence}`).join('; '), 'Internet=month; Installation=one_time; Extra router=one_time');
  // FINDING 2026-12-17: a line written by an agent showed its amount WITH tax (3 000 kr beside "1 × 2 400 kr");
  // the same quote written by hand in the admin showed 2 400 kr.
  s.equal('each line\'s amount is before tax: quantity × unit price, as beside it', view?.items.map((i) => `${i.description}=${i.line_total_cents}`).join('; '),
    'Internet=240000; Installation=50000; Extra router=10000');
  const got = await s.must('an agent reads the quote', 'manage_quote', { action: 'get', id });
  s.equal('and is told the same', say(got.price_split as Group[]), expected);
  const whole = got.term_total as { net_cents: number; gross_cents: number } | null;
  s.equal('with the price of the whole 36 months', `${whole?.net_cents}/${whole?.gross_cents}`, '8690000/10862500');
  const mail = ((await s.mail(email))?.html ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|\u00a0|\u202f/g, ' ');
  s.check('the mail says it too', /3.000[,.]00[^/]{0,8}\/ (month|månad)/.test(mail) && /36 (months|månader)/.test(mail) && /108.625[,.]00/.test(mail), mail.replace(/\s+/g, ' ').slice(0, 500));
  const internetRow = mail.slice(mail.indexOf('Internet'), mail.indexOf('Installation'));
  s.check('and its line says 2 400 twice — the unit price and the line — never the amount with tax',
    (internetRow.match(/2.400[,.]00/g) ?? []).length === 2 && !/3.000[,.]00/.test(internetRow), internetRow.replace(/\s+/g, ' ').slice(0, 300));
  const answer = await signQuote(String(sent.accept_token), 'accept', email);
  s.check('the customer accepts it', answer.status === 200, `HTTP ${answer.status}: ${JSON.stringify(answer.body).slice(0, 200)}`);
  const hash = (await s.one<{ h: string }>('select content_hash as h from quote_signatures where quote_id = $1', [id]))?.h ?? '';
  s.check('the signature covers the period and the term', hash.startsWith('sha256-quote-v4:'), hash.slice(0, 24));
  const cert = (await s.one<{ c: { price_split: Group[]; default_term_months: number } }>('select public.get_quote_certificate($1) as c', [String(sent.accept_token)]))?.c;
  s.equal('the certificate states the accepted price per period', `${say(cert?.price_split)} / ${cert?.default_term_months}`, `${expected} / 36`);
}

/**
 * A deal carries what is being sold. FINDING 2026-12-16: a deal held one product
 * and one figure, so 24 000 kr a month was typed as "Value 24 000", the board
 * showed twelve times that, and the months were first asked for on the quote —
 * which started with one line whatever the seller had agreed. Now the deal has
 * the lines and the term, its value is what they add up to, the quote starts as
 * the deal, and the deal follows the quote the customer was sent.
 */
async function dealCarriesItsLines(s: Scenario): Promise<void> {
  const email = `kund-affar-${s.tag}@example.test`;
  const lead = await s.must('a contact to sell to', 'add_lead', { email, name: `Battery Affär ${s.tag}`, source: 'manual' });
  const leadId = s.idOf(lead, 'lead');
  const product = await s.must('a service sold by the month', 'manage_product', { action: 'create', name: `Battery fibre ${s.tag}`, price_cents: 240_000, type: 'recurring' });
  const productId = s.idOf(product, 'product');
  // Its usual term (Products → the product): what a deal starts from when none is said.
  await s.sql('update products set default_term_months = 24 where id = $1', [productId]);
  type DealRow = { value_cents: string; term_months: number | null; value_source: string; value_quote_id: string | null; product_id: string | null; n: number; currency: string };
  const read = (id: string) => s.one<DealRow>(
    `select value_cents::text, term_months, value_source, value_quote_id, product_id, jsonb_array_length(line_items) as n, currency from deals where id = $1`, [id]);

  const deal = await s.must('a deal is opened with a monthly line, a one-off fee and 36 months', 'manage_deal', {
    action: 'create', lead_id: leadId, stage: 'qualified', term_months: 36, notes: `battery lines ${s.tag}`,
    line_items: [
      { product_id: productId, description: 'Internet', qty: 1, unit_price_cents: 240_000, recurrence: 'month' },
      { description: 'Installation', qty: 1, unit_price_cents: 50_000 },
    ],
  });
  const dealId = s.idOf(deal, 'deal');
  // 2 400 kr × 36 months + 500 kr once = 86 900 kr.
  const born = await read(dealId);
  s.equal('its value is what the lines add up to over the term, and its product the first line\'s',
    `${born?.value_cents}|${born?.term_months}|${born?.value_source}|${born?.n}|${born?.product_id}`, `8690000|36|estimate|2|${productId}`);
  const figures = deal.value as { one_time_cents?: number; monthly_cents?: number; order_value_cents?: number; term_months?: number } | undefined;
  s.equal('the answer says what the value is made of', `${figures?.monthly_cents}×${figures?.term_months}+${figures?.one_time_cents}=${figures?.order_value_cents}`, '240000×36+50000=8690000');

  await s.mustRefuse('the value of a deal with lines cannot be typed over', 'manage_deal', { action: 'update', deal_id: dealId, value_cents: 100 }, /derived from them/i);
  await s.mustRefuse('a line that cannot be counted is refused in words', 'manage_deal',
    { action: 'update', deal_id: dealId, line_items: [{ description: 'Internet', qty: 1, unit_price_cents: 240_000, recurrence: 'weekly' }] }, /recurrence/i);
  await s.must('the term is changed to 24 months', 'manage_deal', { action: 'update', deal_id: dealId, term_months: 24 });
  s.equal('and the value follows: 2 400 × 24 + 500', (await read(dealId))?.value_cents, '5810000');
  await s.must('…and back to 36', 'manage_deal', { action: 'update', deal_id: dealId, term_months: 36 });

  const listed = await s.must('an agent lists the contact\'s deals', 'manage_deal', { action: 'list', lead_id: leadId });
  const mine = ((listed.deals ?? []) as Array<{ id: string; term_months: number | null; value_source: string; line_items: unknown[]; value?: { order_value_cents?: number } }>).find((d) => d.id === dealId);
  s.equal('and reads the lines, the term and what they come to', `${mine?.line_items?.length}|${mine?.term_months}|${mine?.value_source}|${mine?.value?.order_value_cents}`, '2|36|estimate|8690000');

  // A product alone still makes a deal, at the product's price and usual term.
  const simple = await s.must('a deal opened with a product only', 'manage_deal', { action: 'create', lead_id: leadId, product_id: productId, stage: 'qualified', notes: `battery product deal ${s.tag}` });
  const simpleRow = await read(s.idOf(simple, 'deal'));
  s.equal('gets one line: the product\'s price for its usual 24 months', `${simpleRow?.n}|${simpleRow?.term_months}|${simpleRow?.value_cents}`, '1|24|5760000');

  // FINDING 2026-12-17: the deal listed its quotes and nothing after them; what was next was the seller's to remember.
  type Next = { step?: string; because?: string; after?: string; number?: string; quote_id?: string; valid_until?: string | null; opened?: boolean };
  const nextOf = async (id: string) => ((await s.must('the deal is read', 'manage_deal', { action: 'get', deal_id: id })).next_step ?? {}) as Next;
  s.equal('a deal with no quote says a quote is next', (await nextOf(dealId)).step, 'create_quote');

  // The quote starts as the deal.
  const quote = await s.must('a quote is made from the deal, with no lines given', 'manage_quote', { action: 'create', deal_id: dealId, title: `Battery deal offer ${s.tag}` });
  const quoteId = s.idOf(quote, 'quote');
  const q = await s.one<{ lead_id: string; default_term_months: number | null; n: number; locked: boolean; subtotal_cents: number; total_cents: number }>(
    `select lead_id, default_term_months, jsonb_array_length(line_items) as n,
            (select bool_and((l->>'unit_price_locked')::boolean) from jsonb_array_elements(line_items) l) as locked,
            subtotal_cents, total_cents from quotes where id = $1`, [quoteId]);
  s.equal('it has the deal\'s contact, both lines at the agreed price, and the 36 months', `${q?.lead_id}|${q?.n}|${q?.locked}|${q?.default_term_months}|${q?.subtotal_cents}|${q?.total_cents}`, `${leadId}|2|true|36|290000|362500`);
  s.equal('a draft changes nothing on the deal', (await read(dealId))?.value_source, 'estimate');
  // FINDING 2026-12-17: a quote nobody gave a last day went out without one.
  s.equal('the quote is born with a last day, thirty days on',
    (await s.one<{ days: number | null }>('select (valid_until - public.platform_today()) as days from quotes where id = $1', [quoteId]))?.days, 30);
  const draftNext = await nextOf(dealId);
  s.equal('the deal says the draft is to be sent', `${draftNext.step}|${draftNext.quote_id}`, `send_quote|${quoteId}`);

  // The seller agrees 30 months on the way; the quote is what the customer is sent.
  await s.sql('update quotes set default_term_months = 30 where id = $1', [quoteId]);
  const sent = await s.must('the quote is sent', 'manage_quote', { action: 'send', id: quoteId });
  type Group = { recurrence: string; subtotal_cents: number };
  const view = (await s.one<{ q: { quote: { default_term_months: number; price_split: Group[] } } }>('select public.get_public_quote($1) as q', [String(sent.accept_token)]))?.q;
  s.equal('the customer reads the same two prices and the term', `${(view?.quote.price_split ?? []).map((g) => `${g.recurrence}=${g.subtotal_cents}`).join('; ')} / ${view?.quote.default_term_months}`, 'month=240000; one_time=50000 / 30');
  const quoted = await read(dealId);
  // 2 400 × 30 + 500 = 72 500 kr.
  s.equal('the deal now says what was sent: quoted, the quote\'s term and value', `${quoted?.value_source}|${quoted?.value_quote_id}|${quoted?.term_months}|${quoted?.value_cents}|${quoted?.n}`, `quoted|${quoteId}|30|7250000|2`);
  await s.mustRefuse('a quoted deal\'s lines are changed on the quote, not on the deal', 'manage_deal', { action: 'update', deal_id: dealId, term_months: 12 }, /follow its quote/i);
  const history = await s.one<{ n: string }>(`select count(*) as n from deal_history where deal_id = $1 and field = 'value_source'`, [dealId]);
  s.check('the change of source is in the deal\'s history', Number(history?.n) >= 1, `${history?.n} rows`);
  // FINDING 2026-12-16: the quote went out and the deal sat where it had been dragged last.
  const moved = await s.one<{ stage: string; reason: string | null }>(
    `select d.stage::text as stage, (select h.reason from deal_history h where h.deal_id = d.id and h.field = 'stage' order by h.changed_at desc limit 1) as reason
       from deals d where d.id = $1`, [dealId]);
  s.equal('the sent quote moved the deal to Proposal', moved?.stage, 'proposal');
  s.check('and the history says why', /was sent to the customer/.test(moved?.reason ?? ''), String(moved?.reason));
  s.equal('its contact is an opportunity', (await s.one<{ status: string }>('select status::text as status from leads where id = $1', [leadId]))?.status, 'opportunity');
  const sentNext = await nextOf(dealId);
  s.check('the deal says it waits for the customer, and until when the quote holds',
    sentNext.step === 'await_answer' && sentNext.quote_id === quoteId && /^\d{4}-\d{2}-\d{2}$/.test(String(sentNext.valid_until)), JSON.stringify(sentNext));

  const no = await signQuote(String(sent.accept_token), 'reject', email);
  s.check('the customer declines', no.status === 200, `HTTP ${no.status}: ${JSON.stringify(no.body).slice(0, 200)}`);
  const declinedNext = await nextOf(dealId);
  s.equal('the deal says a new quote is next, after a no', `${declinedNext.step}|${declinedNext.after}`, 'create_quote|rejected');
  const after = await read(dealId);
  s.equal('the deal is the seller\'s estimate again, with the lines it had', `${after?.value_source}|${after?.value_quote_id}|${after?.n}|${after?.value_cents}`, 'estimate|null|2|7250000');
  await s.must('and can be reworked on the deal', 'manage_deal', { action: 'update', deal_id: dealId, line_items: [{ product_id: productId, description: 'Internet', qty: 2, unit_price_cents: 200_000, recurrence: 'month' }], term_months: 12 });
  s.equal('2 × 2 000 kr × 12 months', (await read(dealId))?.value_cents, '4800000');
  await s.must('the lines are taken away: a plain estimate again', 'manage_deal', { action: 'update', deal_id: dealId, line_items: [], value_cents: 5_000_000 });
  const plain = await read(dealId);
  s.equal('which takes the figure as typed', `${plain?.n}|${plain?.value_cents}|${plain?.term_months}|${plain?.product_id}`, '0|5000000|null|null');
  s.equal('a declined quote leaves the deal where it stood', (await s.one<{ stage: string }>('select stage::text as stage from deals where id = $1', [dealId]))?.stage, 'proposal');

  // ── The deal moves itself: accepted, where the accepted quote is the order ──
  // (quotes.accept_behavior is 'invoice' here; sign-to-serve signs an agreement.)
  await s.must('the seller moves it back to Qualified by hand', 'manage_deal', { action: 'move_stage', deal_id: dealId, stage: 'qualified' });
  const second = await s.must('a new quote of the deal', 'manage_quote', {
    action: 'create', deal_id: dealId, title: `Battery deal order ${s.tag}`, default_term_months: 12,
    items: [{ product_id: productId, description: 'Internet', quantity: 1, unit_price_cents: 240_000, tax_rate_pct: 25 }],
  });
  const secondSent = await s.must('is sent', 'manage_quote', { action: 'send', id: s.idOf(second, 'quote') });
  const yes = await signQuote(String(secondSent.accept_token), 'accept', email);
  s.check('and the customer accepts it', yes.status === 200, `HTTP ${yes.status}: ${JSON.stringify(yes.body).slice(0, 200)}`);
  const won = await s.one<{ stage: string; value_source: string; closed: boolean; value_quote_id: string | null; reasons: string }>(
    `select d.stage::text as stage, d.value_source, d.closed_at is not null as closed, d.value_quote_id,
            (select string_agg(h.new_value || ': ' || coalesce(h.reason, 'by hand'), ' / ' order by h.changed_at) from deal_history h where h.deal_id = d.id and h.field = 'stage') as reasons
       from deals d where d.id = $1`, [dealId]);
  s.equal('the accepted quote won the deal, and its figures are the signed ones', `${won?.stage}|${won?.value_source}|${won?.closed}|${won?.value_quote_id}`, `closed_won|signed|true|${s.idOf(second, 'quote')}`);
  s.check('the history tells a hand move from a move by a fact', /qualified: by hand/.test(won?.reasons ?? '') && /closed_won: Quote .* was accepted by the customer/.test(won?.reasons ?? ''), String(won?.reasons));
  const customer = await s.one<{ status: string; converted: boolean }>('select status::text as status, converted_at is not null as converted from leads where id = $1', [leadId]);
  s.equal('and the contact is a customer', `${customer?.status}|${customer?.converted}`, 'customer|true');
  await s.mustRefuse('a signed deal\'s lines are not changed on the deal', 'manage_deal', { action: 'update', deal_id: dealId, term_months: 6 }, /follow its quote/i);
}

async function run(s: Scenario): Promise<void> {
  // Where a person sees the outcome — proven to the screen by `npm run qa:process-views`.
  s.shows('the quote is in the quote list, under its customer', '/admin/quotes', `Battery Kund ${s.tag}`);
  s.shows('the invoice is in the invoice list', '/admin/invoices', `Battery Kund ${s.tag}`);
  const email = `kund-${s.tag}@example.test`;
  const inThirtyDays = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);

  // ── The quote ──────────────────────────────────────────────────────────────
  const created = await s.must('a quote is drafted: 10 × 1 000 kr + 25 % VAT, 40 % deposit', 'manage_quote', {
    action: 'create', customer_name: `Battery Kund ${s.tag}`, customer_email: email, title: `Battery offer ${s.tag}`,
    valid_until: inThirtyDays, prepayment_pct: 40,
    items: [{ description: 'Consulting day', quantity: 10, unit_price_cents: 100_000, tax_rate_pct: 25 }],
  });
  const quoteId = s.idOf(created, 'quote');
  const drafted = await quoteRow(s, quoteId);
  s.equal('a new quote is a draft', drafted?.status, 'draft');
  s.equal('the quote subtotal is 10 000 kr', drafted?.subtotal_cents, 1_000_000);
  s.equal('the quote VAT is 2 500 kr', drafted?.tax_cents, 250_000);
  s.equal('the quote total is 12 500 kr', drafted?.total_cents, 1_250_000);

  await s.must('a second line is added', 'manage_quote', { action: 'add_item', id: quoteId, description: 'Travel', quantity: 1, unit_price_cents: 40_000, tax_rate_pct: 25 });
  s.equal('adding a line recalculates the total', (await quoteRow(s, quoteId))?.total_cents, 1_300_000);
  await s.must('the lines are replaced with the original offer', 'manage_quote', {
    action: 'update', id: quoteId, items: [{ description: 'Consulting day', quantity: 10, unit_price_cents: 100_000, tax_rate_pct: 25 }],
  });
  s.equal('replacing the lines recalculates the total', (await quoteRow(s, quoteId))?.total_cents, 1_250_000);
  await s.mustRefuse('a line pointing at a product that does not exist is refused', 'manage_quote',
    { action: 'add_item', id: quoteId, product_id: '00000000-0000-4000-8000-000000000000', quantity: 1 }, /product|not found|resolve/i);

  // ── Approval above the threshold ───────────────────────────────────────────
  const big = await s.must('a 50 000 kr quote is drafted', 'manage_quote', {
    action: 'create', customer_name: `Battery Kund ${s.tag}`, customer_email: `approval-${s.tag}@example.test`, title: `Battery big offer ${s.tag}`, valid_until: inThirtyDays,
    items: [{ description: 'Platform build', quantity: 1, unit_price_cents: 4_000_000, tax_rate_pct: 25 }],
  });
  const bigId = s.idOf(big, 'quote');
  await s.must('approval is requested for it', 'manage_quote', { action: 'request_approval', id: bigId });
  const pending = await s.one<{ status: string; approval_request_id: string | null }>('select status, approval_request_id from quotes where id = $1', [bigId]);
  s.equal('the quote waits for approval', pending?.status, 'pending_approval');
  // FINDING 2026-09-19: the doc says request_approval "creates an approval_requests row and links
  // it". The skill only flips the status — no request exists, so nobody is ever asked.
  s.check('an approval request exists and is linked', pending?.approval_request_id != null, 'quotes.approval_request_id is null');
  // FINDING 2026-09-19: the doc says "sending is blocked while pending". send has no status check.
  await s.mustRefuse('a quote awaiting approval cannot be sent', 'manage_quote', { action: 'send', id: bigId }, /approv|pending/i);

  // The decision lands on the quote: approved → back to draft, ready to send.
  await s.asService(`select public.resolve_approval($1::uuid, 'approve', 'process battery: human approver')`, [String(pending?.approval_request_id)]);
  s.equal('an approved quote is a draft again, ready to send', (await quoteRow(s, bigId))?.status, 'draft');
  await s.must('the approved quote is sent', 'manage_quote', { action: 'send', id: bigId });
  s.equal('the approved quote is sent', (await quoteRow(s, bigId))?.status, 'sent');

  // ── A multi-step approval chain for quotes ─────────────────────────────────
  // A chain for 'quote' gates EVERY quote while it is active, so it lives only inside this block.
  await s.asService(`update approval_chains set is_active = false where entity_type = 'quote' and name like 'Battery quote chain %'`);
  const chain = await s.must('a two-step approval chain for quotes is set up', 'manage_approval_chain', {
    p_action: 'create_chain', p_name: `Battery quote chain ${s.tag}`, p_entity_type: 'quote',
    p_steps: [{ sort_order: 1, required_role: 'admin' }, { sort_order: 2, required_role: 'admin' }],
  });
  try {
    const chained = await s.must('a 30 000 kr quote is drafted under the chain', 'manage_quote', {
      action: 'create', customer_name: `Battery Kund ${s.tag}`, customer_email: `chain-${s.tag}@example.test`, title: `Battery chained offer ${s.tag}`, valid_until: inThirtyDays,
      items: [{ description: 'Workshop series', quantity: 1, unit_price_cents: 2_400_000, tax_rate_pct: 25 }],
    });
    const chainedId = s.idOf(chained, 'quote');
    await s.mustRefuse('under a chain a quote cannot be sent without approval', 'manage_quote', { action: 'send', id: chainedId }, /needs approval|approval chain/i);
    s.equal('the refused send left the quote a draft', (await quoteRow(s, chainedId))?.status, 'draft');
    const asked = await s.must('approval is requested — it enters the chain', 'manage_quote', { action: 'request_approval', id: chainedId });
    s.equal('the request is a chain request', asked.chain, true);
    s.equal('the chain has two steps', asked.chain_steps, 2);
    const askedAgain = await s.must('asking twice is the same request', 'manage_quote', { action: 'request_approval', id: chainedId });
    s.equal('one request per quote and amount', askedAgain.approval_request_id, asked.approval_request_id);
    const stepOne = await s.must('step one approves', 'advance_approval_step', { p_request_id: asked.approval_request_id, p_decision: 'approve' });
    s.equal('after step one the request is still pending', stepOne.status, 'pending');
    await s.mustRefuse('after one of two steps the quote still cannot be sent', 'manage_quote', { action: 'send', id: chainedId }, /pending approval/i);
    const stepTwo = await s.must('step two approves', 'advance_approval_step', { p_request_id: asked.approval_request_id, p_decision: 'approve' });
    s.equal('the last step approves the request', stepTwo.status, 'approved');
    s.equal('the chain decision lands on the quote', (await quoteRow(s, chainedId))?.status, 'draft');
    await s.must('the quote is raised to 60 000 kr after approval', 'manage_quote', {
      action: 'update', id: chainedId, items: [{ description: 'Workshop series, doubled', quantity: 2, unit_price_cents: 2_400_000, tax_rate_pct: 25 }],
    });
    await s.mustRefuse('an approval covers the amount it approved — the raised quote is not sent on it', 'manage_quote', { action: 'send', id: chainedId }, /needs approval/i);
    const reAsked = await s.must('the raised quote is put up for approval again', 'manage_quote', { action: 'request_approval', id: chainedId });
    s.check('the raise is a new request', reAsked.approval_request_id !== asked.approval_request_id, String(reAsked.approval_request_id));
    await s.must('the new request is rejected at step one', 'advance_approval_step', { p_request_id: reAsked.approval_request_id, p_decision: 'reject', p_comment: 'Too much for one customer' });
    s.equal('a rejected quote is a draft again, ready to rework', (await quoteRow(s, chainedId))?.status, 'draft');
    await s.must('the quote is reworked back to 30 000 kr', 'manage_quote', {
      action: 'update', id: chainedId, items: [{ description: 'Workshop series', quantity: 1, unit_price_cents: 2_400_000, tax_rate_pct: 25 }],
    });
    await s.must('the first approval covers it again — the quote is sent', 'manage_quote', { action: 'send', id: chainedId });
    s.equal('the chained quote is sent', (await quoteRow(s, chainedId))?.status, 'sent');
  } finally {
    await s.asService(`select public.manage_approval_chain('delete_chain', $1::uuid)`, [String(chain.chain_id)]);
  }
  s.equal('no quote chain outlives the scenario', (await s.one<{ n: string }>(`select count(*) as n from approval_chains where entity_type = 'quote' and is_active`))?.n, 0);

  // ── Send, sign, invoice ────────────────────────────────────────────────────
  // A virgin install has no Public Site URL, and "send" can only mail a link it can build. The
  // operator sets it first. Found on a fresh cloud stack (2026-09-30): this check was green only
  // because sign-to-serve had set the URL on a long-lived local DB — a scenario owns its own
  // preconditions, it does not inherit them from whichever scenario ran before.
  const general = await s.skill('manage_site_settings', { action: 'get', key: 'general' });
  const generalValue = ((general.data.value ?? (general.data.item as { value?: unknown } | undefined)?.value ?? {}) as Record<string, unknown>);
  if (!generalValue.siteUrl) {
    await s.must('the operator sets the Public Site URL so the quote link can be built', 'manage_site_settings', { action: 'update', key: 'general', value: { ...generalValue, siteUrl: 'http://localhost:5173' } });
  }
  const sent = await s.must('the quote is sent', 'manage_quote', { action: 'send', id: quoteId });
  const token = String(sent.accept_token ?? '');
  s.check('sending mints the public accept token', token.length >= 20, `token "${token}"`);
  const afterSend = await quoteRow(s, quoteId);
  s.equal('the quote is sent', afterSend?.status, 'sent');
  s.check('sent_at is stamped', afterSend?.sent_at != null);
  // FINDING 2026-09-19: the doc says sending "emails the customer". The skill's send mints the
  // token and flips the status; nothing is handed to the mail rail (outbound_communications),
  // so an agent-sent quote reaches nobody unless the agent mails the link itself.
  s.equal('sending hands the customer an email with the link', await mailsTo(s, email), 1);

  const accepted = await signQuote(token, 'accept', email);
  s.check('the customer signs yes on the public page', accepted.status === 200, `HTTP ${accepted.status}: ${JSON.stringify(accepted.body).slice(0, 200)}`);
  const signedQuote = await quoteRow(s, quoteId);
  s.equal('the quote is accepted', signedQuote?.status, 'accepted');
  const signature = await s.one<{ n: string; hashed: string }>(
    `select count(*) as n, count(content_hash) as hashed from quote_signatures where quote_id = $1`, [quoteId]);
  s.equal('one signature is stored', signature?.n, 1);
  s.equal('the signature carries a content hash', signature?.hashed, 1);
  await priceIsSaid(s);
  await dealCarriesItsLines(s);
  s.check('acceptance created and linked an invoice', signedQuote?.invoice_id != null);
  const invoiceId = String(signedQuote?.invoice_id);
  const inv = await invoiceRow(s, invoiceId);
  s.equal('the invoice is born a draft', inv?.status, 'draft');
  s.equal('the invoice bills exactly what was signed', inv?.total_cents, 1_250_000);
  s.equal('the invoice carries the signed VAT', inv?.tax_cents, 250_000);

  s.check('acceptance mails the customer a receipt', (await mailsTo(s, email)) >= 1, 'nothing in outbound_communications');

  const twice = await signQuote(token, 'accept', email);
  s.check('signing a second time is refused', twice.status === 409, `HTTP ${twice.status}`);
  await s.must('convert_to_invoice is called on the accepted quote', 'manage_quote', { action: 'convert_to_invoice', id: quoteId });
  s.equal('one quote, one invoice', (await s.one<{ n: string }>(
    `select count(*) as n from invoices where customer_email = $1 and total_cents = 1250000`, [email]))?.n, 1);

  // ── Rejected and expired quotes ────────────────────────────────────────────
  const declined = await s.must('a second quote is drafted and sent', 'manage_quote', {
    action: 'create', customer_name: `Battery Kund ${s.tag}`, customer_email: email, title: `Battery declined ${s.tag}`, valid_until: inThirtyDays,
    items: [{ description: 'Workshop', quantity: 1, unit_price_cents: 80_000, tax_rate_pct: 25 }],
  });
  const declinedId = s.idOf(declined, 'quote');
  const declinedSent = await s.must('the second quote is sent', 'manage_quote', { action: 'send', id: declinedId });
  const no = await signQuote(String(declinedSent.accept_token), 'reject', email);
  s.check('the customer signs no', no.status === 200, `HTTP ${no.status}: ${JSON.stringify(no.body).slice(0, 200)}`);
  s.equal('the quote is rejected', (await quoteRow(s, declinedId))?.status, 'rejected');
  await s.mustRefuse('a rejected quote cannot become an order', 'manage_quote', { action: 'convert_to_order', id: declinedId }, /reject/i);
  // FINDING 2026-09-19: convert_to_invoice has no status check — a quote the customer DECLINED
  // becomes an invoice and is flipped to 'accepted', overwriting the customer's signed no.
  await s.mustRefuse('a rejected quote cannot become an invoice', 'manage_quote', { action: 'convert_to_invoice', id: declinedId }, /reject|accept/i);
  s.equal('a rejected quote stays rejected', (await quoteRow(s, declinedId))?.status, 'rejected');

  const stale = await s.must('a quote valid until yesterday is drafted', 'manage_quote', {
    action: 'create', customer_name: `Battery Kund ${s.tag}`, customer_email: email, title: `Battery stale ${s.tag}`, valid_until: yesterday,
    items: [{ description: 'Old offer', quantity: 1, unit_price_cents: 10_000, tax_rate_pct: 25 }],
  });
  const staleSent = await s.must('the stale quote is sent', 'manage_quote', { action: 'send', id: s.idOf(stale, 'quote') });
  const late = await signQuote(String(staleSent.accept_token), 'accept', email);
  s.check('signing after valid_until is refused with 410', late.status === 410 && late.body.code === 'quote_expired', `HTTP ${late.status}: ${JSON.stringify(late.body).slice(0, 200)}`);

  // ── E-invoice: UBL 2.1 / Peppol BIS Billing 3.0 (since 2026-10-05) ──────
  // The document is rendered from the invoice, validated against the rules that
  // decide acceptance, and never sent without an access point. First: what is
  // missing on a bare invoice, in the words of the rule.
  type Validation = { ok: boolean; errors: string[]; warnings: string[] };
  const bareUbl = await s.must('the e-invoice is rendered before anyone filled in the identities', 'export_invoice_ubl', { invoice_id: invoiceId });
  const bareV = bareUbl.validation as Validation;
  // (Bank details are instance state — set once, they survive a second pass — so BG-16 is not asserted here.)
  s.check('…and says what Peppol would refuse: no buyer reference (R003), no buyer electronic address (R010)',
    bareV.ok === false && /R003/.test(bareV.errors.join()) && /R010/.test(bareV.errors.join()), bareV.errors.join(' | ').slice(0, 300));
  await s.mustRefuse('a document that fails validation is not sent', 'send_einvoice', { invoice_id: invoiceId }, /validation|refused/i);

  await s.must('the seller profile carries its legal identity', 'update_company_profile', {
    legal_name: `Battery AB ${s.tag}`, org_number: '5566778899', vat_number: 'SE556677889901',
    address: 'Storgatan 1', postal_code: '111 22', city: 'Stockholm', country: 'SE',
  });
  await s.must('the bankgiro is set under Invoices → E-invoice', 'manage_site_settings', { action: 'update', key: 'einvoice', value: { bankgiro: '123-4567' } });
  const buyerCo = await s.must('the customer is a company with an organisationsnummer', 'manage_company', {
    action: 'create', name: `Battery Kund AB ${s.tag}`, org_number: '5560360793', vat_number: 'SE556036079301', address: 'Lillgatan 2, 411 01 Göteborg', country: 'SE',
  });
  await s.must("the invoice is addressed to the company with the buyer's reference", 'manage_invoice',
    { action: 'update', invoice_id: invoiceId, company_id: s.idOf(buyerCo, 'company'), buyer_reference: `PO-${s.tag}` });
  const ubl = await s.must('the e-invoice is rendered again', 'export_invoice_ubl', { invoice_id: invoiceId });
  const ublV = ubl.validation as Validation;
  s.check('it passes every rule', ublV.ok === true, ublV.errors.join(' | ').slice(0, 300));
  s.equal('the recipient is the buyer\'s organisationsnummer (0007)', ubl.recipient_id, '0007:5560360793');
  s.equal('the sender is ours (0007)', ubl.sender_id, '0007:5566778899');
  const xml = String(ubl.xml);
  s.check('it is a Peppol BIS 3.0 Invoice (380) in SEK', /<cbc:CustomizationID>urn:cen\.eu:en16931:2017#compliant#urn:fdc:peppol\.eu:2017:poacc:billing:3\.0</.test(xml) && xml.includes('<cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>') && xml.includes('<cbc:DocumentCurrencyCode>SEK</cbc:DocumentCurrencyCode>'));
  s.equal('the document total is the invoice total', (ubl.totals as { tax_inclusive_cents: number }).tax_inclusive_cents, 1_250_000);
  s.check('the document carries the buyer reference and the bankgiro', xml.includes(`<cbc:BuyerReference>PO-${s.tag}</cbc:BuyerReference>`) && xml.includes('<cac:FinancialInstitutionBranch><cbc:ID>SE:BANKGIRO</cbc:ID>'));
  const plan = await s.must('sending is checked first (dry run)', 'send_einvoice', { invoice_id: invoiceId, dry_run: true });
  s.check('no access point is configured, so a send would be recorded as simulated and reach nobody', plan.would_simulate === true && plan.recipient_id === '0007:5560360793', JSON.stringify(plan).slice(0, 200));
  s.equal('a dry run writes nothing to the ledger', (await s.one<{ n: string }>('select count(*) as n from einvoice_dispatches where invoice_id = $1', [invoiceId]))?.n, 0);

  // ── Issue, deposit, rest ───────────────────────────────────────────────────
  await s.must('the invoice is issued', 'manage_invoice', { action: 'send', invoice_id: invoiceId });
  const issued = await invoiceRow(s, invoiceId);
  s.equal('the invoice is sent', issued?.status, 'sent');
  s.check('sent_at is stamped on the invoice', issued?.sent_at != null);
  await s.booksBalance('the issued invoice reaches the books, balanced', `e.invoice_id = $1 and e.source = 'invoice_issued'`, [invoiceId]);
  const receivable = await ledger(s, invoiceId, 'invoice_issued');
  s.equal('the receivable is the invoice total', receivable.ar, 1_250_000);
  const sentE = await s.must('the issued invoice is sent as an e-invoice', 'send_einvoice', { invoice_id: invoiceId });
  const disp = sentE.dispatch as { status: string; recipient_id: string; provider: string | null };
  s.equal('with no access point the attempt is SIMULATED — never "sent"', disp?.status, 'simulated');
  const ledgerRows = await s.sql<{ status: string; recipient_id: string; has_xml: boolean }>(
    'select status, recipient_id, xml is not null as has_xml from einvoice_dispatches where invoice_id = $1', [invoiceId]);
  s.check('the ledger holds one row with the recipient and the document, and none says sent',
    ledgerRows.length === 1 && ledgerRows[0].recipient_id === '0007:5560360793' && ledgerRows[0].has_xml && !ledgerRows.some((r) => r.status === 'sent'), JSON.stringify(ledgerRows));
  s.equal('revenue is the net', -receivable.revenue, 1_000_000);
  s.equal('output VAT is booked', -receivable.vat, 250_000);

  // FINDING 2026-09-19: manage_invoice update rewrites line_items and totals of an ISSUED, booked
  // invoice — the invoice then states another amount than the receivable in the ledger.
  await s.mustRefuse('the lines of an issued invoice cannot be rewritten', 'manage_invoice', {
    action: 'update', invoice_id: invoiceId, line_items: [{ description: 'Consulting day', qty: 1, unit_price_cents: 100 }],
  }, /issued|sent|locked|draft|credit/i);
  const stillBilled = (await invoiceRow(s, invoiceId))?.total_cents;
  s.equal('an issued invoice keeps its total', stillBilled, 1_250_000);
  if (Number(stillBilled) !== 1_250_000) {
    // Put the signed lines back so the rest of the money trail is measured against the real invoice.
    await s.skill('manage_invoice', { action: 'update', invoice_id: invoiceId, tax_rate: 0.25, line_items: [{ description: 'Consulting day', qty: 10, unit_price_cents: 100_000 }] });
  }

  const deposit = await s.must('the 40 % deposit is paid', 'record_invoice_payment',
    { p_invoice_id: invoiceId, p_amount_cents: 500_000, p_method: 'card', p_reference: `dep-${s.tag}` });
  s.equal('the deposit leaves 7 500 kr open', deposit.remaining_cents, 750_000);
  s.equal('a deposit leaves the invoice partially paid', (await invoiceRow(s, invoiceId))?.status, 'partially_paid');
  await s.must('the same deposit is reported a second time (webhook retry)', 'record_invoice_payment',
    { p_invoice_id: invoiceId, p_amount_cents: 500_000, p_method: 'card', p_reference: `dep-${s.tag}` });
  s.equal('a repeated reference is counted once', (await invoiceRow(s, invoiceId))?.paid_amount_cents, 500_000);
  // FINDING 2026-09-19: a payment is booked only when the invoice flips to 'paid'
  // (on_invoice_status_book → book_invoice_paid). A deposit sits in the bank and not in the books.
  s.equal('the deposit is in the books the day it arrives', (await ledger(s, invoiceId, 'invoice_payment')).bank, 500_000);

  await s.mustRefuse('paying more than what remains is refused', 'record_invoice_payment',
    { p_invoice_id: invoiceId, p_amount_cents: 750_001, p_method: 'manual', p_reference: `over-${s.tag}` }, /exceeds/i);
  // FINDING 2026-09-19: two overloads of record_invoice_payment are live (4 args, and 5 with
  // p_reference). A call WITHOUT the optional p_reference is ambiguous to PostgREST (PGRST203)
  // and fails — the skill only works when the "optional" idempotency key is passed.
  const bare = await s.skill('record_invoice_payment', { p_invoice_id: invoiceId, p_amount_cents: 100, p_method: 'manual' });
  s.check('a payment without the optional reference is accepted', bare.ok, bare.error.slice(0, 160));
  const restCents = bare.ok ? 749_900 : 750_000;
  const rest = await s.must('the rest is paid', 'record_invoice_payment',
    { p_invoice_id: invoiceId, p_amount_cents: restCents, p_method: 'manual', p_reference: `rest-${s.tag}` });
  s.equal('the last payment settles the invoice', rest.fully_paid, true);
  const paid = await invoiceRow(s, invoiceId);
  s.equal('the invoice is paid', paid?.status, 'paid');
  s.check('paid_at is stamped', paid?.paid_at != null);
  s.equal('the running total equals the invoice', paid?.paid_amount_cents, 1_250_000);
  await s.booksBalance('the payment reaches the books, balanced', `e.invoice_id = $1 and e.source = 'invoice_payment'`, [invoiceId]);
  const settled = await ledger(s, invoiceId, null);
  s.equal('the bank received the whole invoice', settled.bank, 1_250_000);
  s.equal('the receivable is settled to zero', settled.ar, 0);
  await s.mustRefuse('a paid invoice takes no more money', 'record_invoice_payment',
    { p_invoice_id: invoiceId, p_amount_cents: 100, p_method: 'manual', p_reference: `extra-${s.tag}` }, /exceeds/i);
  await s.mustRefuse('an invoice with payments on it cannot be cancelled', 'manage_invoice',
    { action: 'cancel', invoice_id: invoiceId, reason: 'battery' }, /already paid|credit/i);

  // ── Credit notes ───────────────────────────────────────────────────────────
  const number = String(paid?.invoice_number);
  const cn1 = await s.must('a partial credit of 2 500 kr is issued', 'create_credit_note',
    { p_invoice_id: invoiceId, p_amount_cents: 250_000, p_reason: 'one day not delivered' });
  const cn1Id = s.idOf(cn1, 'credit_note');
  const credit = await invoiceRow(s, cn1Id);
  s.equal('the credit note is numbered after its invoice', credit?.invoice_number, `${number}-CN1`);
  s.equal('the credit note is born sent', credit?.status, 'sent');
  s.equal('the credit note is negative', credit?.total_cents, -250_000);
  s.equal('a partial credit carries its share of the VAT', credit?.tax_cents, -50_000);
  await s.booksBalance('the credit note reaches the books, balanced', `e.invoice_id = $1 and e.source = 'credit_note_issued'`, [cn1Id]);
  const reversed = await ledger(s, cn1Id, 'credit_note_issued');
  s.equal('the credit reverses revenue net of VAT', reversed.revenue, 200_000);
  s.equal('the credit reverses its VAT', reversed.vat, 50_000);
  const cnUbl = await s.must('the credit note exports as a Peppol CreditNote', 'export_invoice_ubl', { invoice_id: cn1Id });
  const cnXml = String(cnUbl.xml);
  s.check('it is a CreditNote (381) that names the credited invoice, with positive amounts',
    cnXml.includes('<cbc:CreditNoteTypeCode>381</cbc:CreditNoteTypeCode>') && cnXml.includes(`<cac:InvoiceDocumentReference><cbc:ID>${number}</cbc:ID>`)
      && cnXml.includes('<cbc:PayableAmount currencyID="SEK">2500.00</cbc:PayableAmount>') && (cnUbl.validation as Validation).ok === true,
    (cnUbl.validation as Validation).errors.join(' | ').slice(0, 200));
  await s.mustRefuse('a credit note cannot be paid', 'record_invoice_payment', { p_invoice_id: cn1Id, p_amount_cents: 100, p_reference: `cn-${s.tag}` }, /credit note/i);
  await s.mustRefuse('a credit note cannot be credited', 'create_credit_note', { p_invoice_id: cn1Id }, /credit/i);
  await s.mustRefuse('crediting more than what is left of the invoice is refused', 'create_credit_note',
    { p_invoice_id: invoiceId, p_amount_cents: 1_000_001 }, /exceed|more than|remain/i);
  const cn2 = await s.must('the rest of the invoice is credited', 'create_credit_note', { p_invoice_id: invoiceId, p_amount_cents: 1_000_000, p_reason: 'project cancelled' });
  s.equal('the last credit takes whatever VAT remains', (await invoiceRow(s, s.idOf(cn2, 'credit_note')))?.tax_cents, -200_000);
  await s.mustRefuse('a fully credited invoice cannot be credited again', 'create_credit_note', { p_invoice_id: invoiceId, p_amount_cents: 100 }, /exceed|more than|remain|fully/i);

  // ── Hours become an invoice ────────────────────────────────────────────────
  // The project's customer is a PARTY (projects.partner_id) — that is what the hours invoice reads
  // since 20260919150000. The customer the quotes went to is already in the register: find them.
  // A quote's customer is an address, not yet a party — the register takes a lead, and the lead gets its partner.
  const asLead = await s.must('the customer is a lead', 'add_lead', { email, name: `Battery Kund ${s.tag}`, source: 'manual' });
  const ensured = await s.must('…and the lead gets its party', 'ensure_lead_partner', { p_lead_id: s.idOf(asLead, 'lead') });
  const partnerId = String(ensured.partner_id ?? (await s.one<{ id: string }>('select partner_id as id from leads where id = $1', [s.idOf(asLead, 'lead')]))?.id ?? '');
  s.check('…with an id to put on the project', /^[0-9a-f-]{36}$/.test(partnerId), JSON.stringify(ensured).slice(0, 300));
  const project = await s.must('a billable project at 1 200 kr/h exists', 'manage_project', {
    action: 'create', name: `Battery project ${s.tag}`, client_name: `Battery Kund ${s.tag}`, partner_id: partnerId, hourly_rate_cents: 120_000, is_billable: true, budget_hours: 40,
  });
  const projectId = s.idOf(project, 'project');
  await s.must('a task is defined', 'manage_project_task', { action: 'create', project_id: projectId, title: `Battery task ${s.tag}` });
  const today = new Date().toISOString().slice(0, 10);
  const consultant = await s.must('a consultant is on the payroll', 'manage_employee', { action: 'create', name: `Battery Konsult ${s.tag}`, email: `konsult-${s.tag}@example.test` });
  const employeeId = s.idOf(consultant, 'employee');
  await s.must('five billable hours are logged', 'log_time', { action: 'create', project_id: projectId, entry_date: today, hours: 5, description: 'Workshop', is_billable: true, employee_id: employeeId });
  await s.must('three billable hours are logged', 'log_time', { action: 'create', project_id: projectId, entry_date: today, hours: 3, description: 'Follow-up', is_billable: true, employee_id: employeeId });
  await s.must('two internal hours are logged', 'log_time', { action: 'create', project_id: projectId, entry_date: today, hours: 2, description: 'Internal', is_billable: false, employee_id: employeeId });
  const hours = await s.must('the hours are invoiced', 'invoice_from_timesheets', { project_id: projectId, period: 'custom', start_date: today, end_date: today });
  const hoursInvoiceId = String(((hours.invoices ?? []) as Array<{ invoice_id: string }>)[0]?.invoice_id ?? '');
  const hoursInvoice = await invoiceRow(s, hoursInvoiceId);
  s.equal('eight billable hours at 1 200 kr are billed', hoursInvoice?.subtotal_cents, 960_000);
  s.equal('the hours invoice totals 12 000 kr incl. VAT', hoursInvoice?.total_cents, 1_200_000);
  s.equal('the hours invoice is a draft', hoursInvoice?.status, 'draft');
  const entries = await s.one<{ invoiced: string; open: string }>(
    `select count(*) filter (where is_invoiced) as invoiced, count(*) filter (where not is_invoiced) as open from time_entries where project_id = $1`, [projectId]);
  s.equal('the two billable entries are marked invoiced', entries?.invoiced, 2);
  s.equal('the internal entry is left alone', entries?.open, 1);
  await s.mustRefuse('the same hours cannot be invoiced twice', 'invoice_from_timesheets',
    { project_id: projectId, period: 'custom', start_date: today, end_date: today }, /no billable|uninvoiced/i);
  s.check('the hours invoice knows who the customer is',
    hoursInvoice?.partner_id === partnerId && hoursInvoice?.customer_email === email,
    `partner_id ${hoursInvoice?.partner_id} (project's ${partnerId}), customer_email ${hoursInvoice?.customer_email}`);

  const reduced = await s.must('a second project exists', 'manage_project', {
    action: 'create', name: `Battery course ${s.tag}`, client_name: `Battery Kund ${s.tag}`, hourly_rate_cents: 100_000, is_billable: true,
  });
  const reducedId = s.idOf(reduced, 'project');
  await s.must('one hour is logged on it', 'log_time', { action: 'create', project_id: reducedId, entry_date: today, hours: 1, description: 'Course', is_billable: true, employee_id: employeeId });
  const reducedRun = await s.must('it is invoiced at 6 % VAT', 'invoice_from_timesheets',
    { project_id: reducedId, period: 'custom', start_date: today, end_date: today, tax_rate: 0.06 });
  // FINDING 2026-09-19: invoice_from_timesheets declares tax_rate; the handler never passes it and
  // bulk_invoice_from_timesheets hardcodes v_tax_rate := 0.25.
  s.equal('the tax_rate the skill accepts is the one applied', (await invoiceRow(s,
    String(((reducedRun.invoices ?? []) as Array<{ invoice_id: string }>)[0]?.invoice_id ?? '')))?.tax_cents, 6_000);

  // ── Overdue and dunning ────────────────────────────────────────────────────
  const tenDaysAgo = new Date(Date.now() - 10 * 86_400_000).toISOString().slice(0, 10);
  const late1 = await s.must('an invoice due ten days ago exists', 'manage_invoice', {
    action: 'create', customer_name: `Battery Sen ${s.tag}`, customer_email: `sen-${s.tag}@example.test`, due_date: tenDaysAgo,
    line_items: [{ description: 'Retainer', qty: 1, unit_price_cents: 200_000 }], tax_rate: 0.25,
  });
  const lateId = s.idOf(late1, 'invoice');
  s.equal('the invoice totals 2 500 kr', (await invoiceRow(s, lateId))?.total_cents, 250_000);
  await s.must('the late invoice is issued', 'manage_invoice', { action: 'send', invoice_id: lateId });
  // FINDING 2026-12-17: the admin asks for the aging report with p_as_of null. DEFAULT CURRENT_DATE answers an
  // argument that is left out, not a null: every invoice was counted against no day, all age buckets read 0 and
  // the report said "As of —", beside a right total.
  type Aging = { as_of?: string | null; customers?: Array<{ customer_email: string; overdue_1_30_cents: number; total_outstanding_cents: number }> };
  for (const [how, args] of [['with no date', {}], ['with a null date, as the admin sent it', { p_as_of: null }]] as const) {
    const aging = await s.must(`the aging report is asked ${how}`, 'ar_aging_report', args) as Aging;
    const mine = (aging.customers ?? []).find((c) => c.customer_email === `sen-${s.tag}@example.test`);
    s.check(`${how}: it says which day it counted on`, /^\d{4}-\d{2}-\d{2}$/.test(String(aging.as_of ?? '')), `as_of ${JSON.stringify(aging.as_of)}`);
    s.equal(`${how}: an invoice due ten days ago is 1-30 days overdue`, mine?.overdue_1_30_cents, 250_000);
  }
  const draftLate = await s.must('a DRAFT due ten days ago exists too', 'manage_invoice', {
    action: 'create', customer_name: `Battery Utkast ${s.tag}`, due_date: tenDaysAgo, line_items: [{ description: 'Never issued', qty: 1, unit_price_cents: 100_000 }],
  });
  const overdue = await s.must('the overdue check runs', 'invoice_overdue_check', {});
  const flaggedIds = ((overdue.invoices ?? []) as Array<{ id: string }>).map((r) => r.id);
  // The listing is capped and oldest-due first: on a long-lived database the
  // newest past-due invoice can fall outside it. Then the answer must SAY so —
  // an honest cap is reported, a silent one is not.
  const listed = flaggedIds.includes(lateId);
  const truncated = overdue.truncated === true && Number(overdue.overdue_count) > flaggedIds.length;
  s.check('the issued, unpaid, past-due invoice is reported', listed || truncated,
    listed ? undefined : `not listed; overdue_count=${overdue.overdue_count} listed=${flaggedIds.length} truncated=${overdue.truncated}`);
  if (!listed) s.check('a capped listing says it is capped', truncated, JSON.stringify({ overdue_count: overdue.overdue_count, listed: overdue.listed, truncated: overdue.truncated }));
  s.check('a draft is never overdue', !flaggedIds.includes(s.idOf(draftLate, 'invoice')));
  s.equal('the invoice is flagged overdue', (await invoiceRow(s, lateId))?.status, 'overdue');

  // FINDING 2026-12-17: an invoice with no agreement was never reminded by itself. The sweep that would do it wrote a
  // reminder for EVERY overdue invoice EVERY day it ran, so nothing could schedule it; the agreements' rule is now every invoice's.
  type Due = { invoice_number: string; offset_days: number; days_from_due: number; recipient: string };
  type Held = { invoice_number: string; why: string };
  const lateMail = `sen-${s.tag}@example.test`;
  const lateNumber = String((await invoiceRow(s, lateId))?.invoice_number);
  const remindersNow = async () => {
    const a = await s.must('which reminders are due', 'send_dunning_reminders', { dry_run: true });
    return { due: ((a.due ?? []) as Due[]).find((d) => d.invoice_number === lateNumber), held: (a.held ?? []) as Held[], off: a.switched_off === true };
  };
  const neverMailed = await s.must('an invoice issued without a mail to the customer', 'manage_invoice', {
    action: 'create', customer_name: `Battery Tyst ${s.tag}`, customer_email: `tyst-${s.tag}@example.test`, due_date: tenDaysAgo,
    line_items: [{ description: 'Handed over on paper', qty: 1, unit_price_cents: 100_000 }],
  });
  const quietId = s.idOf(neverMailed, 'invoice');
  await s.must('…is issued', 'manage_invoice', { action: 'send', invoice_id: quietId, email: false });
  await s.sql('update invoices set due_date = public.platform_today() - 7 where id = any($1::uuid[])', [[lateId, quietId]]);
  const day7 = await remindersNow();
  s.equal('seven days after the due date an invoice with no agreement is due for its first reminder',
    `${day7.due?.offset_days}/${day7.due?.days_from_due}/${day7.due?.recipient}`, `7/7/${lateMail}`);
  const quietNumber = String((await invoiceRow(s, quietId))?.invoice_number);
  s.equal('an invoice the customer was never e-mailed is held back, and says why', day7.held.find((h) => h.invoice_number === quietNumber)?.why, 'never_mailed');
  const agreements = await s.must('the agreements\' sweep is asked', 'send_contract_invoice_reminders', { dry_run: true });
  s.check('and does not take an invoice that has no agreement', !((agreements.due ?? []) as Due[]).some((d) => d.invoice_number === lateNumber), JSON.stringify(agreements.due));

  // The morning run is the automation's, through the dispatcher: a scheduled tick with nobody to approve anything.
  const morning = await s.one<{ enabled: boolean }>(`select enabled from agent_automations where name = 'Payment reminders on invoices'`);
  s.check('an automation runs the reminders every morning', morning?.enabled === true, JSON.stringify(morning ?? 'no such automation'));
  await s.sql(`update agent_automations set next_run_at = now() - interval '1 minute' where name = 'Payment reminders on invoices'`);
  const tick = await s.pulse('automation-dispatcher', async () => ((await s.mail(lateMail, lateNumber))?.count ?? 0) >= 2);
  const reminder = await s.mail(lateMail, lateNumber);
  s.check('the customer is reminded by the morning run, with the reminder mail and the link to the invoice',
    reminder?.count === 2 && /^(Reminder|Påminnelse)/.test(reminder.subject) && reminder.links.some((l) => /\/invoice\/[A-Za-z0-9]+/.test(l)),
    `${reminder?.count} mails, last "${reminder?.subject}"; the tick answered ${tick}`);
  s.equal('the ledger says it went, on an invoice with no agreement',
    (await s.one<{ st: string }>(`select string_agg(offset_days || ':' || status || ':' || coalesce(contract_id::text, 'none'), ',') as st from contract_invoice_reminders where invoice_id = $1`, [lateId]))?.st, '7:sent:none');
  s.equal('nothing is waiting for an approval', Number((await s.one<{ n: string }>(
    `select count(*) as n from agent_activity where skill_name = 'send_dunning_reminders' and status = 'pending_approval' and created_at > now() - interval '10 minutes'`))?.n ?? 0), 0);
  type Sent = { invoice_number: string; sent: boolean };
  const again = await s.must('a second run the same morning', 'send_dunning_reminders', {});
  s.check('reminds nobody twice', !((again.results ?? []) as Sent[]).some((x) => x.invoice_number === lateNumber) && (await s.mail(lateMail, lateNumber))?.count === 2, JSON.stringify(again.results));

  await s.sql('update invoices set due_date = public.platform_today() - 14 where id = $1', [lateId]);
  s.check('the next day of the plan waits: nobody is reminded twice within two days', !(await remindersNow()).due, JSON.stringify((await remindersNow()).due));
  await s.sql(`update audit_logs set created_at = now() - interval '3 days' where entity_type = 'invoice' and entity_id::text = $1 and action = 'invoice.reminder_sent'`, [lateId]);
  s.equal('then the second reminder is due', (await remindersNow()).due?.offset_days, 14);
  await s.sql('update invoices set due_date = public.platform_today() - 60 where id = $1', [lateId]);
  s.check('a day that passed long ago is never reminded in hindsight', !(await remindersNow()).due, JSON.stringify((await remindersNow()).due));
  await s.sql('update invoices set due_date = public.platform_today() - 14 where id = $1', [lateId]);

  // The plan is the business's own, and a person's to change.
  // A refusal is not a failure ({status:'refused', code}, no error): judged by its code.
  const agentWrite = await s.skill('manage_site_settings', { action: 'update', key: 'invoice_reminders', value: { enabled: false } });
  s.check('an agent on the gateway cannot change who is reminded: the plan is a person\'s', JSON.stringify(agentWrite.raw).includes('PERSON_REQUIRED'), JSON.stringify(agentWrite.raw).slice(0, 200));
  s.check('and nothing was stored', !(await s.one(`select 1 as x from site_settings where key = 'invoice_reminders'`)));
  await s.sql(`insert into site_settings (key, value) values ('invoice_reminders', '{"enabled": true, "days": [12, 20]}'::jsonb) on conflict (key) do update set value = excluded.value`);
  // 14 days late: day 12 of this plan came two days ago, inside the three days a missed morning is made up for.
  s.equal('the business\'s own days: twelve days after', (await remindersNow()).due?.offset_days, 12);
  await s.sql(`update site_settings set value = '{"enabled": false, "days": [12, 20]}'::jsonb where key = 'invoice_reminders'`);
  const off = await remindersNow();
  s.check('switched off, nobody is reminded, and the answer says so', !off.due && off.off, JSON.stringify(off));
  await s.sql(`delete from site_settings where key = 'invoice_reminders'`);
  s.equal('with nothing stored the plan is 7 and 14 days after the due date', (await remindersNow()).due?.offset_days, 14);
  await s.sql('update invoices set due_date = $2 where id = any($1::uuid[])', [[lateId, quietId], tenDaysAgo]);
  await s.must('the invoice nobody was mailed is cancelled', 'manage_invoice', { action: 'cancel', invoice_id: quietId, reason: 'battery: handed over on paper, settled outside' });

  // FINDING 2026-09-19: cancelling an issued invoice leaves its invoice_issued entry standing —
  // receivable, revenue and output VAT for an invoice that no longer exists.
  await s.must('the unpaid overdue invoice is cancelled', 'manage_invoice', { action: 'cancel', invoice_id: lateId, reason: 'battery: customer gone' });
  s.equal('a cancelled invoice leaves no receivable in the books', (await ledger(s, lateId, null)).ar, 0);
  await s.mustRefuse('a cancelled invoice takes no payment', 'record_invoice_payment', { p_invoice_id: lateId, p_amount_cents: 100, p_reference: `gone-${s.tag}` }, /cancelled/i);

  s.skip('Pay now through Stripe Checkout', 'needs Stripe — payments are recorded through record_invoice_payment, the RPC the webhook calls');
  s.skip('bank-file reconciliation matches the payment', 'covered by record-to-report');
}

/** What the mail rail holds for a recipient (locally the provider is simulated, the row is real). */
async function mailsTo(s: Scenario, recipient: string): Promise<number> {
  return Number((await s.one<{ n: string }>(`select count(*) as n from outbound_communications where channel = 'email' and recipient = $1`, [recipient]))?.n ?? 0);
}

interface QuoteRow { status: string; subtotal_cents: number; tax_cents: number; total_cents: number; sent_at: Date | null; invoice_id: string | null }
async function quoteRow(s: Scenario, id: string): Promise<QuoteRow | undefined> {
  return s.one<QuoteRow>('select status, subtotal_cents, tax_cents, total_cents, sent_at, invoice_id from quotes where id = $1', [id]);
}

interface InvoiceRow {
  status: string; invoice_number: string; subtotal_cents: number; tax_cents: number; total_cents: number; paid_amount_cents: string;
  sent_at: Date | null; paid_at: Date | null; customer_email: string | null; partner_id: string | null; company_id: string | null;
}
async function invoiceRow(s: Scenario, id: string): Promise<InvoiceRow | undefined> {
  if (!id) return undefined;
  return s.one<InvoiceRow>(
    `select status::text, invoice_number, subtotal_cents, tax_cents, total_cents, coalesce(paid_amount_cents, 0) as paid_amount_cents,
            sent_at, paid_at, customer_email, partner_id, company_id from invoices where id = $1`, [id]);
}

/** Net movement (debit − credit) per role over the entries of one invoice; `source` null = all of them. */
async function ledger(s: Scenario, invoiceId: string, source: string | null): Promise<{ ar: number; revenue: number; vat: number; bank: number }> {
  const row = await s.one<{ ar: string; revenue: string; vat: string; bank: string }>(
    `select coalesce(sum(l.debit_cents - l.credit_cents) filter (where l.account_code = public.account_for('accounts_receivable')), 0) as ar,
            coalesce(sum(l.debit_cents - l.credit_cents) filter (where l.account_code = public.account_for('sales_revenue')), 0) as revenue,
            coalesce(sum(l.debit_cents - l.credit_cents) filter (where l.account_code = public.account_for('vat_output')), 0) as vat,
            coalesce(sum(l.debit_cents - l.credit_cents) filter (where l.account_code = public.account_for('bank')), 0) as bank
       from journal_entries e join journal_entry_lines l on l.journal_entry_id = e.id
      where e.invoice_id = $1 and ($2::text is null or e.source = $2)`, [invoiceId, source]);
  return { ar: Number(row?.ar ?? 0), revenue: Number(row?.revenue ?? 0), vat: Number(row?.vat ?? 0), bank: Number(row?.bank ?? 0) };
}

export default { process: 'quote-to-cash', run } satisfies ScenarioModule;
