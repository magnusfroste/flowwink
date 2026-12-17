// Send a quote to the customer via the provider-agnostic `email-send` router.
// Provider selection (SMTP / Resend) is handled centrally in `email-send`,
// driven by `site_settings.integrations.email.config.provider`.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { getServiceClient } from '../_shared/supabase-clients.ts';
import { renderTemplate } from '../_shared/template-render.ts';
import { homeFormat, type HomeFormat } from '../_shared/locale/home.ts';
import { loadHome } from '../_shared/locale/load-home.ts';
import { loadOrgName } from '../_shared/org-name.ts';
import { QUOTE_ITEM_COLUMNS, resolveSignedQuoteLines, type QuoteItemRow, type SignedQuoteLine } from '../_shared/quote-lines.ts';
import { loadPriceSplit, perPeriod, priceParts, termFacts, type PriceGroup } from '../_shared/quote-price.ts';
import { resolveUiText, type UiText } from '../_shared/locale/ui-text.ts';
import { loadUiText } from '../_shared/locale/load-ui-text.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface Body {
  quote_id: string;
  public_url: string;
  reminder?: boolean;
  custom_message?: string;
}

/** Numeric date, as invoices write it: 2026-07-03 in sv-SE and en-SE, 03/07/2026 in en-GB. */
const NUMERIC_DATE = { year: 'numeric', month: '2-digit', day: '2-digit' } as const;

const CELL = 'padding:8px 0;border-bottom:1px solid #eef0f3;font-size:13px;vertical-align:top';
const AMOUNT_CELL = `${CELL};text-align:right;font-family:ui-monospace,monospace;white-space:nowrap`;

/**
 * The mail's rows: every line with what its price is (per month, per year or
 * once), then the contract term and what the whole deal costs over it. They ride
 * with the rows so that a template the business has edited says it without being
 * edited again.
 */
function quoteRows(lines: SignedQuoteLine[], overTerm: { label: string; value: string }[], t: UiText, money: (cents: number) => string): string {
  const rows = lines.map((l) => {
    const per = perPeriod(t, l.recurrence);
    const notes = [
      `${l.quantity} ${l.unit ?? ''} × ${money(l.unit_price_cents)}${per}`,
      l.discount_pct > 0 ? `−${l.discount_pct} %` : '',
      l.is_optional ? t('quote.optional', 'Optional') : '',
    ].filter(Boolean).map(escapeHtml).join(' · ');
    return `
    <tr>
      <td style="${CELL}">
        <div>${escapeHtml(l.description || '')}</div>
        <div style="color:#6b7280;font-size:11px;margin-top:2px">${notes}</div>
      </td>
      <td style="${AMOUNT_CELL}">${escapeHtml(`${money(l.line_total_cents)}${per}`)}</td>
    </tr>`;
  });
  for (const fact of overTerm) {
    rows.push(`
    <tr>
      <td style="${CELL}"><strong>${escapeHtml(fact.label)}</strong></td>
      <td style="${CELL};text-align:right;white-space:nowrap"><strong>${escapeHtml(fact.value)}</strong></td>
    </tr>`);
  }
  return rows.join('');
}

/** An amount per period, one under the other, at the right edge of the template's own row. */
function stacked(parts: string[]): string {
  if (parts.length === 1) return escapeHtml(parts[0]);
  return `<span style="display:inline-block;text-align:right">${parts.map(escapeHtml).join('<br/>')}</span>`;
}

function buildHtml(opts: {
  quote: any;
  lines: SignedQuoteLine[];
  split: PriceGroup[] | null;
  url: string;
  reminder: boolean;
  custom: string;
  siteName: string;
  fmt: HomeFormat;
  contractMode: boolean;
}) {
  const { fmt, quote, lines, split, url, reminder, custom, siteName, contractMode } = opts;
  // The built-in mail is English: the call site's own words.
  const t: UiText = resolveUiText({}, 'en', 'en');
  const money = (cents: number) => fmt.money(cents, quote.currency);
  const total = stacked(priceParts(split, 'total_cents', money, t, quote.total_cents));
  const subtotal = stacked(priceParts(split, 'subtotal_cents', money, t, quote.subtotal_cents));
  const tax = stacked(priceParts(split, 'tax_cents', money, t, quote.tax_cents));
  const validUntil = quote.valid_until ? fmt.date(quote.valid_until, NUMERIC_DATE) : null;
  const heading = reminder ? `Reminder: Quote ${quote.quote_number}` : `Your quote ${quote.quote_number}`;
  const intro = reminder
    ? `This is a friendly reminder regarding the quote we sent you.`
    : `Thank you for your interest. Please find your quote below.`;

  const itemRows = quoteRows(lines, termFacts(split, quote.default_term_months, money, t), t, money);

  const itemsBlock = lines.length > 0 ? `
    <table style="width:100%;border-collapse:collapse;margin:12px 0 4px">
      <thead><tr>
        <th style="text-align:left;font-size:11px;text-transform:uppercase;color:#6b7280;padding-bottom:6px;border-bottom:1px solid #e6e8ec">Item</th>
        <th style="text-align:right;font-size:11px;text-transform:uppercase;color:#6b7280;padding-bottom:6px;border-bottom:1px solid #e6e8ec">Amount</th>
      </tr></thead>
      <tbody>${itemRows}</tbody>
    </table>` : '';

  return `<!doctype html><html><body style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f6f7f9;margin:0;padding:24px;color:#111">
  <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;border:1px solid #e6e8ec">
    <h1 style="margin:0 0 8px;font-size:20px">${heading}</h1>
    <p style="margin:0 0 16px;color:#4b5563">${intro}</p>
    ${custom ? `<p style="margin:0 0 16px;white-space:pre-wrap">${escapeHtml(custom)}</p>` : ''}
    <div style="background:#f9fafb;border:1px solid #e6e8ec;border-radius:8px;padding:16px;margin:16px 0">
      <div style="display:flex;justify-content:space-between;margin-bottom:6px"><span style="color:#6b7280">Quote</span><strong>${quote.quote_number}</strong></div>
      ${quote.title ? `<div style="display:flex;justify-content:space-between;margin-bottom:6px"><span style="color:#6b7280">Title</span><span>${escapeHtml(quote.title)}</span></div>` : ''}
      ${itemsBlock}
      <div style="display:flex;justify-content:space-between;margin-top:8px;font-size:13px"><span style="color:#6b7280">Subtotal</span><span style="font-family:ui-monospace,monospace">${subtotal}</span></div>
      <div style="display:flex;justify-content:space-between;font-size:13px"><span style="color:#6b7280">Tax</span><span style="font-family:ui-monospace,monospace">${tax}</span></div>
      <div style="display:flex;justify-content:space-between;margin-top:6px;border-top:1px solid #e6e8ec;padding-top:6px"><strong>Total</strong><strong style="font-family:ui-monospace,monospace">${total}</strong></div>
      ${validUntil ? `<div style="display:flex;justify-content:space-between;margin-top:8px;font-size:12px;color:#6b7280"><span>Valid until</span><span>${validUntil}</span></div>` : ''}
    </div>
    <div style="text-align:center;margin:24px 0">
      <a href="${url}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:600">${contractMode ? 'View &amp; approve quote' : 'View &amp; sign quote'}</a>
    </div>
    <p style="margin:16px 0 0;font-size:12px;color:#6b7280;word-break:break-all">Or copy this link: <br/>${url}</p>
    <hr style="border:none;border-top:1px solid #e6e8ec;margin:24px 0"/>
    <p style="margin:0;font-size:12px;color:#9ca3af">Sent by ${escapeHtml(siteName)}</p>
  </div>
</body></html>`;
}

function escapeHtml(s: string) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

// Moved VERBATIM from supabase/functions/send-quote-email/index.ts (edge-surface B2).
export async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  try {
    const body: Body = await req.json();
    if (!body.quote_id || !body.public_url) {
      return new Response(JSON.stringify({ error: 'quote_id and public_url required' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = getServiceClient();

    const { data: quote, error: qErr } = await supabase
      .from('quotes')
      .select('*, leads(name, email)')
      .eq('id', body.quote_id)
      .single();
    if (qErr || !quote) throw new Error(qErr?.message || 'Quote not found');

    // Fallback: use linked lead's email/name if quote doesn't have its own
    const recipientEmail = quote.customer_email || quote.leads?.email;
    const recipientName = quote.customer_name || quote.leads?.name;
    if (!recipientEmail) throw new Error('Quote has no customer_email and lead has no email');

    // Backfill quote so future sends + audit trail have it
    if (!quote.customer_email && recipientEmail) {
      await supabase
        .from('quotes')
        .update({ customer_email: recipientEmail, customer_name: recipientName })
        .eq('id', quote.id);
      quote.customer_email = recipientEmail;
      quote.customer_name = recipientName;
    }

    const siteName = await loadOrgName(supabase, 'our team');

    const { data: integ } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', 'integrations')
      .maybeSingle();
    const quoteCfg = ((integ?.value as any)?.quotes ?? {}) as {
      fromOverride?: string;
      replyTo?: string;
    };

    // The accept-behavior dial governs this mail's language too: in contract
    // mode the customer approves the quote and signs the AGREEMENT, so the
    // button must not promise a signature here. Same rule the public quote
    // page follows — quote-sign reads the same setting server-side.
    const { data: qproc } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', 'quotes')
      .maybeSingle();
    const contractMode = ((qproc?.value as any)?.accept_behavior as string) === 'contract';

    // The lines the customer will read on the page: the table's, else the ones
    // kept on the quote itself. The mail read the table only, so a quote written
    // in the admin reached its customer without a single line (2026-12-16).
    const { data: itemRows, error: itemsErr } = await supabase
      .from('quote_items')
      .select(QUOTE_ITEM_COLUMNS)
      .eq('quote_id', quote.id)
      .order('position', { ascending: true });
    const resolved = resolveSignedQuoteLines({
      itemsReadOk: !itemsErr,
      itemRows: itemRows as unknown as QuoteItemRow[] | null,
      jsonbLines: quote.line_items,
      totalCents: Number(quote.total_cents ?? 0),
    });
    // The customer answers on the page; a mail that cannot list the lines still opens it.
    if (!resolved.ok) console.warn(`[quote-email] ${quote.quote_number} is mailed without its lines: ${resolved.code}`);
    const lines = resolved.ok ? resolved.lines : [];
    const split = await loadPriceSplit(supabase, quote.id);

    // ── Mallen är sajtinnehåll, på mottagarens språk ─────────────────────
    // Mejlet i själva AFFÄREN var hårdkodad engelska: en svensk kund fick sin
    // offert på engelska och ingen operatör kunde ändra det. Nu: mottagarens
    // språk från parten, mallen via samma stege som allt annat (exakt tagg →
    // samma språk → sajtens standard → NÅGON aktiv version), och den gamla
    // HTML:en som Law 4-fallback — mejlet uteblir aldrig för att en mall
    // saknas. ALL språktext bor i mallen; koden prerendrar bara data.
    let recipientLang: string | null = null;
    if (quote.partner_id) {
      const { data: langRow, error: langErr } = await supabase.rpc('partner_language', { p_partner_id: quote.partner_id });
      if (langErr) console.warn('[quote-email] could not read the recipient language:', langErr.message);
      recipientLang = (langRow as { lang?: string } | null)?.lang ?? null;
    }
    const templateKind = body.reminder ? 'quote_reminder' : 'quote_email';
    const { data: resolvedTpl, error: tplErr } = await supabase.rpc('resolve_email_template', {
      p_name: templateKind,
      p_locale: recipientLang,
    });
    if (tplErr) console.warn('[quote-email] template lookup failed — using built-in fallback:', tplErr.message);
    const tpl = resolvedTpl as { ok?: boolean; html?: string; subject?: string; locale?: string } | null;

    let html: string;
    let subject: string;
    const home = await loadHome(supabase);
    if (tpl?.ok && tpl.html) {
      // Amounts and dates in the template's language, in the business's region.
      const fmt = homeFormat(home, tpl.locale ?? recipientLang);
      const texts = await loadUiText(supabase);
      const t = resolveUiText(texts.map, tpl.locale ?? recipientLang ?? texts.siteLang, texts.siteLang);
      const money = (cents: number) => fmt.money(cents, quote.currency);
      const parts = (field: 'subtotal_cents' | 'tax_cents' | 'total_cents') => priceParts(split, field, money, t, quote[field]);
      const vars: Record<string, string> = {
        quote_number: String(quote.quote_number ?? ''),
        quote_title: escapeHtml(quote.title || ''),
        site_name: escapeHtml(siteName),
        items_rows: quoteRows(lines, termFacts(split, quote.default_term_months, money, t), t, money),
        subtotal: stacked(parts('subtotal_cents')),
        tax: stacked(parts('tax_cents')),
        total: stacked(parts('total_cents')),
        valid_until: quote.valid_until ? fmt.date(quote.valid_until, NUMERIC_DATE) : '—',
        cta_url: body.public_url,
        custom_block: body.custom_message
          ? `<p style="margin:0 0 16px;white-space:pre-wrap">${escapeHtml(body.custom_message)}</p>` : '',
      };
      html = renderTemplate(tpl.html, vars);
      // A subject is plain text: an amount in it is written on one line.
      const plain = { ...vars, quote_title: String(quote.title ?? ''), site_name: siteName, subtotal: parts('subtotal_cents').join(' + '), tax: parts('tax_cents').join(' + '), total: parts('total_cents').join(' + ') };
      subject = tpl.subject ? renderTemplate(tpl.subject, plain) : `Quote ${quote.quote_number} from ${siteName}`;
      if (recipientLang && tpl.locale && tpl.locale !== recipientLang.toLowerCase()) {
        console.warn(`[quote-email] no ${recipientLang} template for ${templateKind} — sent the ${tpl.locale} one`);
      }
    } else {
      html = buildHtml({
        quote,
        lines,
        split,
        url: body.public_url,
        reminder: !!body.reminder,
        custom: body.custom_message || '',
        siteName,
        // The built-in mail is English.
        fmt: homeFormat(home, 'en'),
        contractMode,
      });
      subject = body.reminder
        ? `Reminder: Quote ${quote.quote_number} from ${siteName}`
        : `Quote ${quote.quote_number} from ${siteName}`;
    }

    // Route via the provider-agnostic email-send function.
    //
    // expects_reply: a quote is the salesperson's conversation, not a
    // transactional receipt — the customer is supposed to hit reply. That flag
    // flips the provider order to Composio (the connected mailbox) → SMTP →
    // Resend. Without it the router picked Resend first, which on an instance
    // with no verified sender domain answered 403 "example.com is not
    // verified" and the send died — while a perfectly connected Gmail sat
    // unused one step down the chain.
    const { data: sendData, error: sendErr } = await supabase.functions.invoke('email-send', {
      body: {
        to: recipientEmail,
        subject,
        html,
        expects_reply: true,
        fromOverride: quoteCfg.fromOverride,
        replyTo: quoteCfg.replyTo,
        tags: { kind: body.reminder ? 'quote_reminder' : 'quote', quote_id: quote.id },
      },
    });
    if (sendErr) throw new Error(sendErr.message || 'email-send failed');
    if (!sendData?.success) throw new Error(sendData?.error || 'email-send returned failure');

    // Audit
    await supabase.from('audit_logs').insert({
      action: body.reminder ? 'quote.reminder_sent' : 'quote.email_sent',
      entity_type: 'quote',
      entity_id: quote.id,
      metadata: { provider: sendData.provider, to: recipientEmail, subject },
    });

    return new Response(JSON.stringify({ success: true, provider: sendData.provider }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Unknown error';
    console.error('[send-quote-email]', msg);
    return new Response(JSON.stringify({ error: msg }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
}
