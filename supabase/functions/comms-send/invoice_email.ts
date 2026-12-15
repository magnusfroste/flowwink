// Send an invoice to the customer via the provider-agnostic `email-send` router.
// Includes PDF attachment + link to public payment page.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { getServiceClient } from '../_shared/supabase-clients.ts';
import { renderTemplate } from '../_shared/template-render.ts';
import { homeFormat, type HomeFormat } from '../_shared/locale/home.ts';
import { loadHome } from '../_shared/locale/load-home.ts';
import { loadOrgName } from '../_shared/org-name.ts';
import { resolveSiteUrl } from '../_shared/site-url.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface Body {
  invoice_id: string;
  /** The link in the mail. Given by whoever presses Send; a call without it (the skill send_contract_invoice) mails once. */
  public_url?: string;
  resend?: boolean;
  reminder?: boolean;
  custom_message?: string;
}

/** Numeric date, as invoices write it: 2026-07-03 in sv-SE and en-SE, 03/07/2026 in en-GB. */
const NUMERIC_DATE = { year: 'numeric', month: '2-digit', day: '2-digit' } as const;

function escapeHtml(s: string) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

function buildHtml(opts: {
  invoice: any;
  url: string;
  reminder: boolean;
  custom: string;
  siteName: string;
  fmt: HomeFormat;
}) {
  const { fmt, invoice, url, reminder, custom, siteName } = opts;
  const currency = invoice.currency;
  const total = fmt.money(invoice.total_cents, currency);
  const subtotal = fmt.money(invoice.subtotal_cents, currency);
  const tax = fmt.money(invoice.tax_cents, currency);
  const dueDate = invoice.due_date ? fmt.date(invoice.due_date, NUMERIC_DATE) : null;
  const heading = reminder ? `Reminder: Invoice ${invoice.invoice_number}` : `Invoice ${invoice.invoice_number}`;
  const intro = reminder
    ? `This is a friendly reminder that the invoice below is awaiting payment.`
    : `Please find your invoice attached. You can also view and pay it online.`;

  const items = Array.isArray(invoice.line_items) ? invoice.line_items : [];
  const itemRows = items.map((it: any) => {
    const qty = Number(it.qty ?? it.quantity ?? 1);
    const unit = Number(it.unit_price_cents ?? 0);
    const lineTotal = qty * unit;
    return `
    <tr>
      <td style="padding:8px 0;border-bottom:1px solid #eef0f3;font-size:13px;vertical-align:top">
        <div>${escapeHtml(it.description || '')}</div>
        <div style="color:#6b7280;font-size:11px;margin-top:2px">${qty} × ${fmt.money(unit, currency)}</div>
      </td>
      <td style="padding:8px 0;border-bottom:1px solid #eef0f3;text-align:right;font-family:ui-monospace,monospace;font-size:13px;white-space:nowrap;vertical-align:top">
        ${fmt.money(lineTotal, currency)}
      </td>
    </tr>`;
  }).join('');

  const itemsBlock = items.length > 0 ? `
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
      <div style="display:flex;justify-content:space-between;margin-bottom:6px"><span style="color:#6b7280">Invoice</span><strong>${invoice.invoice_number}</strong></div>
      ${itemsBlock}
      <div style="display:flex;justify-content:space-between;margin-top:8px;font-size:13px"><span style="color:#6b7280">Subtotal</span><span style="font-family:ui-monospace,monospace">${subtotal}</span></div>
      <div style="display:flex;justify-content:space-between;font-size:13px"><span style="color:#6b7280">Tax</span><span style="font-family:ui-monospace,monospace">${tax}</span></div>
      <div style="display:flex;justify-content:space-between;margin-top:6px;border-top:1px solid #e6e8ec;padding-top:6px"><strong>Total</strong><strong style="font-family:ui-monospace,monospace">${total}</strong></div>
      ${dueDate ? `<div style="display:flex;justify-content:space-between;margin-top:8px;font-size:12px;color:#6b7280"><span>Due</span><span>${dueDate}</span></div>` : ''}
    </div>
    <div style="text-align:center;margin:24px 0">
      <a href="${url}" style="display:inline-block;background:#111;color:#fff;text-decoration:none;padding:12px 24px;border-radius:8px;font-weight:600">View &amp; pay invoice</a>
    </div>
    <p style="margin:16px 0 0;font-size:12px;color:#6b7280;word-break:break-all">Or copy this link: <br/>${url}</p>
    <hr style="border:none;border-top:1px solid #e6e8ec;margin:24px 0"/>
    <p style="margin:0;font-size:12px;color:#9ca3af">Sent by ${escapeHtml(siteName)}</p>
  </div>
</body></html>`;
}

// Moved VERBATIM from supabase/functions/send-invoice-email/index.ts (edge-surface B2).
export async function handler(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  const supabase = getServiceClient();
  // What this call has claimed: given back if nothing was sent, so a later call still can.
  let claimed: string | null = null;
  try {
    const body: Body = await req.json();
    if (!body.invoice_id) {
      return new Response(JSON.stringify({ error: 'invoice_id required', code: 'MISSING_REQUIRED_PARAMETER' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: invoice, error: invErr } = await supabase
      .from('invoices')
      .select('*, leads(name, email)')
      .eq('id', body.invoice_id)
      .single();
    if (invErr || !invoice) throw new Error(invErr?.message || 'Invoice not found');

    const recipientEmail = invoice.customer_email || invoice.leads?.email;
    const recipientName = invoice.customer_name || invoice.leads?.name;

    // Nobody pressed Send: the mail goes once, and only for an invoice that stands.
    let publicUrl = body.public_url ?? '';
    if (!publicUrl) {
      const answer = (extra: Record<string, unknown>) => new Response(
        JSON.stringify({ invoice_id: invoice.id, invoice_number: invoice.invoice_number, ...extra }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      const refused = (hint: string) => answer({ status: 'refused', code: 'INVALID_INPUT', retryable: false, hint });
      if (['draft', 'cancelled'].includes(invoice.status)) return answer({ success: true, skipped: `invoice_is_${invoice.status}` });
      if (invoice.emailed_at && !body.resend) return answer({ success: true, skipped: 'already_mailed' });
      if (!recipientEmail) return refused('The invoice has no customer e-mail, so nobody was mailed. Give the agreement a counterparty e-mail, and send this invoice from its page.');
      const origin = await resolveSiteUrl(supabase);
      if (!origin || !invoice.public_token) return refused('Public Site URL is not configured (Admin → Site Settings → General), so no link to the invoice could be made and nobody was mailed.');
      publicUrl = `${origin}/invoice/${invoice.public_token}`;

      const claim = supabase.from('invoices').update({ emailed_at: new Date().toISOString() }).eq('id', invoice.id);
      const { data: won, error: claimErr } = await (body.resend ? claim : claim.is('emailed_at', null)).select('id');
      if (claimErr) throw new Error(`Could not claim the invoice: ${claimErr.message}`);
      if (!won?.length) return answer({ success: true, skipped: 'already_mailed' });
      if (!invoice.emailed_at) claimed = invoice.id;
    }
    if (!recipientEmail) throw new Error('Invoice has no customer_email and lead has no email');

    if (!invoice.customer_email && recipientEmail) {
      await supabase.from('invoices')
        .update({ customer_email: recipientEmail, customer_name: recipientName })
        .eq('id', invoice.id);
    }

    const siteName = await loadOrgName(supabase, 'our team');

    const { data: integ } = await supabase
      .from('site_settings').select('value').eq('key', 'integrations').maybeSingle();
    const invCfg = ((integ?.value as any)?.invoices ?? {}) as { fromOverride?: string; replyTo?: string };

    // Generate PDF as attachment
    let pdfBase64: string | undefined;
    try {
      const pdfResp = await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/generate-invoice-pdf`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`,
        },
        body: JSON.stringify({ invoice_id: invoice.id }),
      });
      if (pdfResp.ok) {
        const pdfBytes = new Uint8Array(await pdfResp.arrayBuffer());
        // base64 encode
        let binary = '';
        const chunk = 0x8000;
        for (let i = 0; i < pdfBytes.length; i += chunk) {
          binary += String.fromCharCode.apply(null, Array.from(pdfBytes.subarray(i, i + chunk)) as any);
        }
        pdfBase64 = btoa(binary);
      } else {
        console.warn('[send-invoice-email] PDF generation failed:', pdfResp.status);
      }
    } catch (pdfErr) {
      console.warn('[send-invoice-email] PDF fetch error:', pdfErr);
    }

    // ── Mallen är sajtinnehåll, på mottagarens språk ─────────────────────
    // Samma räls som offerten/avtalet: mottagarens språk från parten, mallen
    // via stegen (exakt tagg → samma språk → sajtens standard → NÅGON aktiv),
    // gamla HTML:en som Law 4-fallback. ALL språktext bor i mallen; koden
    // prerendrar bara data. Villkorsdelar ({{#due_date}}, {{#items_rows}})
    // stryks av motorn när variabeln är tom.
    let recipientLang: string | null = null;
    if (invoice.partner_id) {
      const { data: langRow, error: langErr } = await supabase.rpc('partner_language', { p_partner_id: invoice.partner_id });
      if (langErr) console.warn('[send-invoice-email] could not read the recipient language:', langErr.message);
      recipientLang = (langRow as { lang?: string } | null)?.lang ?? null;
    }
    const templateKind = body.reminder ? 'invoice_reminder' : 'invoice_email';
    const { data: resolvedTpl, error: tplErr } = await supabase.rpc('resolve_email_template', {
      p_name: templateKind,
      p_locale: recipientLang,
    });
    if (tplErr) console.warn('[send-invoice-email] template lookup failed — using built-in fallback:', tplErr.message);
    const tpl = resolvedTpl as { ok?: boolean; html?: string; subject?: string; locale?: string } | null;

    let html: string;
    let subject: string;
    const home = await loadHome(supabase);
    if (tpl?.ok && tpl.html) {
      // Amounts and dates in the template's language, in the business's region.
      const fmt = homeFormat(home, tpl.locale ?? recipientLang);
      const currency = invoice.currency;
      const items = Array.isArray(invoice.line_items) ? invoice.line_items : [];
      const itemsRows = items.map((it: any) => {
        const qty = Number(it.qty ?? it.quantity ?? 1);
        const unit = Number(it.unit_price_cents ?? 0);
        return `
    <tr>
      <td style="padding:8px 0;border-bottom:1px solid #eef0f3;font-size:13px;vertical-align:top">
        <div>${escapeHtml(it.description || '')}</div>
        <div style="color:#6b7280;font-size:11px;margin-top:2px">${qty} × ${fmt.money(unit, currency)}</div>
      </td>
      <td style="padding:8px 0;border-bottom:1px solid #eef0f3;text-align:right;font-family:ui-monospace,monospace;font-size:13px;white-space:nowrap;vertical-align:top">${fmt.money(qty * unit, currency)}</td>
    </tr>`;
      }).join('');
      const vars: Record<string, string> = {
        invoice_number: String(invoice.invoice_number ?? ''),
        site_name: escapeHtml(siteName),
        items_rows: itemsRows,
        subtotal: fmt.money(invoice.subtotal_cents, currency),
        tax: fmt.money(invoice.tax_cents, currency),
        total: fmt.money(invoice.total_cents, currency),
        due_date: invoice.due_date ? fmt.date(invoice.due_date, NUMERIC_DATE) : '',
        cta_url: publicUrl,
        custom_block: body.custom_message
          ? `<p style="margin:0 0 16px;white-space:pre-wrap">${escapeHtml(body.custom_message)}</p>` : '',
      };
      html = renderTemplate(tpl.html, vars);
      subject = tpl.subject ? renderTemplate(tpl.subject, vars)
        : (body.reminder
            ? `Reminder: Invoice ${invoice.invoice_number} from ${siteName}`
            : `Invoice ${invoice.invoice_number} from ${siteName}`);
      if (recipientLang && tpl.locale && tpl.locale !== recipientLang.toLowerCase()) {
        console.warn(`[send-invoice-email] no ${recipientLang} template for ${templateKind} — sent the ${tpl.locale} one`);
      }
    } else {
      html = buildHtml({
        invoice,
        url: publicUrl,
        reminder: !!body.reminder,
        custom: body.custom_message || '',
        siteName,
        // The built-in mail is English.
        fmt: homeFormat(home, 'en'),
      });
      subject = body.reminder
        ? `Reminder: Invoice ${invoice.invoice_number} from ${siteName}`
        : `Invoice ${invoice.invoice_number} from ${siteName}`;
    }

    const attachments = pdfBase64
      ? [{ filename: `${invoice.invoice_number}.pdf`, content: pdfBase64, contentType: 'application/pdf' }]
      : undefined;

    const { data: sendData, error: sendErr } = await supabase.functions.invoke('email-send', {
      body: {
        to: recipientEmail,
        subject,
        html,
        attachments,
        fromOverride: invCfg.fromOverride,
        replyTo: invCfg.replyTo,
        tags: { kind: body.reminder ? 'invoice_reminder' : 'invoice', invoice_id: invoice.id },
      },
    });
    if (sendErr) throw new Error(sendErr.message || 'email-send failed');
    if (!sendData?.success) throw new Error(sendData?.error || 'email-send returned failure');
    claimed = null;
    if (body.public_url && !body.reminder) {
      const { error: stampErr } = await supabase.from('invoices').update({ emailed_at: new Date().toISOString() }).eq('id', invoice.id);
      if (stampErr) console.warn('[send-invoice-email] sent, but not stamped:', stampErr.message);
    }

    // Mark invoice as sent (only if currently draft)
    if (invoice.status === 'draft') {
      await supabase.from('invoices')
        .update({ status: 'sent', sent_at: new Date().toISOString() })
        .eq('id', invoice.id);
    }

    await supabase.from('audit_logs').insert({
      action: body.reminder ? 'invoice.reminder_sent' : 'invoice.email_sent',
      entity_type: 'invoice',
      entity_id: invoice.id,
      metadata: { provider: sendData.provider, to: recipientEmail, subject, has_pdf: !!pdfBase64 },
    });

    return new Response(JSON.stringify({ success: true, emailed_to: recipientEmail, provider: sendData.provider, has_pdf: !!pdfBase64 }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Unknown error';
    console.error('[send-invoice-email]', msg);
    if (claimed) {
      const { error } = await supabase.from('invoices').update({ emailed_at: null }).eq('id', claimed);
      if (error) console.error('[send-invoice-email] could not release the invoice:', error.message);
    }
    return new Response(JSON.stringify({ error: msg }), {
      status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
}
