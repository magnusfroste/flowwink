-- Avtalet ärver offertens månadspris, vem som än skapar det (2026-12-15).
--
-- Tjänsten som föds av en signatur tar sitt pris från contracts.billing_*
-- (create_subscription_from_contract). Admin räknade fram det ur offerten i
-- webbläsaren (deriveContractBilling); en agent som skapade samma order fick
-- priset i texten men ett tomt fält, och kunden fick en tjänst för 0 kr.
-- Regeln är radens: ett avtal som pekar på en offert och inte säger vad det
-- fakturerar får offertens återkommande avgift. Ett angivet belopp rörs aldrig.
-- billing_enabled lämnas som det är: när faktureringen börjar är en persons beslut.
--
-- Befintliga avtal ändras inte. Idempotent.

-- The recurring fee of what was agreed, excl. VAT, per period: one cadence keeps
-- it, month and year together read per month. Which lines count and where a
-- line's cadence lives is the same as in _contract_quote_lines, which prints
-- them; the arithmetic is deriveContractBilling's (src/lib/recurring-value.ts).
-- No row when nothing recurs.
CREATE OR REPLACE FUNCTION public._quote_recurring_fee(p_quote_id uuid)
RETURNS TABLE (amount_cents bigint, billing_interval text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  WITH items AS (
    SELECT qi.line_subtotal_cents::numeric AS cents,
           CASE WHEN p.type::text = 'recurring' THEN COALESCE(p.billing_interval, 'month') ELSE 'one_time' END AS cadence
      FROM public.quote_items qi
      LEFT JOIN public.products p ON p.id = qi.product_id
     WHERE qi.quote_id = p_quote_id AND (NOT qi.is_optional OR qi.selected_by_customer)
  ), lines AS (
    SELECT cents, cadence FROM items
    UNION ALL
    SELECT round(COALESCE(NULLIF(li->>'qty', ''), NULLIF(li->>'quantity', ''), '1')::numeric
                 * COALESCE(NULLIF(li->>'unit_price_cents', ''), '0')::numeric
                 * (1 - LEAST(100, GREATEST(0, COALESCE(NULLIF(li->>'discount_pct', ''), '0')::numeric)) / 100)),
           li->>'recurrence'
      FROM public.quotes q
      CROSS JOIN LATERAL jsonb_array_elements(
        CASE WHEN jsonb_typeof(q.line_items) = 'array' THEN q.line_items ELSE '[]'::jsonb END) li
     WHERE q.id = p_quote_id AND NOT EXISTS (SELECT 1 FROM items)
  ), fee AS (
    SELECT count(DISTINCT cadence) AS cadences, min(cadence) AS cadence, sum(cents) AS per_period,
           sum(CASE cadence WHEN 'year' THEN round(cents / 12) ELSE cents END) AS per_month
      FROM lines WHERE cadence IN ('month', 'year')
  )
  SELECT (CASE WHEN cadences = 1 THEN per_period ELSE per_month END)::bigint,
         CASE WHEN cadences = 1 THEN cadence ELSE 'month' END
    FROM fee WHERE cadences > 0 AND per_period > 0;
$$;
REVOKE ALL ON FUNCTION public._quote_recurring_fee(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._quote_recurring_fee(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.contract_bills_what_the_quote_says()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_fee record;
BEGIN
  -- An amount is copied only within one currency; 100 EUR is not 100 SEK.
  SELECT f.amount_cents, f.billing_interval INTO v_fee
    FROM public.quotes q CROSS JOIN LATERAL public._quote_recurring_fee(q.id) f
   WHERE q.id = NEW.quote_id AND upper(COALESCE(q.currency, NEW.currency)) = upper(NEW.currency);
  IF FOUND THEN
    NEW.billing_amount_cents := v_fee.amount_cents;
    NEW.billing_interval := v_fee.billing_interval;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.contract_bills_what_the_quote_says() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS contracts_billing_from_quote ON public.contracts;
CREATE TRIGGER contracts_billing_from_quote
  BEFORE INSERT ON public.contracts
  FOR EACH ROW WHEN (NEW.quote_id IS NOT NULL AND NEW.billing_amount_cents IS NULL)
  EXECUTE FUNCTION public.contract_bills_what_the_quote_says();

NOTIFY pgrst, 'reload schema';
