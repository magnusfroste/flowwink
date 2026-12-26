/**
 * The staff's path — a process done by hand in the admin, in a real browser.
 *
 * The process battery runs every business process through skills, as an agent
 * works; the customer path opens what the customer is mailed. Neither is the
 * PERSON at the business, who does the same process with a mouse: a dialog, a
 * form, a Save, a Send. The first run by hand (2026-11-17) numbered a quote
 * QUO-0001 on an instance whose series stood at 33 (the admin and the skills
 * each kept their own count), drew the line description as a 25 px box, and
 * offered no way to write the title, the introduction or the terms the
 * customer's page shows — only an agent could.
 *
 * A step signs in as an admin, does the step with clicks and typing, and then
 * reads what the click did: the row, the mail, the page the customer opens.
 *
 * Local stacks only (assertLocal). Every row is scoped to one run id.
 *
 *   npm run qa:staff-path             # against the local stack
 *   npm run qa:staff-path -- --headed # watch it
 *
 * Exit 0 = every step passed, 1 = a step failed, 2 = the tool could not run.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core';
import { assertLocal, createFixtureUser, deleteFixtureUser, storageKeyFor, type FixtureUser, type StackConfig } from '../view-sweep/fixtures';
import { readStackConfig, freePort, startVite } from '../view-sweep/stack';
import { Scenario, connect } from '../process-battery/lib';

const REPO_ROOT = resolve(import.meta.dirname, '../..');
const OUT_DIR = join(REPO_ROOT, '.staff-path');
const headed = process.argv.includes('--headed');
const baseUrlArg = process.argv.find((a) => a.startsWith('--base-url='))?.split('=')[1];

interface StepResult { step: string; verdict: 'pass' | 'fail'; checks: Array<{ name: string; ok: boolean; detail?: string }> }

class Step {
  readonly checks: StepResult['checks'] = [];
  constructor(readonly name: string) {}
  check(name: string, ok: boolean, detail?: string): boolean {
    this.checks.push({ name, ok, detail: ok ? undefined : detail });
    return ok;
  }
  result(): StepResult {
    return { step: this.name, verdict: this.checks.length > 0 && this.checks.every((c) => c.ok) ? 'pass' : 'fail', checks: this.checks };
  }
}

async function snap(page: Page, name: string): Promise<void> {
  mkdirSync(OUT_DIR, { recursive: true });
  await page.screenshot({ path: join(OUT_DIR, `${name}.png`) }).catch(() => {});
}

/** A browser signed in as the given user, as the app would have signed them in itself. */
async function signedIn(browser: Browser, cfg: StackConfig, user: FixtureUser): Promise<BrowserContext> {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en-US' });
  await ctx.addInitScript(
    ([key, value]) => { try { if (!window.localStorage.getItem(key)) window.localStorage.setItem(key, value); } catch { /* opaque origin */ } },
    [storageKeyFor(cfg.supabaseUrl), JSON.stringify(user.session)] as const,
  );
  return ctx;
}

/** Poll the database for what a click should have written. */
async function until<T>(read: () => Promise<T | null | undefined>, ok: (v: T) => boolean, tries = 40): Promise<T | null> {
  for (let i = 0; i < tries; i++) {
    const v = await read();
    if (v != null && ok(v)) return v;
    await new Promise((r) => setTimeout(r, 500));
  }
  return null;
}

/** The mail a click sent: the page shows "sent" a moment before the mail is in the rail. */
async function mailTo(s: Scenario, recipient: string): Promise<Awaited<ReturnType<Scenario['mail']>>> {
  for (let i = 0; i < 40; i++) {
    const mail = await s.mail(recipient);
    if (mail) return mail;
    await new Promise((r) => setTimeout(r, 500));
  }
  return undefined;
}

// ── the steps ───────────────────────────────────────────────────────────────

/** A person writes a quote for a lead, sends it, and the customer opens what was sent. */
async function quoteByHand(s: Scenario, browser: Browser, cfg: StackConfig, admin: FixtureUser, base: string): Promise<StepResult> {
  const step = new Step('quote: written and sent by hand in the admin');
  const email = `hand-quote-${s.tag}@example.test`;
  const name = `Handväg Offert ${s.tag}`;
  const lead = await s.skill('add_lead', { email, name, source: 'form' });
  if (!step.check('there is a lead to quote', lead.ok, lead.error)) return step.result();

  // An agent's quote first, so the hand-made one has a series to continue.
  const agentQuote = await s.skill('manage_quote', {
    action: 'create', customer_name: `Agent ${s.tag}`, customer_email: `agent-quote-${s.tag}@example.test`,
    items: [{ description: 'Agent line', quantity: 1, unit_price_cents: 10_000, tax_rate_pct: 25 }],
  });
  const agentNumber = String((await s.one<{ quote_number: string }>('select quote_number from quotes where id = $1', [s.idOf(agentQuote.data, 'quote')]))?.quote_number ?? '');
  if (!step.check('an agent has numbered a quote', agentQuote.ok && /^QUO-\d+$/.test(agentNumber), agentQuote.error || agentNumber)) return step.result();

  const ctx = await signedIn(browser, cfg, admin);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  try {
    await page.goto(`${base}/admin/quotes`, { waitUntil: 'domcontentloaded' });
    const newQuote = page.getByRole('button', { name: /new quote/i }).first();
    if (!step.check('the quotes page opens for the person', await newQuote.waitFor({ state: 'visible', timeout: 60_000 }).then(() => true, () => false), `no "New Quote" button; page errors: ${errors.join(' | ') || 'none'}`)) { await snap(page, 'quotes-not-rendered'); return step.result(); }
    await newQuote.click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('combobox').first().click();
    const option = page.getByRole('option', { name: new RegExp(name) }).first();
    if (!step.check('the lead can be picked as the customer', await option.waitFor({ state: 'visible', timeout: 10_000 }).then(() => true, () => false), `"${name}" is not among the leads offered`)) { await snap(page, 'quote-lead-missing'); return step.result(); }
    await option.click();
    await dialog.locator('input[type="date"]').fill(new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10));
    await dialog.getByRole('button', { name: /create draft/i }).click();

    const quote = await until(
      () => s.one<{ id: string; quote_number: string }>('select q.id, q.quote_number from quotes q join leads l on l.id = q.lead_id where l.email = $1', [email]),
      (q) => !!q.id,
    );
    if (!step.check('the draft is created', !!quote, 'no quote row for the lead after "Create Draft"')) { await snap(page, 'quote-not-created'); return step.result(); }
    // FINDING 2026-11-17: QUO-0001 on an instance whose series stood at 33.
    const next = `QUO-${String(Number(agentNumber.slice(4)) + 1).padStart(4, '0')}`;
    step.check('its number continues the series the agent\'s quote was in', quote!.quote_number === next, `the agent's quote is ${agentNumber}; the hand-made one is ${quote!.quote_number}, expected ${next}`);
    const dup = await s.one<{ n: number }>('select count(*)::int as n from quotes where quote_number = $1', [quote!.quote_number]);
    step.check('no other quote carries that number', dup?.n === 1, `${dup?.n} quotes are numbered ${quote!.quote_number}`);

    // Open it and write the offer.
    await page.getByRole('cell', { name: quote!.quote_number }).first().click();
    const title = page.locator('#quote-title');
    // FINDING 2026-11-17: no title, introduction or terms could be written by a person.
    if (!step.check('the person can say what the offer is', await title.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true, () => false), 'the quote editor has no title field')) { await snap(page, 'quote-editor'); return step.result(); }
    await title.fill(`Hand-made offer ${s.tag}`);
    await page.locator('#quote-intro').fill('As we agreed when we met.');
    const description = page.getByPlaceholder('Description').first();
    // FINDING 2026-11-17: the description was a 25 px box beside five other fields.
    const box = await description.boundingBox();
    step.check('the line description has room to be read', (box?.width ?? 0) >= 300, `the description field is ${Math.round(box?.width ?? 0)} px wide`);
    await description.fill('Design and build');
    await page.getByPlaceholder(/^Price/).first().fill('12000');
    await page.locator('#quote-terms').fill('Payment within thirty days of the invoice date.');
    await page.getByRole('button', { name: /save changes/i }).click();
    const saved = await until(
      () => s.one<{ title: string | null; terms_text: string | null; total_cents: number }>('select title, terms_text, total_cents from quotes where id = $1', [quote!.id]),
      (q) => q.total_cents === 1_500_000 && !!q.terms_text,
    );
    await snap(page, 'quote-written');
    if (!step.check('Save writes the offer: title, terms and 12 000 kr + 25 % VAT', !!saved && saved.title === `Hand-made offer ${s.tag}`, `the row reads ${JSON.stringify(await s.one('select title, terms_text, total_cents from quotes where id = $1', [quote!.id]))}`)) return step.result();

    await page.getByRole('button', { name: /send to customer/i }).click();
    const sent = await until(() => s.one<{ status: string }>('select status from quotes where id = $1', [quote!.id]), (q) => q.status === 'sent');
    await snap(page, 'quote-sent');
    if (!step.check('Send to Customer sends it', !!sent, `quotes.status is ${(await s.one<{ status: string }>('select status from quotes where id = $1', [quote!.id]))?.status}`)) return step.result();

    const mail = await mailTo(s, email);
    if (!step.check('the customer is mailed the quote', !!mail, `nothing in the mail rail for ${email}`)) return step.result();
    const link = mail!.links.find((l) => /\/quote\/[^/]+$/.test(new URL(l).pathname));
    if (!step.check('the mail carries the link to the quote', !!link, `links in the mail: ${JSON.stringify(mail!.links)}`)) return step.result();

    // What the person wrote is what the customer reads.
    const visitor = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    try {
      const customer = await visitor.newPage();
      const u = new URL(link!);
      await customer.goto(`${base}${u.pathname}${u.search}`, { waitUntil: 'domcontentloaded' });
      const reads = (text: string) => customer.getByText(text, { exact: false }).first().waitFor({ state: 'visible', timeout: 45_000 }).then(() => true, () => false);
      step.check('the customer reads the title the person wrote', await reads(`Hand-made offer ${s.tag}`), 'the title is not on the quote page');
      step.check('…and the terms', await reads('Payment within thirty days of the invoice date.'), 'the terms are not on the quote page');
      await customer.screenshot({ path: join(OUT_DIR, 'quote-as-customer.png'), fullPage: true }).catch(() => {});
    } finally {
      await visitor.close();
    }
    step.check('the admin raised no error', errors.length === 0, errors.join(' | '));
  } finally {
    await ctx.close();
  }
  return step.result();
}


/** A person invoices someone who is not a contact yet — without leaving the dialog. */
async function invoiceForNewCustomer(s: Scenario, browser: Browser, cfg: StackConfig, admin: FixtureUser, base: string): Promise<StepResult> {
  const step = new Step('invoice: for a customer who is not a contact yet');
  const email = `hand-new-customer-${s.tag}@example.test`;
  const name = `Handväg Nykund ${s.tag}`;
  const ctx = await signedIn(browser, cfg, admin);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  const row = () => s.one<{ id: string; customer_name: string | null; customer_email: string | null; leads: string }>(
    `select i.id, i.customer_name, i.customer_email, (select count(*) from leads where email = $1)::text as leads
       from invoices i join leads l on l.id = i.lead_id where l.email = $1 order by i.created_at desc limit 1`, [email]);
  try {
    await page.goto(`${base}/admin/invoices`, { waitUntil: 'domcontentloaded' });
    const newInvoice = page.getByRole('button', { name: /new invoice/i }).first();
    if (!step.check('the invoices page opens for the person', await newInvoice.waitFor({ state: 'visible', timeout: 60_000 }).then(() => true, () => false), `no "New Invoice" button; page errors: ${errors.join(' | ') || 'none'}`)) return step.result();
    await newInvoice.click();
    const dialog = page.getByRole('dialog');
    // FINDING 2026-11-19: the dialog offered existing contacts and nothing else.
    const toggle = dialog.getByTestId('customer-new-toggle');
    if (!step.check('the dialog offers a new customer', await toggle.waitFor({ state: 'visible', timeout: 10_000 }).then(() => true, () => false), 'no "New customer" in the New Invoice dialog')) { await snap(page, 'new-customer-missing'); return step.result(); }
    const create = dialog.getByRole('button', { name: /create draft/i });
    await toggle.click();
    step.check('a draft cannot be made for nobody', await create.isDisabled(), '"Create Draft" is enabled with no customer');
    await dialog.locator('#customer-name').fill(name);
    await dialog.locator('#customer-email').fill(email);
    await create.click();
    const born = await until(row, (r) => !!r.id);
    if (!step.check('the draft is created, and the customer with it', !!born, 'no invoice for the new customer after "Create Draft"')) { await snap(page, 'new-customer-not-created'); return step.result(); }
    step.check('the invoice carries the customer\'s name and e-mail', born!.customer_name === name && born!.customer_email === email, `customer_name "${born!.customer_name}", customer_email "${born!.customer_email}"`);

    // The same address again is the same contact, never a second one.
    await newInvoice.click();
    await dialog.getByTestId('customer-new-toggle').click();
    await dialog.locator('#customer-name').fill(name);
    await dialog.locator('#customer-email').fill(email.toUpperCase());
    await dialog.getByRole('button', { name: /create draft/i }).click();
    const twice = await until(
      () => s.one<{ invoices: string; leads: string }>(`select (select count(*) from invoices i join leads l on l.id = i.lead_id where l.email = $1)::text as invoices, (select count(*) from leads where email = $1)::text as leads`, [email]),
      (r) => r.invoices === '2');
    step.check('a second invoice to the same address uses the same contact', twice?.invoices === '2' && twice.leads === '1', JSON.stringify(twice ?? null));
    step.check('the page raised no error', errors.length === 0, errors.join(' | '));
  } finally {
    await ctx.close();
  }
  return step.result();
}

/** A person writes an invoice for a lead, sends it and registers the bank payment — all in the admin. */
async function invoiceByHand(s: Scenario, browser: Browser, cfg: StackConfig, admin: FixtureUser, base: string): Promise<StepResult> {
  const step = new Step('invoice: written, sent and paid by hand in the admin');
  const email = `hand-invoice-${s.tag}@example.test`;
  const name = `Handväg Faktura ${s.tag}`;
  const lead = await s.skill('add_lead', { email, name, source: 'form' });
  if (!step.check('there is a lead to invoice', lead.ok, lead.error)) return step.result();

  const ctx = await signedIn(browser, cfg, admin);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  // "Send invoice … to …?" is asked in the site's own dialog since #1250, not
  // the browser's: the person presses its Send. A native confirm left behind
  // anywhere is still accepted, so the step reads the product either way.
  page.on('dialog', (d) => { void d.accept(); });
  const row = () => s.one<{ id: string; invoice_number: string; status: string; due_date: string | null; issue_date: string | null; customer_name: string | null; customer_email: string | null; total_cents: number; paid_amount_cents: number | null }>(
    `select i.id, i.invoice_number, i.status::text as status, i.due_date::text as due_date, i.issue_date::text as issue_date, i.customer_name, i.customer_email, i.total_cents, i.paid_amount_cents
       from invoices i join leads l on l.id = i.lead_id where l.email = $1`, [email]);
  try {
    await page.goto(`${base}/admin/invoices`, { waitUntil: 'domcontentloaded' });
    const newInvoice = page.getByRole('button', { name: /new invoice/i }).first();
    if (!step.check('the invoices page opens for the person', await newInvoice.waitFor({ state: 'visible', timeout: 60_000 }).then(() => true, () => false), `no "New Invoice" button; page errors: ${errors.join(' | ') || 'none'}`)) { await snap(page, 'invoices-not-rendered'); return step.result(); }
    await newInvoice.click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('combobox').first().click();
    const option = page.getByRole('option', { name: new RegExp(name) }).first();
    if (!step.check('the lead can be picked as the customer', await option.waitFor({ state: 'visible', timeout: 10_000 }).then(() => true, () => false), `"${name}" is not among the leads offered`)) { await snap(page, 'invoice-lead-missing'); return step.result(); }
    await option.click();
    await dialog.getByRole('button', { name: /create draft/i }).click();

    const born = await until(row, (r) => !!r.id);
    if (!step.check('the draft is created', !!born, 'no invoice row for the lead after "Create Draft"')) { await snap(page, 'invoice-not-created'); return step.result(); }
    step.check('it is numbered in the yearly series', /^INV-\d{4}-\d{5}$/.test(born!.invoice_number), `the hand-made invoice is ${born!.invoice_number}`);
    // FINDING 2026-11-18: no due date (so never overdue, and no reminder ever), and no customer on the invoice itself.
    const expectDue = born!.issue_date ? new Date(new Date(`${born!.issue_date}T00:00:00Z`).getTime() + 30 * 86_400_000).toISOString().slice(0, 10) : '';
    step.check('it is born with a due date, thirty days out', born!.due_date === expectDue, `issue ${born!.issue_date}, due ${born!.due_date}`);
    step.check('…and carries the customer\'s own name and e-mail', born!.customer_name === name && born!.customer_email === email, `customer_name "${born!.customer_name}", customer_email "${born!.customer_email}"`);

    await page.getByRole('cell', { name: born!.invoice_number }).first().click();
    const description = page.getByPlaceholder('Description').first();
    if (!step.check('the invoice opens for editing', await description.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true, () => false), 'the invoice editor did not open')) { await snap(page, 'invoice-editor'); return step.result(); }
    await description.fill('Consulting day');
    await page.getByPlaceholder(/^Price/).first().fill('8000');
    await page.getByRole('button', { name: /save changes/i }).click();
    const saved = await until(row, (r) => r.total_cents === 1_000_000);
    await snap(page, 'invoice-written');
    if (!step.check('Save writes the line: 8 000 kr + 25 % VAT', !!saved, `invoices.total_cents is ${(await row())?.total_cents}`)) return step.result();

    await page.getByRole('button', { name: /^\s*send\s*$/i }).click();
    const ask = page.getByRole('alertdialog');
    const asked = await ask.waitFor({ state: 'visible', timeout: 10_000 }).then(() => true, () => false);
    step.check('Send asks before the customer is mailed, in the site\'s own dialog', asked, 'no confirmation dialog after Send');
    if (asked) await ask.getByRole('button', { name: /^\s*send\s*$/i }).click();
    const sent = await until(row, (r) => r.status === 'sent');
    await snap(page, 'invoice-sent');
    if (!step.check('Send issues it', !!sent, `invoices.status is ${(await row())?.status}`)) return step.result();
    const mail = await mailTo(s, email);
    if (!step.check('the customer is mailed the invoice', !!mail, `nothing in the mail rail for ${email}`)) return step.result();
    const link = mail!.links.find((l) => /\/invoice\/[^/]+$/.test(new URL(l).pathname));
    step.check('the mail carries the link to the invoice', !!link, `links in the mail: ${JSON.stringify(mail!.links)}`);

    if (link) {
      const visitor = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      try {
        const customer = await visitor.newPage();
        const u = new URL(link);
        await customer.goto(`${base}${u.pathname}${u.search}`, { waitUntil: 'domcontentloaded' });
        step.check('the customer reads their own name on the invoice', await customer.getByText(name, { exact: false }).first().waitFor({ state: 'visible', timeout: 45_000 }).then(() => true, () => false), `"${name}" is not on the invoice page`);
        await customer.screenshot({ path: join(OUT_DIR, 'invoice-as-customer.png'), fullPage: true }).catch(() => {});
      } finally {
        await visitor.close();
      }
    }

    // The money arrives at the bank; the person registers it.
    const record = page.getByRole('button', { name: /record payment/i }).first();
    if (!step.check('the person can register a payment', await record.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true, () => false), 'no "Record Payment" on a sent invoice')) { await snap(page, 'invoice-no-record-payment'); return step.result(); }
    await record.click();
    const pay = page.getByRole('dialog').last();
    await snap(page, 'invoice-record-payment');
    await pay.getByRole('button', { name: /record|save|register|confirm/i }).last().click();
    const paid = await until(row, (r) => r.status === 'paid');
    await snap(page, 'invoice-paid');
    step.check('registering the full amount settles the invoice', !!paid && Number(paid.paid_amount_cents) === 1_000_000, `status ${(await row())?.status}, paid ${(await row())?.paid_amount_cents}`);

    // And when an invoice is NOT paid: the page says how the customer is reminded, and the plan is the person's to change
    // (2026-12-17: an invoice with no agreement was never reminded by itself, and nothing said so).
    await page.goto(`${base}/admin/invoices?tab=aging`, { waitUntil: 'domcontentloaded' });
    const planCard = page.getByTestId('payment-reminders');
    if (step.check('the invoices page says how an unpaid invoice is reminded', await planCard.waitFor({ state: 'visible', timeout: 60_000 }).then(() => true, () => false),
      errors.join(' | ') || 'no "Payment reminders" under Aging Report')) {
      // Above the list of customers, which grows with the business: the plan is found without scrolling.
      const top = (await planCard.boundingBox())?.y ?? Infinity;
      step.check('the plan is at the top of the tab, before the list of customers', top < 400, `the card starts ${Math.round(top)} px down the page`);
      const words = page.getByTestId('payment-reminder-plan');
      step.check('with nothing set: 7 and 14 days after the due date', /7 and 14 days after the due date/.test(await words.innerText().catch(() => '')), await words.innerText().catch(() => 'nothing'));
      await planCard.getByLabel(/days after the due date/i).fill('10, 20');
      step.check('the plan is read back as it is typed', /10 and 20 days after the due date/.test(await words.innerText().catch(() => '')), await words.innerText().catch(() => 'nothing'));
      await snap(page, 'invoice-reminder-plan');
      await planCard.getByRole('button', { name: /^save$/i }).click();
      const stored = await until(() => s.one<{ v: { enabled?: boolean; days?: number[] } }>(`select value as v from site_settings where key = 'invoice_reminders'`), (r) => !!r.v);
      step.check('Save stores the switch and the days', stored?.v?.enabled === true && (stored.v.days ?? []).join(',') === '10,20', JSON.stringify(stored?.v ?? 'nothing stored'));
      await s.sql(`delete from site_settings where key = 'invoice_reminders'`);
    }
    // The report under it counts on a day (2026-12-17: it was asked with a null date, read "As of —", and every
    // age bucket was 0 beside a total of 110 298 kr).
    const asOf = (await page.getByTestId('aging-as-of').innerText({ timeout: 30_000 }).catch(() => 'no "As of" line')).trim();
    step.check('the aging report says which day it counts on', /\d/.test(asOf), asOf);
    const digits = (t: string) => Number(t.replace(/\D/g, '') || '0');
    const buckets = (await page.getByTestId('aging-bucket').allInnerTexts().catch(() => [])).map(digits);
    const total = digits(await page.getByTestId('aging-total').innerText().catch(() => ''));
    step.check('and what is outstanding is in an age bucket: the five add up to the total', buckets.length === 5 && buckets.reduce((a, b) => a + b, 0) === total,
      `buckets ${buckets.join(' + ')} against a total of ${total}`);
    await snap(page, 'invoice-aging-report');
    step.check('the admin raised no error', errors.length === 0, errors.join(' | '));
  } finally {
    await ctx.close();
  }
  return step.result();
}

/** A person enters a contact, lands on it, and opens a deal from there. */
async function contactToDeal(s: Scenario, browser: Browser, cfg: StackConfig, admin: FixtureUser, base: string): Promise<StepResult> {
  const step = new Step('contact: entered by hand and turned into a deal');
  const email = `hand-contact-${s.tag}@example.test`;
  const name = `Handväg Kontakt ${s.tag}`;
  const ctx = await signedIn(browser, cfg, admin);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  const lead = () => s.one<{ id: string; status: string; source: string | null }>('select id, status::text as status, source from leads where email = $1', [email]);
  try {
    await page.goto(`${base}/admin/contacts`, { waitUntil: 'domcontentloaded' });
    const newContact = page.getByRole('button', { name: /new contact/i }).first();
    if (!step.check('the contacts page opens for the person', await newContact.waitFor({ state: 'visible', timeout: 60_000 }).then(() => true, () => false), `no "New Contact" button; page errors: ${errors.join(' | ') || 'none'}`)) { await snap(page, 'contacts-not-rendered'); return step.result(); }
    await newContact.click();
    await page.locator('#email').fill(email);
    await page.locator('#name').fill(name);
    await page.getByRole('button', { name: /create contact/i }).click();
    const made = await until(lead, (l) => !!l.id);
    if (!step.check('the contact is created', !!made && made.status === 'lead', `leads row: ${JSON.stringify(await lead())}`)) { await snap(page, 'contact-not-created'); return step.result(); }
    // FINDING 2026-11-18: the pipeline is ordered by score, so the new contact (score 0)
    // was the last card of 114 — created, and nowhere to be seen.
    const landed = await page.waitForURL(new RegExp(`/admin/contacts/${made!.id}$`), { timeout: 15_000 }).then(() => true, () => false);
    step.check('the person lands on the contact they made', landed && await page.getByText(name, { exact: false }).first().waitFor({ state: 'visible', timeout: 20_000 }).then(() => true, () => false), `the page is ${page.url()}`);
    await snap(page, 'contact-made');

    await page.getByRole('button', { name: /^create deal$/i }).first().click();
    const dealDialog = page.getByTestId('deal-dialog');
    if (!step.check('a deal can be opened from the contact', await dealDialog.waitFor({ state: 'visible', timeout: 10_000 }).then(() => true, () => false), 'the deal dialog did not open')) { await snap(page, 'deal-dialog-missing'); return step.result(); }
    // The dialog opens on what is being sold; a deal that is only a figure is one click away.
    await dealDialog.getByRole('button', { name: /only an estimated value/i }).click();
    await dealDialog.locator('#deal-estimate').fill('25000');
    await dealDialog.getByRole('button', { name: /create deal/i }).click();
    const deal = await until(
      () => s.one<{ value_cents: number; stage: string }>('select d.value_cents::float8 as value_cents, d.stage::text as stage from deals d where d.lead_id = $1', [made!.id]),
      (d) => d.value_cents > 0,
    );
    await snap(page, 'deal-made');
    step.check('the deal carries what the person typed: 25 000 kr', deal?.value_cents === 2_500_000, `deals row: ${JSON.stringify(deal)}`);
    // FINDING 2026-12-16: a deal made by hand was born in Proposal, the column a sent quote moves a deal to.
    step.check('a new deal starts in the board\'s first column', deal?.stage === 'lead', `stage: ${deal?.stage}`);
    const moved = await until(lead, (l) => l.status === 'opportunity');
    step.check('the contact becomes an opportunity', !!moved, `leads.status is ${(await lead())?.status}`);
    step.check('the admin raised no error', errors.length === 0, errors.join(' | '));
  } finally {
    await ctx.close();
  }
  return step.result();
}

/**
 * A person prices a deal as it is sold: a service by the month, a one-off fee, a term.
 * FINDING 2026-12-16: the dialog asked for "Value" and nothing else. 24 000 kr a month
 * was typed as 24 000, the board showed twelve times that, and the months were first
 * asked for on the quote. There were two dialogs, one on the contact and one here.
 */
async function dealByHand(s: Scenario, browser: Browser, cfg: StackConfig, admin: FixtureUser, base: string): Promise<StepResult> {
  const step = new Step('deal: a monthly service, a one-off fee and a term, priced in the dialog');
  const email = `hand-deal-${s.tag}@example.test`;
  const name = `Handväg Affär ${s.tag}`;
  const productName = `Fibre hand ${s.tag}`;
  const made = await s.skill('manage_product', { action: 'create', name: productName, price_cents: 2_400_000, type: 'recurring' });
  if (!step.check('there is a service sold at 24 000 kr a month', made.ok, made.error)) return step.result();
  const productId = s.idOf(made.data, 'product');
  await s.sql('update products set default_term_months = 36 where id = $1', [productId]);
  const ctx = await signedIn(browser, cfg, admin);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  type Row = { id: string; value_cents: number; term_months: number | null; value_source: string; product_id: string | null; lines: Array<{ description: string; unit_price_cents: number; recurrence?: string }>; leads: string };
  const row = () => s.one<Row>(
    `select d.id, d.value_cents::float8 as value_cents, d.term_months, d.value_source, d.product_id, d.line_items as lines,
            (select count(*) from leads where email = $1)::text as leads
       from deals d join leads l on l.id = d.lead_id where l.email = $1 order by d.created_at desc limit 1`, [email]);
  const squeezed = (text: string) => text.replace(/[\u00a0\u202f\s]/g, '');
  try {
    await page.goto(`${base}/admin/deals`, { waitUntil: 'domcontentloaded' });
    const newDeal = page.getByRole('button', { name: /new deal/i }).first();
    if (!step.check('the deals page opens for the person', await newDeal.waitFor({ state: 'visible', timeout: 60_000 }).then(() => true, () => false), `no "New Deal" button; page errors: ${errors.join(' | ') || 'none'}`)) { await snap(page, 'deals-not-open'); return step.result(); }
    await newDeal.click();
    const dialog = page.getByTestId('deal-dialog');
    if (!step.check('the deal dialog opens', await dialog.waitFor({ state: 'visible', timeout: 10_000 }).then(() => true, () => false), 'no deal dialog')) { await snap(page, 'deal-dialog-missing'); return step.result(); }
    // The customer is chosen or made in place, as on a quote and an invoice.
    await dialog.getByTestId('customer-new-toggle').click();
    await dialog.locator('#customer-name').fill(name);
    await dialog.locator('#customer-email').fill(email);

    await dialog.getByTestId('deal-line-product').first().click();
    await page.getByRole('option', { name: new RegExp(productName) }).click();
    step.check('the price says it is per month', await dialog.getByText('Price per month', { exact: true }).first().waitFor({ state: 'visible', timeout: 5_000 }).then(() => true, () => false), 'no "Price per month" label after choosing a monthly service');
    const term = dialog.getByTestId('deal-term');
    step.check('the contract term is asked for, starting at the service\'s usual 36 months', await term.waitFor({ state: 'visible', timeout: 5_000 }).then(() => term.inputValue(), () => '') === '36', `term field: "${await term.inputValue().catch(() => 'absent')}"`);
    const first = squeezed(await dialog.getByTestId('deal-calculation').innerText());
    step.check('the dialog shows what 24 000 a month for 36 months comes to', /24[.,]?000\D*permonth×36months=\D*864[.,]?000/.test(first) && /288[.,]?000\D*peryear/.test(first), first);

    await dialog.getByTestId('deal-add-line').click();
    await dialog.getByTestId('deal-line-description').last().fill('Installation');
    await dialog.getByTestId('deal-line-price').nth(1).fill('5000');
    const both = squeezed(await dialog.getByTestId('deal-calculation').innerText());
    step.check('a one-off fee is added to the order value, not to the month', /5[.,]?000\D*once/.test(both) && /Ordervalue\D*869[.,]?000/.test(both) && /288[.,]?000\D*peryear/.test(both), both);
    await snap(page, 'deal-dialog');

    await dialog.getByTestId('deal-save').click();
    const born = await until(row, (r) => !!r.id);
    if (!step.check('the deal is created, and the customer with it', !!born && born.leads === '1', `deals row: ${JSON.stringify(born ?? null)}`)) { await snap(page, 'deal-not-created'); return step.result(); }
    step.check('the row carries both lines, the term and the order value: 24 000 × 36 + 5 000',
      born!.value_cents === 86_900_000 && born!.term_months === 36 && born!.value_source === 'estimate' && born!.product_id === productId
        && born!.lines.map((l) => `${l.description}=${l.unit_price_cents}/${l.recurrence ?? 'one_time'}`).join('; ') === `${productName}=2400000/month; Installation=500000/one_time`,
      JSON.stringify(born));

    await page.goto(`${base}/admin/deals/${born!.id}`, { waitUntil: 'domcontentloaded' });
    const card = page.getByTestId('deal-value');
    if (!step.check('the deal page shows what is being sold', await card.waitFor({ state: 'visible', timeout: 60_000 }).then(() => true, () => false), errors.join(' | ') || 'no "What is being sold" on the deal')) { await snap(page, 'deal-page-missing'); return step.result(); }
    const shown = squeezed(await card.innerText());
    step.check('with the lines, the term, the calculation and that it is an estimate',
      shown.includes(squeezed(productName)) && shown.includes('Installation') && /Contractterm:36months/.test(shown) && /Ordervalue\D*869[.,]?000/.test(shown) && /Estimate/.test(shown), shown);
    const header = squeezed(await page.getByTestId('deal-header-value').innerText().catch(() => ''));
    step.check('the amount at the top says what it is', /869[.,]?000\D*ordervalue/.test(header) && /24[.,]?000\D*\/mo/.test(header) && /36months/.test(header), header);
    await page.screenshot({ path: join(OUT_DIR, 'deal-page.png'), fullPage: true }).catch(() => {});

    // The same dialog changes the deal.
    await page.getByTestId('deal-edit').click();
    const edit = page.getByTestId('deal-dialog');
    const editTerm = edit.getByTestId('deal-term');
    if (!step.check('Edit opens the same dialog with the deal in it', await editTerm.waitFor({ state: 'visible', timeout: 10_000 }).then(() => editTerm.inputValue(), () => '') === '36' && await edit.getByTestId('deal-line').count() === 2, `term "${await editTerm.inputValue().catch(() => 'absent')}", ${await edit.getByTestId('deal-line').count()} lines`)) { await snap(page, 'deal-edit'); return step.result(); }
    await editTerm.fill('24');
    await snap(page, 'deal-edit');
    await edit.getByTestId('deal-save').click();
    const changed = await until(row, (r) => r.term_months === 24);
    step.check('24 months instead: the order value follows, 24 000 × 24 + 5 000', changed?.value_cents === 58_100_000 && changed.lines.length === 2, JSON.stringify(changed ?? await row()));

    // The board says what the figure is.
    await page.goto(`${base}/admin/deals`, { waitUntil: 'domcontentloaded' });
    const mine = page.locator('a, div').filter({ hasText: name }).filter({ hasText: /\/mo/ }).last();
    const onBoard = await mine.waitFor({ state: 'visible', timeout: 30_000 }).then(() => mine.innerText(), () => '');
    step.check('the card on the board carries the price per month and the term', /24[.,]?000\D*\/mo/.test(squeezed(onBoard)) && /24months/.test(squeezed(onBoard)), squeezed(onBoard).slice(0, 300));
    await snap(page, 'deal-board');
    step.check('the admin raised no error', errors.length === 0, errors.join(' | '));
  } finally {
    await ctx.close();
  }
  return step.result();
}

/** A person opens a case for a customer, notes something for the team, and answers the customer. */
async function ticketByHand(s: Scenario, browser: Browser, cfg: StackConfig, admin: FixtureUser, base: string): Promise<StepResult> {
  const step = new Step('case: opened, noted and answered by hand in the admin');
  const email = `hand-case-${s.tag}@example.test`;
  const subject = `Handväg ärende ${s.tag}`;
  const ctx = await signedIn(browser, cfg, admin);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  const ticket = () => s.one<{ id: string; ticket_number: string }>('select id, ticket_number from tickets where contact_email = $1', [email]);
  const mails = async () => (await s.sql<{ subject: string | null; body_html: string | null }>(
    `select subject, body_html from outbound_communications where channel = 'email' and lower(recipient) like '%' || lower($1) || '%' order by created_at`, [email]));
  try {
    await page.goto(`${base}/admin/tickets`, { waitUntil: 'domcontentloaded' });
    const newTicket = page.getByRole('button', { name: /new ticket/i }).first();
    if (!step.check('the tickets page opens for the person', await newTicket.waitFor({ state: 'visible', timeout: 60_000 }).then(() => true, () => false), `no "New Ticket" button; page errors: ${errors.join(' | ') || 'none'}`)) { await snap(page, 'tickets-not-rendered'); return step.result(); }
    await newTicket.click();
    await page.locator('#subject').fill(subject);
    await page.locator('#description').fill('The invoice PDF will not open on my phone.');
    await page.locator('#contactName').fill('Hanna Handväg');
    await page.locator('#contactEmail').fill(email);
    await page.getByRole('button', { name: /create ticket/i }).click();
    const made = await until(ticket, (t) => !!t.id);
    if (!step.check('the case is created with a number', !!made && /^TIC-\d+$/.test(made.ticket_number), `tickets row: ${JSON.stringify(await ticket())}`)) { await snap(page, 'ticket-not-created'); return step.result(); }

    // FINDING 2026-11-18: the customer was told nothing — not that the case arrived, not the answer.
    await s.pulse('event-dispatcher', async () => (await mails()).length >= 1);
    const first = await mails();
    step.check('the customer is mailed that the case was received, with its number', first.length === 1 && String(first[0].subject).includes(made!.ticket_number), `mails to the customer: ${JSON.stringify(first.map((m) => m.subject))}`);

    await page.getByText(subject, { exact: false }).first().click();
    const box = page.getByPlaceholder(/write your reply to the customer/i);
    if (!step.check('the case opens with a reply box', await box.waitFor({ state: 'visible', timeout: 15_000 }).then(() => true, () => false), 'no reply box in the case')) { await snap(page, 'ticket-drawer'); return step.result(); }
    const audience = page.getByTestId('ticket-comment-audience');
    // FINDING 2026-11-18: one box, "Add a comment…", wrote everything as a public reply.
    step.check('the box says the reply goes to the customer', (await audience.innerText().catch(() => '')).includes(email), `the hint reads "${await audience.innerText().catch(() => '')}"`);

    await page.getByRole('tab', { name: /internal note/i }).click();
    step.check('…and that a note stays with the team', /nothing is e-mailed/i.test(await audience.innerText().catch(() => '')), `the hint reads "${await audience.innerText().catch(() => '')}"`);
    await page.getByPlaceholder(/write a note for your team/i).fill('Internal: looks like the old PDF bug.');
    await page.getByRole('button', { name: /save note/i }).click();
    const noted = await until(
      () => s.one<{ n: number }>('select count(*)::int as n from ticket_comments where ticket_id = $1 and is_internal', [made!.id]), (r) => r.n === 1);
    step.check('the note is saved as internal', !!noted, 'no internal comment on the case');

    await page.getByRole('tab', { name: /reply to customer/i }).click();
    await page.getByPlaceholder(/write your reply to the customer/i).fill('We have fixed the PDF — please open the link again.');
    await page.getByRole('button', { name: /send reply/i }).click();
    const answered = await until(
      () => s.one<{ n: number }>('select count(*)::int as n from ticket_comments where ticket_id = $1 and not is_internal', [made!.id]), (r) => r.n === 1);
    await snap(page, 'ticket-answered');
    if (!step.check('the reply is saved as public', !!answered, 'no public comment on the case')) return step.result();
    await s.pulse('event-dispatcher', async () => (await mails()).length >= 2);
    const all = await mails();
    step.check('the customer is mailed the reply', all.length === 2 && /We have fixed the PDF/.test(String(all[1]?.body_html ?? '')), `mails to the customer: ${JSON.stringify(all.map((m) => m.subject))}`);
    step.check('the internal note reaches nobody', !all.some((m) => /old PDF bug/.test(String(m.body_html ?? ''))), 'the internal note is in a mail to the customer');
    step.check('the admin raised no error', errors.length === 0, errors.join(' | '));
  } finally {
    await ctx.close();
  }
  return step.result();
}

/**
 * A service business by hand: a deal for a service → its quote, with the variant
 * picked and the price typed → a second service → the agreement → the signature.
 * Optic's chain, done by the person who sells. Two services come out.
 */
async function serviceFromDeal(s: Scenario, browser: Browser, cfg: StackConfig, admin: FixtureUser, base: string): Promise<StepResult> {
  const step = new Step('service: deal → quote with variants → agreement → one service per line → delivered → invoiced');
  const email = `hand-service-${s.tag}@example.test`;
  const must = async (name: string, skill: string, args: Record<string, unknown>): Promise<Record<string, unknown> | null> => {
    const r = await s.skill(skill, args);
    return step.check(name, r.ok, r.error) ? r.data : null;
  };
  const lead = await must('there is a lead', 'add_lead', { email, name: `Handväg Tjänst ${s.tag}`, source: 'form' });
  // Without a price of its own, as a service sold by quote is.
  const internet = await must('a service is sold by the month, without a list price', 'manage_product', { action: 'create', name: `Internet hand ${s.tag}`, price_cents: 0, type: 'recurring' });
  const colo = await must('and another', 'manage_product', { action: 'create', name: `Colocation hand ${s.tag}`, price_cents: 0, type: 'recurring' });
  // Known by name only, as a customer is when the first quote goes out.
  const customer = await must('the contact\'s company is known by name only', 'manage_company', { action: 'create', name: `Handväg Kund AB ${s.tag}` });
  if (!lead || !internet || !colo || !customer) return step.result();
  const companyId = s.idOf(customer, 'company');
  await s.sql('update leads set company_id = $1 where id = $2', [companyId, s.idOf(lead, 'lead')]);
  const ids = { internet: s.idOf(internet, 'product'), colo: s.idOf(colo, 'product') };
  if (!await must('the first comes in two variants', 'manage_variant', { p_action: 'generate', p_product_id: ids.internet, p_attributes: [{ name: `Typ ${s.tag}`, values: ['Open', 'Dedicated'] }] })) return step.result();
  if (!await must('the second in one', 'manage_variant', { p_action: 'generate', p_product_id: ids.colo, p_attributes: [{ name: `Plats ${s.tag}`, values: ['Network'] }] })) return step.result();
  if (!await must('there is an order template', 'manage_contract_template', { action: 'create', name: `Order hand ${s.tag}`, contract_type: 'service', language: 'sv',
    body_markdown: `# Order {{contract.number}}\n\n{{counterparty.name}}, org.nr {{counterparty.org_number}}, {{counterparty.address}}, beställer tjänsterna nedan enligt leverantörens allmänna villkor.\n\n## Avgifter\n\n{{quote.lines}}` })) return step.result();
  const deal = await must('there is a deal', 'manage_deal', { action: 'create', lead_id: s.idOf(lead, 'lead'), title: `Internet ${s.tag}` });
  if (!deal) return step.result();
  const dealId = s.idOf(deal, 'deal');
  await s.sql('update deals set product_id = $2 where id = $1', [dealId, ids.internet]);

  const before = await s.one<{ value: Record<string, unknown> }>("select value from site_settings where key = 'quotes'");
  const ctx = await signedIn(browser, cfg, admin);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  try {
    await s.sql(`insert into site_settings (key, value) values ('quotes', '{"accept_behavior":"contract"}'::jsonb)
      on conflict (key) do update set value = coalesce(site_settings.value, '{}'::jsonb) || excluded.value`);
    await page.goto(`${base}/admin/deals/${dealId}`, { waitUntil: 'domcontentloaded' });
    const create = page.getByRole('button', { name: /create quote/i }).first();
    // FINDING 2026-12-17: the card offered "Create Quote" in its head and "Create quote" in the step under it.
    await page.getByTestId('deal-next-step').waitFor({ state: 'visible', timeout: 60_000 }).catch(() => undefined);
    step.check('the deal offers the quote once, in its next step', await page.getByRole('button', { name: /create quote/i }).count() === 1, `${await page.getByRole('button', { name: /create quote/i }).count()} buttons that create a quote`);
    if (!step.check('the deal offers a quote', await create.waitFor({ state: 'visible', timeout: 60_000 }).then(() => true, () => false), errors.join(' | ') || 'no "Create Quote" on the deal')) { await snap(page, 'service-deal'); return step.result(); }
    // FINDING 2026-12-17: the deal page listed quotes and nothing after them, and said nothing about what was next.
    // "Create Quote" opened a dialog that asked for one optional date, so a quote went out with no last day.
    const nextStep = async () => {
      const line = page.getByTestId('deal-next-step');
      return line.waitFor({ state: 'visible', timeout: 45_000 }).then(() => line.innerText(), () => '');
    };
    const first = await nextStep();
    // This deal has lines, so the agreement can also be drafted straight from it (2026-12-17): the quote is still named first.
    step.check('a deal with lines and no quote says a quote is next, or the agreement directly',
      /Next: a quote for the customer, or the agreement directly when the order is the offer\./.test(first), first || 'no next step on the deal');
    await create.click();
    type Line = { description: string; unit_price_cents: number; recurrence?: string; product_id?: string; variant_id?: string };
    const read = () => s.one<{ id: string; line_items: Line[]; total_cents: number; days: number | null }>(
      'select id, line_items, total_cents, (valid_until - public.platform_today()) as days from quotes where deal_id = $1', [dealId]);
    const quote = await until(read, (q) => !!q.id);
    const landed = !!quote && await page.waitForURL(new RegExp(`/admin/quotes/${quote.id}$`), { timeout: 30_000 }).then(() => true, () => false);
    step.check('Create Quote makes the draft and opens it, with no dialog in between', landed && await page.getByRole('dialog').count() === 0, page.url());
    step.check('the quote is born with a last day, thirty days on', quote?.days === 30, `valid for ${quote?.days} days`);
    // FINDING 2026-12-15: only the product's name came along, so a monthly service was quoted as a one-off.
    if (!step.check('the quote\'s first line is the deal\'s service, by the month', quote?.line_items?.[0]?.product_id === ids.internet && quote.line_items[0].recurrence === 'month', JSON.stringify(quote?.line_items))) return step.result();

    await page.goto(`${base}/admin/quotes/${quote!.id}`, { waitUntil: 'domcontentloaded' });
    const variant = page.getByRole('combobox', { name: 'Variant' }).first();
    if (!step.check('the line asks which variant', await variant.waitFor({ state: 'visible', timeout: 30_000 }).then(() => true, () => false), errors.join(' | ') || 'no variant choice on the line')) { await snap(page, 'service-quote'); return step.result(); }
    await variant.click();
    await page.getByRole('option', { name: 'Open', exact: true }).click();
    await page.getByPlaceholder(/^Price/).first().fill('12500');
    await page.getByText('Add from product…').click();
    await page.getByRole('option', { name: new RegExp(`Colocation hand ${s.tag} – Network`) }).click();
    await page.getByPlaceholder(/^Price/).nth(1).fill('4000');
    await page.getByRole('button', { name: /save changes/i }).click();
    // FINDING 2026-12-15: Save put the product's own price back — 0 kr for a service without one.
    const saved = await until(read, (q) => q.line_items.length === 2 && q.line_items.every((l) => !!l.variant_id), 20);
    await snap(page, 'service-quote');
    // FINDING 2026-12-17: a filled line was four boxes with nothing over them ("1 · 12500 · · / month"), the head of
    // the quote gave one month with tax as its amount, and nothing on the quote led back to the deal it came from.
    const lineLabels = await page.getByTestId('quote-line').first().locator('label').allInnerTexts();
    step.check('every field of a quote line says what it is', ['Quantity', 'Price per month, excl. VAT', 'Discount %', 'Billing', 'Variant'].every((l) => lineLabels.map((x) => x.trim()).includes(l)), lineLabels.join(' | '));
    const headAmount = await page.getByTestId('quote-header-amount').innerText().catch(() => '');
    step.check('the head of the quote says the price as the deal does: per month, excl. VAT', /16.500,00.kr \/ month.*excl\. VAT/s.test(headAmount), headAmount || 'no amount in the head');
    step.check('the quote leads back to its deal', await page.getByTestId('quote-back-to-deal').getAttribute('href').catch(() => null) === `/admin/deals/${dealId}`, 'no "Open the deal" on the quote');
    if (!step.check('Save keeps both variants and the prices that were typed',
      !!saved && saved.line_items.map((l) => `${l.description}=${l.unit_price_cents}/${l.recurrence}`).join('; ') === `Internet hand ${s.tag} – Open=1250000/month; Colocation hand ${s.tag} – Network=400000/month`,
      JSON.stringify((await read())?.line_items))) return step.result();

    // The customer's acceptance has its own steps (customer path); here it is a fact.
    await s.sql('update quotes set default_term_months = 36 where id = $1', [quote!.id]);
    // FINDING 2026-12-16: the mail read the agents' table only, so a quote written in the admin was mailed without its lines.
    const sentQuote = await s.skill('manage_quote', { action: 'send', id: quote!.id });
    const offer = await s.mail(email);
    const told = (offer?.html ?? '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|\u00a0|\u202f/g, ' ').replace(/\s+/g, ' ');
    step.check('the mailed quote has the lines, per month, and the term', sentQuote.ok && told.includes(`Colocation hand ${s.tag}`) && /12.500[,.]00[^/]{0,8}\/ (month|månad)/.test(told) && /20.625[,.]00[^/]{0,8}\/ (month|månad)/.test(told) && /36 (months|månader)/.test(told) && /742.500[,.]00/.test(told), sentQuote.error || told.slice(0, 900) || 'no mail');
    const offerLink = offer?.links.find((l) => /\/quote\/[^/]+$/.test(new URL(l).pathname));
    if (step.check('the mail carries the link to the quote', !!offerLink, JSON.stringify(offer?.links ?? []))) {
      const visitor = await browser.newContext({ viewport: { width: 1280, height: 900 } });
      const customer = await visitor.newPage();
      await customer.goto(`${base}${new URL(offerLink!).pathname}`, { waitUntil: 'domcontentloaded' });
      const term = await customer.getByText(/36 (months|månader)/).first().waitFor({ state: 'visible', timeout: 45_000 }).then(() => true, () => false);
      const read = (await customer.locator('body').innerText()).replace(/\u00a0|\u202f/g, ' ');
      step.check('the customer reads that the price is per month, and for how long', term && /20.625[,.]00[^/\n]{0,8}\/ (month|månad)/.test(read) && /742.500[,.]00/.test(read), read.slice(0, 700));
      await customer.screenshot({ path: join(OUT_DIR, 'service-quote-as-customer.png'), fullPage: true }).catch(() => {});
      await visitor.close();
    }
    // FINDING 2026-12-16: the quote went out and the deal sat where it had been dragged last; the deal page
    // offered four stages on a board of seven.
    const stand = () => s.one<{ stage: string; source: string; contact: string }>(
      'select d.stage::text as stage, d.value_source as source, l.status::text as contact from deals d join leads l on l.id = d.lead_id where d.id = $1', [dealId]);
    step.check('the sent quote moved the deal to Proposal', (await stand())?.stage === 'proposal', JSON.stringify(await stand()));
    await page.goto(`${base}/admin/deals/${dealId}`, { waitUntil: 'domcontentloaded' });
    const why = page.getByTestId('deal-moved-because');
    const said = await why.waitFor({ state: 'visible', timeout: 45_000 }).then(() => why.innerText(), () => '');
    step.check('the deal page says it moved by itself, and why', /Moved here by itself: Quote .+ was sent to the customer\./.test(said), said || errors.join(' | ') || 'no reason beside the stage');
    const waiting = await nextStep();
    step.check('the deal says it waits for the customer, and until when the quote holds', /Waiting for the customer's answer to QUO-.+, sent .+\. Valid until .+\./.test(waiting), waiting || 'no next step');
    await page.getByRole('combobox', { name: 'Stage' }).click();
    const offered = await page.getByRole('option').allInnerTexts();
    await snap(page, 'deal-moved');
    step.check('the stage can be set to any column of the board', ['New', 'Qualified', 'Proposal', 'Negotiation'].every((n) => offered.includes(n)) && offered.length >= 7, offered.join(', '));
    await page.keyboard.press('Escape');

    await s.sql("update quotes set status = 'accepted', accepted_at = now() where id = $1", [quote!.id]);
    step.check('the accepted quote moved it to Negotiation: the agreement is next', (await stand())?.stage === 'negotiation', JSON.stringify(await stand()));
    await page.goto(`${base}/admin/deals/${dealId}`, { waitUntil: 'domcontentloaded' });
    const accepted = await nextStep();
    step.check('the deal says the customer accepted and the agreement is next', /The customer accepted QUO-.+\. Next: the agreement\./.test(accepted), accepted || 'no next step');
    const draft = page.getByTestId('deal-next-step').getByRole('link', { name: /draft the agreement/i });
    if (!step.check('and offers it', await draft.waitFor({ state: 'visible', timeout: 30_000 }).then(() => true, () => false), 'no "Draft the agreement" on the deal')) { await snap(page, 'service-accepted'); return step.result(); }
    await draft.click();
    if (!step.check('the step opens the quote with the agreement dialog on it',
      await page.getByRole('dialog').getByRole('combobox', { name: 'Template' }).waitFor({ state: 'visible', timeout: 30_000 }).then(() => true, () => false) && new RegExp(`/admin/quotes/${quote!.id}$`).test(page.url()),
      `${page.url()} ${errors.join(' | ')}`)) { await snap(page, 'service-accepted'); return step.result(); }
    // FINDING 2026-12-15: "Blank contract" was offered and always refused, and the dialog forgot the template when the page redrew.
    await page.getByRole('dialog').getByRole('combobox', { name: 'Template' }).click();
    await page.getByRole('option', { name: `Order hand ${s.tag}` }).click();
    // FINDING 2026-12-16: the draft read "[KUNDENS ORGNR]" and "[KUNDENS ADRESS]". Nothing had asked; the dialog
    // asked instead for a type, a status, a renewal and notes that the draft never took.
    const draftDialog = page.getByRole('dialog');
    // FINDING 2026-12-17: the dialog opened on the quote's row alone, before its lines and term were in the form.
    // It showed one month's total (20 625) as the agreement's value and no dates, and the services the
    // agreement started carried no commitment: the 36 months the customer accepted were gone.
    const opened36 = {
      start: await draftDialog.getByLabel('Start Date').inputValue().catch(() => ''),
      end: await draftDialog.getByLabel('End Date').inputValue().catch(() => ''),
      value: await draftDialog.getByLabel(/^Value/).inputValue().catch(() => ''),
    };
    const monthsShown = opened36.start && opened36.end
      ? (Number(opened36.end.slice(0, 4)) - Number(opened36.start.slice(0, 4))) * 12 + Number(opened36.end.slice(5, 7)) - Number(opened36.start.slice(5, 7)) : null;
    step.check('the dialog opens with the quote\'s term: 36 months of dates, and the whole term as the value', monthsShown === 36 && Number(opened36.value) === 594_000, JSON.stringify(opened36));
    const asked = await draftDialog.getByTestId('contract-draft-asks').waitFor({ state: 'visible', timeout: 30_000 }).then(() => true, () => false);
    const labels = await draftDialog.locator('label').allInnerTexts();
    step.check('the draft asks for the org number and the address the text needs, and says where they are kept',
      asked && labels.includes('Org number') && labels.includes('Address') && (await draftDialog.getByTestId('contract-draft-asks').innerText()).includes(`Saved on Handväg Kund AB ${s.tag}`),
      asked ? await draftDialog.getByTestId('contract-draft-asks').innerText() : errors.join(' | ') || 'the dialog asked for nothing');
    step.check('and for nothing the draft does not take', !labels.some((l) => ['Type', 'Status', 'Renewal', 'Notice Days', 'Notes'].includes(l.trim())), labels.join(', '));
    if (asked) {
      await draftDialog.getByLabel('Org number', { exact: true }).fill('556677-8899');
      await draftDialog.getByLabel('Address', { exact: true }).fill('Storgatan 1, 111 22 Stockholm');
    }
    await snap(page, 'service-agreement');
    await draftDialog.getByRole('button', { name: /draft from template/i }).click();
    const contract = await until(
      () => s.one<{ id: string; a: string | null; i: string | null; b: string }>('select id, billing_amount_cents as a, billing_interval as i, body_markdown as b from contracts where quote_id = $1', [quote!.id]), (c) => !!c.id && c.a != null);
    if (!step.check('the agreement knows its quote and bills both services', `${contract?.a}/${contract?.i}` === '1650000/month', `the agreement: ${JSON.stringify(contract).slice(0, 300)}`)) return step.result();
    const opened = await page.waitForURL(new RegExp(`/admin/contracts/${contract!.id}$`), { timeout: 30_000 }).then(() => true, () => false);
    step.check('the draft opens: it is the next thing to read', opened, page.url());
    step.check('its text names the customer with the org number and the address, no bracket left',
      contract!.b.includes(`Handväg Kund AB ${s.tag}, org.nr 556677-8899, Storgatan 1, 111 22 Stockholm,`) && !/KUNDENS/.test(contract!.b), contract!.b.slice(0, 300));
    const kept = await s.one<{ v: string | null }>(`select org_number || '|' || address as v from companies where id = $1`, [companyId]);
    step.check('and the company keeps both, so the next agreement does not ask', kept?.v === '556677-8899|Storgatan 1, 111 22 Stockholm', JSON.stringify(kept));

    // FINDING 2026-12-15: the editor had no tables. One corrected word saved the price list as "PostAntalÀ-pris…", which is what the customer signs.
    await page.goto(`${base}/admin/contracts/${contract!.id}`, { waitUntil: 'domcontentloaded' });
    const text = page.locator('.ProseMirror').first();
    // FINDING 2026-12-17: the agreement's page showed neither its number nor a way back to the deal or the quote.
    await text.waitFor({ state: 'visible', timeout: 60_000 }).catch(() => undefined);
    step.check('the agreement\'s page says its number and leads back to the deal',
      /^AGR-/.test(await page.getByTestId('contract-number').innerText().catch(() => '')) && await page.getByTestId('contract-back-to-deal').getAttribute('href').catch(() => null) === `/admin/deals/${dealId}`,
      `number "${await page.getByTestId('contract-number').innerText().catch(() => '')}"`);
    const priceList = await text.locator('table tr').nth(2).waitFor({ state: 'visible', timeout: 30_000 }).then(() => true, () => false);
    await snap(page, 'service-agreement-text');
    if (step.check('the agreement\'s text shows the price list as a table', priceList, 'no table with the two services in the editor')) {
      await text.getByRole('heading', { level: 1 }).click();
      await page.keyboard.press('End');
      await page.keyboard.type(' rättad');
      const body = await until(() => s.one<{ b: string }>('select body_markdown as b from contracts where id = $1', [contract!.id]), (c) => c.b.includes('rättad'), 20);
      step.check('correcting a word keeps it', /^\| Internet hand .* \| 1 \| 12.500,00/m.test(body?.b ?? ''), (body?.b ?? 'the edit was not saved').slice(0, 600));
    }

    const services = await s.asService<{ id: string }>('select public.create_subscription_from_contract($1) as id', [contract!.id]);
    const born = await s.sql<{ n: string; a: number; v: string | null; s: string }>('select product_name as n, unit_amount_cents as a, variant_id as v, status::text as s from subscriptions where contract_id = $1 order by contract_line', [contract!.id]);
    step.check('the customer gets one service per line, each with its name, price and variant',
      services.length === 1 && born.map((b) => `${b.n}=${b.a}/${b.s}`).join('; ') === `Internet hand ${s.tag} – Open=1250000/provisioning; Colocation hand ${s.tag} – Network=400000/provisioning` && born.every((b) => !!b.v),
      JSON.stringify(born));
    const bound = await s.sql<{ m: number | null; e: string | null }>('select commitment_months as m, commitment_end::text as e from subscriptions where contract_id = $1', [contract!.id]);
    step.check('and each service is committed for the 36 months the customer accepted', bound.length === 2 && bound.every((b) => Number(b.m) === 36 && !!b.e), JSON.stringify(bound));

    // The signature has its own steps too.
    await s.sql("update contracts set status = 'active', signed_at = now() where id = $1", [contract!.id]);
    // FINDING 2026-12-16: the customer signed and the deal stayed in Negotiation.
    const signedDeal = await stand();
    step.check('the signature won the deal and made the contact a customer', `${signedDeal?.stage}|${signedDeal?.source}|${signedDeal?.contact}` === 'closed_won|signed|customer', JSON.stringify(signedDeal));
    await page.goto(`${base}/admin/deals/${dealId}`, { waitUntil: 'domcontentloaded' });
    const wonWhy = page.getByTestId('deal-moved-because');
    const wonSaid = await wonWhy.waitFor({ state: 'visible', timeout: 45_000 }).then(() => wonWhy.innerText(), () => '');
    const badge = await page.getByTestId('deal-value-source').innerText().catch(() => '');
    // FINDING 2026-12-17: beside a signed agreement the card still offered "Create Quote".
    step.check('a deal with a signed agreement does not offer another quote', await page.getByRole('button', { name: /create quote|another quote/i }).count() === 0, 'a quote button beside a signed agreement');
    await page.screenshot({ path: join(OUT_DIR, 'deal-won.png'), fullPage: true }).catch(() => {});
    step.check('the deal page shows it won by the signed agreement, its figures Signed', /Agreement .+ was signed\./.test(wonSaid) && badge.trim() === 'Signed', `${wonSaid} / ${badge}`);
    const toDeliver = await nextStep();
    const parts = ['Quotes', 'Agreement', 'Services'].map((n) => page.getByRole('region', { name: n, exact: true }));
    const shown = (await Promise.all(parts.map((r) => r.innerText().catch(() => '')))).join('\n');
    step.check('and that delivery is next: two services wait', /is signed\. Next: deliver\. 2 services are waiting to be marked as delivered\./.test(toDeliver), toDeliver || 'no next step');
    step.check('the deal lists its quote by the month, its agreement and both services',
      /QUO-.+16.500.kr \/ month · 36 months/s.test(shown) && /AGR-.+Signed/s.test(shown) && shown.includes(`Internet hand ${s.tag} – Open`) && shown.includes(`Colocation hand ${s.tag} – Network`) && /Waiting for delivery/.test(shown),
      shown.slice(0, 600) || 'the deal lists nothing');
    await page.goto(`${base}/admin/subscriptions`, { waitUntil: 'domcontentloaded' });
    const row = page.getByRole('row').filter({ hasText: `Colocation hand ${s.tag}` }).first();
    const listed = await row.waitFor({ state: 'visible', timeout: 30_000 }).then(() => true, () => false);
    step.check('the admin lists it as billed by its contract, not by Stripe', listed && /billed by its contract/.test(await row.innerText()), listed ? await row.innerText() : 'the service is not in the list');
    await snap(page, 'service-list');

    // FINDING 2026-12-15: "Mark as delivered" changed a word. The invoicing was switched on by hand, on another page.
    await row.getByRole('button').last().click();
    await page.getByRole('menuitem', { name: /mark as delivered/i }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Delivered on').waitFor({ state: 'visible', timeout: 15_000 });
    await snap(page, 'service-deliver');
    await dialog.getByRole('button', { name: 'Mark as delivered' }).click();
    const started = await until(() => s.one<{ on: boolean }>('select billing_enabled as on from contracts where id = $1', [contract!.id]), (c) => c.on);
    if (!step.check('marking one service as delivered starts the agreement\'s invoicing', !!started, 'billing is still off')) return step.result();
    await page.goto(`${base}/admin/contracts/${contract!.id}`, { waitUntil: 'domcontentloaded' });
    const generate = page.getByRole('button', { name: /generate invoice now/i });
    if (!step.check('the agreement shows its next invoice', await page.getByText(/^Next invoice/).first().waitFor({ state: 'visible', timeout: 30_000 }).then(() => true, () => false), errors.join(' | ') || 'no "Next invoice" on the agreement')) { await snap(page, 'service-invoice'); return step.result(); }
    await generate.scrollIntoViewIfNeeded();
    // FINDING 2026-12-17: the panel said "Reminder offsets … Parsed: -3, 7, 14", and nothing sent a reminder.
    const plan = await page.getByTestId('reminder-plan').innerText().catch(() => '');
    step.check('the agreement says its reminder plan in words', /the customer is e-mailed a reminder 7 and 14 days after the due date\. Sent by itself every morning/.test(plan), plan || 'no reminder plan on the agreement');
    await snap(page, 'service-invoice');
    await generate.click();
    const invoice = await until(() => s.one<{ id: string; invoice_number: string; line_items: Array<{ description: string; total_cents: number }> }>(
      'select id, invoice_number, line_items from invoices where contract_id = $1', [contract!.id]), (i) => !!i.id);
    step.check('the invoice has the delivered service, and not the other', invoice?.line_items?.length === 1 && invoice.line_items[0].total_cents === 400000 && invoice.line_items[0].description.startsWith(`Colocation hand ${s.tag} – Network`), JSON.stringify(invoice));
    await s.pulse('event-dispatcher', async () => !!(await s.mail(email, invoice!.invoice_number)));
    step.check('and the customer is e-mailed it', !!(await s.mail(email, invoice?.invoice_number ?? '?')), `no mail to ${email}`);
    await page.goto(`${base}/admin/deals/${dealId}`, { waitUntil: 'domcontentloaded' });
    const left = await nextStep();
    const billed = await page.getByRole('region', { name: 'Invoices', exact: true }).innerText().catch(() => '');
    await page.screenshot({ path: join(OUT_DIR, 'deal-hub.png'), fullPage: true }).catch(() => {});
    step.check('back on the deal: the invoice is listed, and one service is still to deliver',
      billed.includes(invoice?.invoice_number ?? '?') && /One service is waiting to be marked as delivered\./.test(left), `${left} / ${billed.slice(0, 200)}`);
    // FINDING 2026-12-17: the customer's first word about a delivery was the invoice, and the step was taken in a table
    // of every service.
    // The customer is told in the agreement's language: the notice is found by the sentence about the service, never by
    // an English subject. (What the business is told when the customer signs is read on the customer path, where the
    // customer signs on the page — this step sets the signature in the database.)
    const deliveryNotices = async (product: string) => (await s.sql<{ subject: string }>(
      `select subject from outbound_communications where channel = 'email' and lower(recipient) like '%' || lower($1) || '%'
          and subject like '%' || $2 || '%' and body_html ~ 'is delivered as of|är levererad från och med'`, [email, product])).length;
    await s.pulse('event-dispatcher', async () => (await deliveryNotices(`Colocation hand ${s.tag}`)) > 0);
    step.check('the customer was told that the first service is delivered', (await deliveryNotices(`Colocation hand ${s.tag}`)) === 1,
      `${await deliveryNotices(`Colocation hand ${s.tag}`)} delivery notices to ${email}`);
    const deliverHere = page.getByRole('region', { name: 'Services', exact: true }).getByRole('button', { name: 'Mark as delivered' });
    step.check('the deal offers the delivery on the one service that waits', (await deliverHere.count()) === 1, `${await deliverHere.count()} "Mark as delivered" on the deal`);
    await deliverHere.first().click();
    const deliver = page.getByRole('dialog');
    await deliver.getByLabel('Delivered on').waitFor({ state: 'visible', timeout: 15_000 });
    const promiseLine = deliver.getByTestId('delivery-notice');
    const promise = await promiseLine.waitFor({ state: 'visible', timeout: 15_000 }).then(() => promiseLine.innerText(), () => '');
    step.check('the dialog says the customer is told', /The customer is e-mailed that the service is delivered/.test(promise), promise || 'the dialog says nothing about the customer');
    await snap(page, 'deal-deliver');
    await deliver.getByRole('button', { name: 'Mark as delivered' }).click();
    const done = await until(async () => await nextStep(), (t) => /^Delivered\./.test(t));
    step.check('delivered from the deal: nothing waits, and the deal says it is invoiced by itself', /^Delivered\. Agreement .+ is invoiced by itself/.test(done ?? ''), done ?? 'the next step did not change');
    await s.pulse('event-dispatcher', async () => (await deliveryNotices(`Internet hand ${s.tag}`)) > 0);
    step.check('and the customer is told about that one too, once each',
      (await deliveryNotices(`Internet hand ${s.tag}`)) === 1 && (await deliveryNotices(`Colocation hand ${s.tag}`)) === 1,
      `${await deliveryNotices(`Internet hand ${s.tag}`)} + ${await deliveryNotices(`Colocation hand ${s.tag}`)} delivery notices`);
    step.check('the admin raised no error', errors.length === 0, errors.join(' | '));
  } finally {
    if (before) await s.sql("update site_settings set value = $1::jsonb where key = 'quotes'", [JSON.stringify(before.value)]);
    else await s.sql("delete from site_settings where key = 'quotes'");
    await ctx.close();
  }
  return step.result();
}

// ── an agreement straight from the deal ──────────────────────────────────────

/**
 * FINDING 2026-12-17: prices, the fee and the services reached an agreement only
 * through a quote. A seller whose customer signs an order had to quote first.
 * The deal says what is sold; the agreement is drafted from it.
 */
async function agreementFromDeal(s: Scenario, browser: Browser, cfg: StackConfig, admin: FixtureUser, base: string): Promise<StepResult> {
  const step = new Step('agreement: a deal with lines → Draft agreement → the deal\'s prices in the text → next: send it');
  const email = `hand-direct-${s.tag}@example.test`;
  const must = async (name: string, skill: string, args: Record<string, unknown>): Promise<Record<string, unknown> | null> => {
    const r = await s.skill(skill, args);
    return step.check(name, r.ok, r.error) ? r.data : null;
  };
  const lead = await must('there is a lead', 'add_lead', { email, name: `Handväg Direkt ${s.tag}`, source: 'form' });
  const customer = await must('the contact\'s company is known by name only', 'manage_company', { action: 'create', name: `Handväg Direkt AB ${s.tag}` });
  if (!lead || !customer) return step.result();
  const companyId = s.idOf(customer, 'company');
  await s.sql('update leads set company_id = $1 where id = $2', [companyId, s.idOf(lead, 'lead')]);
  if (!await must('there is an order template', 'manage_contract_template', { action: 'create', name: `Order direkt ${s.tag}`, contract_type: 'service', language: 'sv',
    body_markdown: `# Order {{contract.number}}\n\n{{counterparty.name}}, org.nr {{counterparty.org_number}}, {{counterparty.address}}, beställer tjänsterna nedan enligt leverantörens allmänna villkor.\n\n## Avgifter\n\n{{quote.lines}}` })) return step.result();
  const deal = await must('there is a deal that says what is sold', 'manage_deal', {
    action: 'create', lead_id: s.idOf(lead, 'lead'), title: `Direkt ${s.tag}`, term_months: 36,
    line_items: [
      { description: 'Installation', qty: 1, unit_price_cents: 500_000, recurrence: 'one_time' },
      { description: `Internet direkt ${s.tag}`, qty: 1, unit_price_cents: 1_250_000, recurrence: 'month' },
      { description: `Colocation direkt ${s.tag}`, qty: 1, unit_price_cents: 400_000, recurrence: 'month' },
    ] });
  if (!deal) return step.result();
  const dealId = s.idOf(deal, 'deal');

  const ctx = await signedIn(browser, cfg, admin);
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 300)));
  try {
    await page.goto(`${base}/admin/deals/${dealId}`, { waitUntil: 'domcontentloaded' });
    const next = page.getByTestId('deal-next-step');
    const draft = next.getByRole('button', { name: 'Draft agreement' });
    if (!step.check('the deal offers the agreement beside the quote', await draft.waitFor({ state: 'visible', timeout: 60_000 }).then(() => true, () => false),
      errors.join(' | ') || `the next step reads: ${await next.innerText().catch(() => 'nothing')}`)) { await snap(page, 'deal-direct-missing'); return step.result(); }
    step.check('and says both are a way forward', /Next: a quote for the customer, or the agreement directly/.test(await next.innerText())
      && await next.getByRole('button', { name: /^Create quote/ }).isVisible(), await next.innerText());
    await draft.click();
    const dialog = page.getByRole('dialog');
    if (!step.check('the agreement dialog opens on the deal', await dialog.getByRole('combobox', { name: 'Template' }).waitFor({ state: 'visible', timeout: 30_000 }).then(() => true, () => false)
      && new RegExp(`/admin/deals/${dealId}$`).test(page.url()), `${page.url()} ${errors.join(' | ')}`)) { await snap(page, 'deal-direct-dialog'); return step.result(); }
    await dialog.getByRole('combobox', { name: 'Template' }).click();
    await page.getByRole('option', { name: `Order direkt ${s.tag}` }).click();
    step.check('it is filled in from the deal: the customer\'s company, the contact\'s address, the term as dates',
      await dialog.getByLabel('Counterparty', { exact: true }).inputValue() === `Handväg Direkt AB ${s.tag}`
        && await dialog.getByLabel('Email', { exact: true }).inputValue() === email
        && !!(await dialog.getByLabel('End Date', { exact: true }).inputValue()),
      `${await dialog.getByLabel('Counterparty', { exact: true }).inputValue()} / ${await dialog.getByLabel('Email', { exact: true }).inputValue()} / ${await dialog.getByLabel('End Date', { exact: true }).inputValue()}`);
    step.check('it says where the prices come from', (await dialog.getByTestId('contract-from-deal').innerText().catch(() => '')).includes('come from the deal\'s lines'),
      await dialog.innerText());
    const asked = await dialog.getByTestId('contract-draft-asks').waitFor({ state: 'visible', timeout: 30_000 }).then(() => true, () => false);
    step.check('it asks for the org number and the address the text needs, kept on the deal\'s company',
      asked && (await dialog.getByTestId('contract-draft-asks').innerText()).includes(`Saved on Handväg Direkt AB ${s.tag}`),
      asked ? await dialog.getByTestId('contract-draft-asks').innerText() : errors.join(' | ') || 'the dialog asked for nothing');
    if (asked) {
      await dialog.getByLabel('Org number', { exact: true }).fill('556677-8899');
      await dialog.getByLabel('Address', { exact: true }).fill('Storgatan 1, 111 22 Stockholm');
    }
    await snap(page, 'deal-draft-agreement');
    await dialog.getByRole('button', { name: /draft from template/i }).click();
    const contract = await until(
      () => s.one<{ id: string; q: string | null; n: number | null; a: string | null; i: string | null; b: string; number: string }>(
        'select id, quote_id as q, jsonb_array_length(line_items) as n, billing_amount_cents as a, billing_interval as i, body_markdown as b, contract_number as number from contracts where deal_id = $1', [dealId]),
      (c) => !!c.id);
    if (!step.check('the agreement is the deal\'s: no quote, the three lines, both services billed by the month',
      !!contract && contract.q === null && `${contract.n}/${contract.a}/${contract.i}` === '3/1650000/month', `the agreement: ${JSON.stringify(contract).slice(0, 300)}`)) { await snap(page, 'deal-direct-not-drafted'); return step.result(); }
    step.check('the draft opens: it is the next thing to read', await page.waitForURL(new RegExp(`/admin/contracts/${contract!.id}$`), { timeout: 30_000 }).then(() => true, () => false), page.url());
    step.check('its text names the customer and prices the deal\'s lines, with no bracket left and no quote named',
      contract!.b.includes(`Handväg Direkt AB ${s.tag}, org.nr 556677-8899, Storgatan 1, 111 22 Stockholm,`)
        && new RegExp(`^\\| Internet direkt ${s.tag} \\| 1 \\| 12.500,00 per månad \\| 12.500,00 per månad \\|$`, 'm').test(contract!.b)
        && /\*\*Engångsavgifter exkl\. moms:\*\* 5.000,00/.test(contract!.b) && /\*\*Per månad exkl\. moms:\*\* 16.500,00/.test(contract!.b)
        && !/KUNDENS|PRISER ENLIGT|offert/i.test(contract!.b), contract!.b.slice(0, 900));
    const table = await page.locator('.ProseMirror').first().locator('table tr').nth(3).waitFor({ state: 'visible', timeout: 30_000 }).then(() => true, () => false);
    await snap(page, 'deal-agreement-text');
    step.check('and the page shows the price list as a table', table, 'no table with the three lines in the editor');

    await page.goto(`${base}/admin/deals/${dealId}`, { waitUntil: 'domcontentloaded' });
    const after = await until(async () => await page.getByTestId('deal-next-step').innerText().catch(() => null), (t) => /send it for signature/.test(t));
    step.check('back on the deal, the next step is to read the agreement through and send it',
      new RegExp(`Next: read agreement ${contract!.number} through and send it for signature\\.`).test(after ?? ''), after ?? 'no next step');
    step.check('and the empty quote list says why', (await page.getByLabel('Quotes').innerText().catch(() => '')).includes('No quote: the agreement was drafted straight from the deal.'),
      await page.getByLabel('Quotes').innerText().catch(() => 'no quotes section'));
    await snap(page, 'deal-agreement-drafted');

    // FINDING 2026-12-17: with the agreement out for signature the deal still read "Estimate" and its lines could be
    // changed behind the agreement; and the pipeline was one sum of what customers had and what sellers hoped for.
    const sent = await s.skill('send_contract_for_signature', { contract_id: contract!.id });
    step.check('the agreement is sent for signature', sent.ok, JSON.stringify(sent.data).slice(0, 300));
    await page.goto(`${base}/admin/deals/${dealId}`, { waitUntil: 'domcontentloaded' });
    const badge = await until(async () => await page.getByTestId('deal-value-source').innerText().catch(() => null), (t) => /quoted/i.test(t));
    step.check('the deal says its figures are what the customer was sent', /^Quoted$/i.test((badge ?? '').trim()),
      badge ?? await page.getByTestId('deal-value-source').innerText().catch(() => 'no badge'));
    await page.getByTestId('deal-edit').click();
    const locked = await page.getByTestId('deal-follows-quote').waitFor({ state: 'visible', timeout: 30_000 })
      .then(() => page.getByTestId('deal-follows-quote').innerText(), () => '');
    step.check('and its lines are the agreement\'s: they are not edited on the deal',
      locked.includes('The lines and the term are what the customer was sent to sign.'), locked || 'the dialog shows editable lines');
    await snap(page, 'deal-quoted-by-agreement');
    await page.keyboard.press('Escape');
    await page.goto(`${base}/admin/deals`, { waitUntil: 'domcontentloaded' });
    const split = await until(async () => await page.locator('main').innerText().catch(() => null), (t) => /sent to customers ·/.test(t));
    step.check('the deals page says how much of the pipeline customers have in hand', /sent to customers · .+ estimated/.test(split ?? ''),
      (split ?? await page.locator('main').innerText().catch(() => 'no deals page')).slice(0, 300));
    await snap(page, 'deals-pipeline-split');
    step.check('the admin raised no error', errors.length === 0, errors.join(' | '));
  } finally {
    await ctx.close();
  }
  return step.result();
}

// ── run ─────────────────────────────────────────────────────────────────────

const cfg = readStackConfig();
assertLocal(cfg.supabaseUrl, 'the Supabase URL');
if (baseUrlArg) assertLocal(baseUrlArg, '--base-url');
const db = await connect();
const s = new Scenario('staff-path', db);
let vite: Awaited<ReturnType<typeof startVite>> | null = null;
let browser: Browser | null = null;
let admin: FixtureUser | null = null;
const results: StepResult[] = [];
let exit = 0;
try {
  // A send can only mail a link it can build — a virgin install has no Public Site URL.
  const general = await s.skill('manage_site_settings', { action: 'get', key: 'general' });
  const value = ((general.data.value ?? (general.data.item as { value?: unknown } | undefined)?.value ?? {}) as Record<string, unknown>);
  if (!value.siteUrl) await s.skill('manage_site_settings', { action: 'update', key: 'general', value: { ...value, siteUrl: 'http://localhost:5173' } });

  admin = await createFixtureUser(cfg, db, s.tag, 'staff-path', ['admin']);
  const base = baseUrlArg ?? (vite = await startVite(cfg, await freePort(5196))).baseUrl;
  const executablePath = process.env.VIEW_SWEEP_BROWSER || undefined;
  browser = await chromium.launch({ ...(executablePath ? { executablePath } : { channel: 'chrome' }), headless: !headed });
  for (const run of [quoteByHand, invoiceByHand, invoiceForNewCustomer, contactToDeal, dealByHand, ticketByHand, serviceFromDeal, agreementFromDeal]) {
    try {
      results.push(await run(s, browser, cfg, admin, base));
    } catch (e) {
      results.push({ step: run.name, verdict: 'fail', checks: [{ name: 'the step ran', ok: false, detail: (e as Error).message.slice(0, 400) }] });
    }
  }
  for (const r of results) {
    console.log(`\n${r.verdict === 'pass' ? '✅' : '❌'} ${r.step}`);
    for (const c of r.checks) console.log(`   ${c.ok ? '✓' : '✗'} ${c.name}${c.ok ? '' : `\n        ${c.detail ?? ''}`}`);
  }
  const passed = results.filter((r) => r.verdict === 'pass').length;
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(join(OUT_DIR, 'report.json'), JSON.stringify({ run: s.tag, results }, null, 2));
  console.log(`\n${passed}/${results.length} staff steps passed · report: .staff-path/report.json`);
  exit = passed === results.length ? 0 : 1;
} catch (e) {
  console.error(`staff-path: could not run — ${(e as Error).message}`);
  exit = 2;
} finally {
  await browser?.close().catch(() => {});
  if (admin) await deleteFixtureUser(cfg, admin).catch(() => {});
  vite?.proc.kill('SIGTERM');
  await db.end().catch(() => {});
}
process.exit(exit);
