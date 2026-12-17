// Contract billing sweep — run by hand from an agreement's Billing panel.
// 1. Generates the invoices that are due (run_contract_billing). The customer's
//    mail follows contract.invoiced.
// 2. Sends the payment reminders that are due — the same sweep the morning
//    automation runs (comms-send, kind invoice_reminders). Which invoice is
//    due is one rule in the database (claim_contract_invoice_reminders); this
//    function had a loop and an English mail of its own until 2026-12-17, and
//    no schedule called it.
import { requireScheduledCaller } from "../_shared/edge-auth.ts";
import { getServiceClient } from "../_shared/supabase-clients.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  // A scheduled function: the service key, a staff session or the database's
  // x-cron-secret (_shared/edge-auth.ts requireScheduledCaller, 2026-11-09).
  const scheduledRefusal = await requireScheduledCaller(req, getServiceClient(), "contract-billing-cron", corsHeaders);
  if (scheduledRefusal) return scheduledRefusal;

  const supabase = getServiceClient();
  const results: Record<string, unknown> = { run_at: new Date().toISOString() };

  try {
    // ── 1) Invoicing ──────────────────────────────────────
    // One sweep, in the database: it knows which agreements have a delivered
    // service to invoice.
    const { data: swept, error: sweepErr } = await supabase.rpc("run_contract_billing");
    if (sweepErr) throw sweepErr;
    const sweep = (swept ?? {}) as { candidates?: number; succeeded?: number; failed?: number; results?: unknown[] };
    results.invoicing = {
      candidates: sweep.candidates ?? 0,
      succeeded: sweep.succeeded ?? 0,
      failed: sweep.failed ?? 0,
      details: sweep.results ?? [],
    };

    // ── 2) Payment reminders ──────────────────────────────
    const res = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/comms-send?kind=invoice_reminders`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}` },
      body: "{}",
    });
    const sent = (await res.json().catch(() => ({}))) as {
      reminders_sent?: number; reminders_failed?: number; results?: unknown[]; held?: unknown[]; hint?: string; error?: string;
    };
    results.reminders = {
      succeeded: sent.reminders_sent ?? 0,
      failed: sent.reminders_failed ?? 0,
      details: sent.results ?? [],
      held: sent.held ?? [],
      ...(sent.hint || sent.error ? { note: sent.hint ?? sent.error } : {}),
    };

    return new Response(JSON.stringify({ ok: true, ...results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    return new Response(
      JSON.stringify({ ok: false, error: e instanceof Error ? e.message : String(e) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
