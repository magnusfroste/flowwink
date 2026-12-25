-- Affärsraden bär sin variant (2026-12-25).
--
-- En produkt säljs i varianter (Trusted Core, Gold …), och offertraden, avtalets
-- rad och tjänsten bär `variant_id` — men affärens rad hade ingenstans att hålla
-- den. Genomgången av kedjan på Optic (2026-12-24): affären såldes som "Internet
-- Services – Trusted Core Internet", och tjänsten visste varianten bara som text.
--
-- 1. En affärsrad får `variant_id`. Raden själv vägrar en variant som inte är
--    radens produkts, vem som än skriver (agent, admin, offertens återskrivning).
-- 2. Offertens rader tillbaka till affären (`_quote_lines_for_deal`, när offerten
--    skickas eller godkänns) tar med varianten.
--
-- Läsarna efter affären (_contract_agreed_lines, _quote_service_lines) läser redan
-- `li->>'variant_id'` med samma kontroll. Befintliga affärer rörs inte. Idempotent.

-- ── 1. Raden vägrar en främmande variant ────────────────────────────────────
CREATE OR REPLACE FUNCTION public.deal_line_variant_is_its_products()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_bad jsonb;
BEGIN
  IF jsonb_typeof(NEW.line_items) IS DISTINCT FROM 'array' THEN
    RETURN NEW;
  END IF;
  SELECT li INTO v_bad
    FROM jsonb_array_elements(NEW.line_items) li
   WHERE jsonb_typeof(li) = 'object'
     AND NULLIF(li->>'variant_id', '') IS NOT NULL
     AND (li->>'variant_id' !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
          OR NOT EXISTS (
            SELECT 1 FROM public.product_variants v
             WHERE v.id::text = lower(li->>'variant_id')
               AND v.product_id::text = lower(COALESCE(li->>'product_id', ''))))
   LIMIT 1;
  IF v_bad IS NOT NULL THEN
    RAISE EXCEPTION 'A deal line''s variant_id is one of the line''s product''s variants (manage_variant list); this one is not: %', v_bad
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.deal_line_variant_is_its_products() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS a_deal_line_variant_is_its_products ON public.deals;
CREATE TRIGGER a_deal_line_variant_is_its_products
  BEFORE INSERT OR UPDATE OF line_items ON public.deals
  FOR EACH ROW EXECUTE FUNCTION public.deal_line_variant_is_its_products();

-- ── 2. Offertens rader tillbaka till affären, med varianten ─────────────────
CREATE OR REPLACE FUNCTION public._quote_lines_for_deal(p_quote_id uuid)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  WITH items AS (
    SELECT row_number() OVER (ORDER BY qi.position, qi.created_at, qi.id) AS n,
           jsonb_strip_nulls(jsonb_build_object(
             'description', NULLIF(left(btrim(split_part(btrim(COALESCE(qi.description, ''), E' \t\r\n'), E'\n', 1), E' \t\r'), 200), ''),
             'qty', trim_scale(qi.quantity),
             'unit_price_cents', qi.unit_price_cents,
             'discount_pct', NULLIF(trim_scale(qi.discount_pct), 0),
             'product_id', qi.product_id,
             'variant_id', qv.id,
             'recurrence', CASE WHEN p.type::text = 'recurring'
                                THEN CASE WHEN p.billing_interval = 'year' THEN 'year' ELSE 'month' END
                                ELSE 'one_time' END,
             'unit_price_locked', true)) AS li
      FROM public.quote_items qi
      LEFT JOIN public.products p ON p.id = qi.product_id
      LEFT JOIN public.product_variants qv ON qv.id = qi.variant_id AND qv.product_id = qi.product_id
     WHERE qi.quote_id = p_quote_id AND (NOT qi.is_optional OR qi.selected_by_customer)
  ), kept AS (
    SELECT e.n,
           jsonb_strip_nulls(jsonb_build_object(
             'description', NULLIF(left(btrim(split_part(btrim(COALESCE(e.li->>'description', ''), E' \t\r\n'), E'\n', 1), E' \t\r'), 200), ''),
             'qty', COALESCE(NULLIF(e.li->>'qty', ''), NULLIF(e.li->>'quantity', ''), '1')::numeric,
             'unit_price_cents', COALESCE(NULLIF(e.li->>'unit_price_cents', ''), '0')::numeric,
             'discount_pct', NULLIF(LEAST(100, GREATEST(0, COALESCE(NULLIF(e.li->>'discount_pct', ''), '0')::numeric)), 0),
             'product_id', p.id,
             'variant_id', v.id,
             'recurrence', CASE WHEN e.li->>'recurrence' IN ('month', 'year') THEN e.li->>'recurrence' ELSE 'one_time' END,
             'unit_price_locked', true)) AS li
      FROM public.quotes q
      CROSS JOIN LATERAL jsonb_array_elements(
        CASE WHEN jsonb_typeof(q.line_items) = 'array' THEN q.line_items ELSE '[]'::jsonb END) WITH ORDINALITY AS e(li, n)
      LEFT JOIN public.products p ON p.id::text = e.li->>'product_id'
      LEFT JOIN public.product_variants v ON v.id::text = lower(e.li->>'variant_id') AND v.product_id = p.id
     WHERE q.id = p_quote_id AND NOT EXISTS (SELECT 1 FROM items)
  )
  SELECT COALESCE(jsonb_agg(u.li ORDER BY u.n), '[]'::jsonb)
    FROM (SELECT n, li FROM items UNION ALL SELECT n, li FROM kept) u;
$$;
REVOKE ALL ON FUNCTION public._quote_lines_for_deal(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._quote_lines_for_deal(uuid) TO service_role;
