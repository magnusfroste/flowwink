// The customer is told that their service is delivered (2026-12-17).
//
// A signed agreement starts its services "waiting for delivery"; marking one
// delivered starts the invoicing. The customer's first word about the delivery
// was the invoice. Now the automation "Delivery notice to the customer" runs
// this on subscription.delivered — whoever marked the service delivered.
//
// One mail per service, claimed before the send (delivery_notice_sent_at) and
// given back when nothing went out. Never in hindsight: a delivery day entered
// more than three days back is a correction of the records, not news. The
// words are visitor texts (service.mail.*) in the agreement's language.
import { getServiceClient } from '../_shared/supabase-clients.ts';
import { loadOrgName } from '../_shared/org-name.ts';
import { resolveUiText } from '../_shared/locale/ui-text.ts';
import { agreementLanguage, customerLanguage, loadUiText } from '../_shared/locale/load-ui-text.ts';
import { homeFormat } from '../_shared/locale/home.ts';
import { loadHome } from '../_shared/locale/load-home.ts';
import { resolveSiteUrl } from '../_shared/site-url.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface Body { subscription_id?: string; resend?: boolean }

function escapeHtml(s: string) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

const json = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

/** A delivery day entered later than this is not news to the customer. */
const NEWS_DAYS = 3;
const LONG_DATE = { year: 'numeric', month: 'long', day: 'numeric' } as const;

export const handler = async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  const supabase = getServiceClient();
  // What this call has claimed — given back if nothing was sent, so a later call still can.
  let release: (() => Promise<void>) | null = null;
  try {
    const body: Body = await req.json();
    const id = body.subscription_id ? String(body.subscription_id) : '';
    if (!id) return json({ error: 'subscription_id is required', code: 'MISSING_REQUIRED_PARAMETER' }, 400);

    const { data: service, error: sErr } = await supabase.from('subscriptions')
      .select('id, status, product_name, customer_email, customer_name, billing_contact_email, partner_id, contract_id, delivered_on, delivery_notice_sent_at')
      .eq('id', id).maybeSingle();
    if (sErr) throw new Error(`Could not read the service: ${sErr.message}`);
    if (!service) return json({ error: `No service with id ${id}`, code: 'NOT_FOUND', found: false }, 404);

    const skipped = (reason: string) => json({ success: true, skipped: reason, subscription_id: service.id });
    if (!service.delivered_on) return skipped('not_delivered');
    if (!['active', 'trialing', 'past_due'].includes(String(service.status))) return skipped('service_not_running');
    const to = String(service.customer_email ?? '').trim();
    if (!to) return skipped('no_customer_email');
    if (service.delivery_notice_sent_at && !body.resend) return skipped('already_told');

    const { data: today, error: dErr } = await supabase.rpc('platform_today');
    if (dErr) throw new Error(`Could not read today's date: ${dErr.message}`);
    const daysAgo = Math.round((Date.parse(`${String(today)}T00:00:00Z`) - Date.parse(`${service.delivered_on}T00:00:00Z`)) / 86_400_000);
    if (daysAgo > NEWS_DAYS && !body.resend) return skipped('delivered_long_ago');

    // Claim the notice: of two calls for the same service, one sends.
    const claim = supabase.from('subscriptions').update({ delivery_notice_sent_at: new Date().toISOString() }).eq('id', service.id);
    const { data: won, error: cErr } = await (body.resend ? claim : claim.is('delivery_notice_sent_at', null)).select('id');
    if (cErr) throw new Error(`Could not claim the delivery notice: ${cErr.message}`);
    if (!won?.length) return skipped('already_told');
    const previous = service.delivery_notice_sent_at;
    release = async () => {
      const { error } = await supabase.from('subscriptions').update({ delivery_notice_sent_at: previous }).eq('id', service.id);
      if (error) console.error('[service-delivered] could not release the notice:', error.message);
    };

    let contract: { contract_number: string | null; template_id: string | null; partner_id: string | null; billing_enabled: boolean | null } | null = null;
    if (service.contract_id) {
      const { data, error } = await supabase.from('contracts')
        .select('contract_number, template_id, partner_id, billing_enabled').eq('id', service.contract_id).maybeSingle();
      if (error) throw new Error(`Could not read the agreement: ${error.message}`);
      contract = data;
    }

    const texts = await loadUiText(supabase);
    const lang = (contract ? await agreementLanguage(supabase, contract) : await customerLanguage(supabase, { partnerId: service.partner_id })) || texts.siteLang;
    const t = resolveUiText(texts.map, lang, texts.siteLang);
    const fmt = homeFormat(await loadHome(supabase), lang, { audience: 'customer' });
    const orgName = await loadOrgName(supabase, 'our team');
    const origin = await resolveSiteUrl(supabase);
    const name = String(service.customer_name ?? '').trim();
    const values: Record<string, string> = {
      service: String(service.product_name ?? '').trim() || t('service.mail.yourService', 'Your service'),
      date: fmt.date(service.delivered_on, LONG_DATE),
      number: String(contract?.contract_number ?? ''),
      business: orgName,
      name,
    };
    const fill = (s: string) => s.replace(/\{(\w+)\}/g, (m, k) => values[k] ?? m);

    const subject = fill(t('service.mail.deliveredSubject', 'Delivered: {service}'));
    const lines = [
      name ? fill(t('service.mail.greetingNamed', 'Hello {name},')) : t('service.mail.greeting', 'Hello,'),
      fill(t('service.mail.deliveredLead', '{service} is delivered as of {date}.')),
      values.number ? fill(t('service.mail.agreement', 'It is part of agreement {number}.')) : '',
      contract?.billing_enabled ? t('service.mail.invoicedFrom', 'It is invoiced from that day, as the agreement says.') : '',
      t('service.mail.reply', 'Reply to this e-mail if something does not work as expected.'),
    ].filter(Boolean);
    const portal = origin
      ? `<p style="margin:16px 0 0"><a href="${escapeHtml(`${origin}/account`)}">${escapeHtml(t('service.mail.portal', 'See your services, agreements and invoices'))}</a></p>`
      : '';
    const html = `${lines.map((l) => `<p style="margin:0 0 12px">${escapeHtml(l)}</p>`).join('\n')}
      ${portal}
      <p style="margin:16px 0 0">${escapeHtml(orgName)}</p>`;

    const { data: sendData, error: sendErr } = await supabase.functions.invoke('email-send', {
      body: {
        to,
        subject,
        html,
        locale: lang,
        expects_reply: true,
        source: 'service_delivered',
        tags: { kind: 'service_delivered', subscription_id: service.id, ...(service.contract_id ? { contract_id: service.contract_id } : {}) },
      },
    });
    if (sendErr) throw new Error(sendErr.message || 'email-send failed');
    if (!sendData?.success) throw new Error(sendData?.error || 'email-send returned failure');
    release = null;

    return json({ success: true, sent: 'delivered', emailed_to: to, subscription_id: service.id, delivered_on: service.delivered_on, provider: sendData.provider });
  } catch (error) {
    if (release) await release();
    const message = error instanceof Error ? error.message : 'Unknown error';
    console.error('[service-delivered]', message);
    return json({ error: message }, 500);
  }
};
