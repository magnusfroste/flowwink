// Public quote signing endpoint.
// Atomically: records signature, sets quote.status, and on accept:
//   - generates a draft invoice from the SIGNED lines (quote_items, else the
//     quotes.line_items JSONB) plus the quote's stored totals
//   - links invoice back to the quote (invoice_id + converted_to_invoice_id)
//   - emails customer the receipt and admins an internal notice via `email-send`
// Bypasses JWT verification — auth is by accept_token + quote.status check.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { getServiceClient } from '../_shared/supabase-clients.ts';
import { sha256Hex } from '../_shared/agent-audit.ts';
import { addDaysToDate, homeFormat } from '../_shared/locale/home.ts';
import { loadHome } from '../_shared/locale/load-home.ts';
import { businessToday } from '../_shared/locale/load-home.ts';
import {
  buildQuoteSignaturePayload,
  QUOTE_ITEM_COLUMNS,
  invoiceLinesForSignedQuote,
  QUOTE_CONTENT_HASH_ALG,
  resolveSignedQuoteLines,
  type QuoteItemRow,
} from '../_shared/quote-lines.ts';
import { loadPriceSplit, priceParts, termFacts, termText } from '../_shared/quote-price.ts';
import { loadOrgName } from '../_shared/org-name.ts';
import { sendAdminNotice } from '../_shared/notices/admin-notice-send.ts';
import { resolveUiText } from '../_shared/locale/ui-text.ts';
import { loadUiText } from '../_shared/locale/load-ui-text.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface Body {
  accept_token: string;
  action: 'accept' | 'reject';
  signer_name: string;
  signer_email: string;
  signature_data?: string;
  /** Optional drawn signature — data:image/png base64 data-URL from the public sign page. */
  signature_image?: string;
  comment?: string;
  user_agent?: string;
}

/** Accept only reasonably-sized PNG/JPEG data-URLs; anything else is dropped (typed name still recorded). */
function sanitizeSignatureImage(img: string | undefined): string | null {
  if (!img) return null;
  if (img.length > 300_000) return null; // ~220KB binary — far above any real signature stroke
  if (!/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(img)) return null;
  return img;
}

function escapeHtml(s: string) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });

  try {
    const body = (await req.json()) as Body;
    if (!body.accept_token || !body.action || !body.signer_name || !body.signer_email) {
      return new Response(JSON.stringify({ error: 'Missing required fields' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabase = getServiceClient();

    // 1) Look up quote by accept_token
    const { data: quote, error: qErr } = await supabase
      .from('quotes')
      .select('*')
      .eq('accept_token', body.accept_token)
      .maybeSingle();

    if (qErr || !quote) {
      return new Response(JSON.stringify({ error: 'Quote not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!['sent', 'viewed'].includes(quote.status)) {
      return new Response(JSON.stringify({ error: `Quote already ${quote.status}` }), {
        status: 409,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Expiry gate (Odoo parity: an expired quote can no longer be signed).
    // valid_until is a DATE — the quote is valid through that day, expired the day after.
    const today = (await businessToday(supabase));
    if (body.action === 'accept' && quote.valid_until && quote.valid_until < today) {
      return new Response(
        JSON.stringify({
          error: `This quote expired on ${quote.valid_until} — contact us for a renewed offer`,
          code: 'quote_expired',
          expired_on: quote.valid_until,
        }),
        { status: 410, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const ip =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip') ||
      null;

    // ── The lines the customer is signing ────────────────────────────────────
    // Until this fix the hash below covered `quote.line_items ?? []`. For every
    // quote whose lines live in the `quote_items` TABLE — the agent/MCP path,
    // template- and deal-derived quotes, quotes sent by comms-send — that is
    // literally the empty list, and the stored hash was the digest of a document
    // with NO PRICE IN IT. The certificate page meanwhile told the reader that a
    // matching hash proves the document is unaltered. Anyone could rewrite every
    // line and the "proof" still matched. A legal artifact that lies is worse
    // than a missing one.
    //
    // Resolved here with the one shared rule (table wins, JSONB is the
    // fallback) — the same rule `get_public_quote` renders the customer's page
    // with, so the hash covers the document that was actually READ.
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

    // FAIL CLOSED on ACCEPT. Refusing to sign is recoverable; a signature whose
    // evidence silently excludes the price is not.
    //
    // A DECLINE is not gated: nobody later disputes the price of an offer that
    // was turned down, and refusing the decline would trap the customer with a
    // quote they cannot answer. It simply gets no hash (below) rather than a
    // hash over a list we could not account for.
    if (!resolved.ok && body.action === 'accept') {
      console.error('quote-sign refused: %s (quote %s)', resolved.code, quote.quote_number, itemsErr);
      return new Response(
        JSON.stringify({ error: resolved.reason, code: resolved.code }),
        { status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    // Content hash: SHA-256 of the canonical quote content at signing time —
    // durable tamper-evidence stored on the signature row and shown on the
    // certificate. Stored as `<alg>:<hex>` so a signature always declares what
    // its digest covers; bare-hex rows are the pre-2026-08-23 hashes that did
    // not cover the lines, and are never recomputed. NULL where the lines could
    // not be resolved at all — an absent hash is honest, an empty-list hash is not.
    const contentHash = resolved.ok
      ? `${QUOTE_CONTENT_HASH_ALG}:${await sha256Hex(
          buildQuoteSignaturePayload({ quote, lines: resolved.lines }),
        )}`
      : null;

    // 2) Record signature
    const { error: sigErr } = await supabase.from('quote_signatures').insert({
      quote_id: quote.id,
      action: body.action,
      signer_name: body.signer_name,
      signer_email: body.signer_email,
      signature_data: body.signature_data ?? body.signer_name,
      signature_image: sanitizeSignatureImage(body.signature_image),
      content_hash: contentHash,
      comment: body.comment ?? null,
      ip_address: ip,
      user_agent: body.user_agent ?? req.headers.get('user-agent') ?? null,
    });
    if (sigErr) throw sigErr;

    // 3) Update quote status
    const updates: Record<string, unknown> = {};
    const nowIso = new Date().toISOString();
    if (body.action === 'accept') {
      updates.status = 'accepted';
      updates.accepted_at = nowIso;
    } else {
      updates.status = 'rejected';
      updates.rejected_at = nowIso;
    }
    const { error: updErr } = await supabase.from('quotes').update(updates).eq('id', quote.id);
    if (updErr) throw updErr;

    // 4) Audit log
    await supabase.from('audit_logs').insert({
      action: `quote.${body.action}`,
      entity_type: 'quote',
      entity_id: quote.id,
      metadata: {
        quote_number: quote.quote_number,
        signer_name: body.signer_name,
        signer_email: body.signer_email,
        total_cents: quote.total_cents,
        currency: quote.currency,
        content_hash: contentHash,
        // What the hash covered, in the clear: how many lines and from which
        // store. An audit entry that names its own scope needs no archaeology.
        signed_line_count: resolved.ok ? resolved.lines.length : null,
        signed_line_source: resolved.ok ? resolved.origin : resolved.code,
      },
    });

    let invoice: any = null;

    // Accept behavior is a business-model choice, not a universal truth.
    // 'invoice' (default) is Quote-to-Cash: accept → draft invoice → Pay now
    // on the quote page — right for straightforward service sales.
    // 'contract' is the two-step model: accept expresses intent, the binding
    // moment is the agreement signature, and invoicing follows delivery.
    // An infrastructure customer who accepts a quote and is immediately asked
    // to pay the full amount has skipped the entire contract stage.
    const { data: qsettings } = await supabase
      .from('site_settings')
      .select('value')
      .eq('key', 'quotes')
      .maybeSingle();
    const acceptBehavior =
      ((qsettings?.value as any)?.accept_behavior as string) === 'contract'
        ? 'contract' : 'invoice';

    // 5) On accept → auto-create invoice (Quote-to-Cash close)
    // `resolved.ok` is implied by reaching here with action=accept (the gate
    // above returned otherwise); naming it keeps the line resolution provably
    // present rather than defaulted.
    if (acceptBehavior === 'invoice' && body.action === 'accept' && resolved.ok && !quote.converted_to_invoice_id && !quote.invoice_id) {
      // Canonical INV-YYYY-NNNNN series (matches manage_invoice / convert_to_invoice /
      // send_invoice_for_order). The old INV-${count+1} scheme diverged in format AND
      // counted every invoice-row series (SUB-/CN-/POS-/CTR-), breaking sequential
      // customer-invoice numbering. Fixed in the same 2026-07-09 sweep.
      // The series year is the business's: on 1 Jan 00:30 in Stockholm the UTC
    // year was still last year, numbering a 2027 invoice into the 2026 series.
      // One series, the database's counter (20261117180000) — this function read
      // "the highest so far, plus one" and could answer a number already taken.
      const { data: numbered, error: numErr } = await supabase.rpc('next_document_number', { p_kind: 'invoice', p_prefix: 'INV' });
      if (numErr || !numbered) throw new Error(`Could not allocate an invoice number: ${numErr?.message ?? 'no number returned'}`);
      const invoiceNumber = String(numbered);

      // Default due date: 14 days on the business's calendar.
      const dueDate = addDaysToDate(await businessToday(supabase), 14);

      // The same two-store defect one document downstream: copying
      // `quote.line_items` produced an invoice with the right total and NOT ONE
      // LINE on it for every agent-written quote. Bill the lines that were
      // signed — minus any optional line the customer left unticked.
      const invoiceLines = invoiceLinesForSignedQuote({
        origin: resolved.origin,
        lines: resolved.lines,
        jsonbLines: quote.line_items,
      });

      const { data: inv, error: invErr } = await supabase
        .from('invoices')
        .insert({
          invoice_number: invoiceNumber,
          lead_id: quote.lead_id,
          deal_id: quote.deal_id,
          customer_email: body.signer_email || quote.customer_email || '',
          customer_name: body.signer_name || quote.customer_name || '',
          line_items: invoiceLines,
          subtotal_cents: quote.subtotal_cents,
          tax_rate: quote.tax_rate,
          tax_cents: quote.tax_cents,
          total_cents: quote.total_cents,
          currency: quote.currency,
          notes: quote.notes,
          due_date: dueDate,
          status: 'draft',
          payment_terms: 'Net 14',
        })
        .select()
        .single();

      if (invErr) {
        console.error('Failed to auto-create invoice:', invErr);
      } else {
        invoice = inv;
        await supabase
          .from('quotes')
          .update({
            invoice_id: inv.id,
            converted_to_invoice_id: inv.id,
            converted_at: nowIso,
          })
          .eq('id', quote.id);

        await supabase.from('audit_logs').insert({
          action: 'invoice.auto_created',
          entity_type: 'invoice',
          entity_id: inv.id,
          metadata: {
            from_quote_id: quote.id,
            quote_number: quote.quote_number,
            invoice_number: invoiceNumber,
            total_cents: inv.total_cents,
          },
        });
      }
    }

    // 6) Send confirmation emails (best-effort, non-blocking failures)
    try {
      const siteName = await loadOrgName(supabase, 'our team');

      // The customer's receipt is in the site's language (it was English for
      // everyone); the amount is written the business's way.
      const uiTexts = await loadUiText(supabase);
      const t = resolveUiText(uiTexts.map, uiTexts.siteLang, uiTexts.siteLang);
      const fmt = homeFormat(await loadHome(supabase), uiTexts.siteLang);
      // Per month and once are two prices, never one "Total" (2026-12-16).
      const split = await loadPriceSplit(supabase, quote.id);
      const totals = priceParts(split, 'total_cents', (c) => fmt.money(c, quote.currency), t, quote.total_cents ?? 0);
      const term = termText(t, split, quote.default_term_months);
      const overTerm = termFacts(split, quote.default_term_months, (c) => fmt.money(c, quote.currency), t);

      if (body.action === 'accept') {
        // Customer receipt
        const customerHtml = `<!doctype html><html><body style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f6f7f9;margin:0;padding:24px;color:#111">
  <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;border:1px solid #e6e8ec">
    <h1 style="margin:0 0 8px;font-size:20px">${escapeHtml(t('quote.mail.acceptedHeading', 'Thank you for accepting quote {number}').replace('{number}', quote.quote_number))}</h1>
    <p style="margin:0 0 16px;color:#4b5563">${escapeHtml(t('quote.mail.acceptedBody', 'Hi {name}, we have received your acceptance and our team has been notified.').replace('{name}', body.signer_name))}</p>
    <div style="background:#f9fafb;border:1px solid #e6e8ec;border-radius:8px;padding:16px;margin:16px 0">
      <div style="display:flex;justify-content:space-between;margin-bottom:6px"><span style="color:#6b7280">${escapeHtml(t('quote.mail.quoteLabel', 'Quote'))}</span><strong>${escapeHtml(quote.quote_number)}</strong></div>
      <div style="display:flex;justify-content:space-between;margin-bottom:6px"><span style="color:#6b7280">${escapeHtml(t('quote.mail.totalLabel', 'Total'))}</span><strong style="text-align:right">${totals.map(escapeHtml).join('<br/>')}</strong></div>
      ${overTerm.map((f) => `<div style="display:flex;justify-content:space-between;margin-bottom:6px"><span style="color:#6b7280">${escapeHtml(f.label)}</span><strong>${escapeHtml(f.value)}</strong></div>`).join('')}
      ${invoice ? `<div style="display:flex;justify-content:space-between"><span style="color:#6b7280">${escapeHtml(t('quote.mail.invoiceLabel', 'Invoice'))}</span><strong>${escapeHtml(invoice.invoice_number)}</strong></div>` : ''}
    </div>
    ${invoice ? `<p style="margin:16px 0 0;color:#4b5563">${escapeHtml(t('quote.mail.invoiceFollows', 'An invoice ({number}) will be issued shortly. You will receive it separately.').replace('{number}', invoice.invoice_number))}</p>` : ''}
    <hr style="border:none;border-top:1px solid #e6e8ec;margin:24px 0"/>
    <p style="margin:0;font-size:12px;color:#9ca3af">${escapeHtml(t('mail.sentBy', 'Sent by {business}').replace('{business}', siteName))}</p>
  </div>
</body></html>`;

        await supabase.functions.invoke('email-send', {
          body: {
            to: body.signer_email,
            subject: t('quote.mail.acceptedSubject', 'Thank you — quote {number} accepted').replace('{number}', quote.quote_number),
            html: customerHtml,
          },
        });
      }

      // The business is told in the site's language (admin-notice.ts), to every
      // admin from user_roles — it was English, to the first five profiles.
      await sendAdminNotice(supabase, {
        kind: 'quote.answered',
        quote: {
          quote_number: quote.quote_number,
          accepted: body.action === 'accept',
          signer_name: body.signer_name,
          signer_email: body.signer_email,
          total: totals.join(' + '),
          term,
          comment: body.comment ?? null,
          invoice_number: invoice?.invoice_number ?? null,
        },
      }, 'quote-sign');
    } catch (emailErr) {
      console.error('Email notification failed (non-fatal):', emailErr);
    }

    return new Response(
      JSON.stringify({ success: true, action: body.action, invoice }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    console.error('quote-sign error:', err);
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});
