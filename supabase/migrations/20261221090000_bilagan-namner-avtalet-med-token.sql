-- An appendix names its agreement with a token (2026-12-21).
--
-- An appendix or a product specification refers to its main agreement. Until
-- now that was written `[HUVUDAVTALETS NUMMER]`: a bracket that looks like
-- something a person must fill in, and the one bracket the rules let pass,
-- because the platform filled it in itself (Magnus: "jag trodde hakparenteser
-- inte fick finnas"). The rule is now one rule: {{…}} is the platform's, […] a
-- person's. An appendix writes `{{contract.number}}`. _render_appendix_body
-- already fills that with the MAIN agreement's number, because an appendix
-- has no number of its own.
--
-- One place still needed to learn it: the public terms page, which shows a
-- product specification with no agreement behind it. That page leaves out the
-- line "Bilaga till Order nr …" for the token as it does for the bracket. A
-- token anywhere else in the text is shown as "…", as the bracket is.
-- `[HUVUDAVTALETS NUMMER]` keeps working, so texts already written need no
-- change.
--
-- Idempotent.

CREATE OR REPLACE FUNCTION public._public_terms_body(p_body text)
RETURNS text
LANGUAGE sql IMMUTABLE SET search_path TO 'public'
AS $$
  SELECT regexp_replace(
           replace(
             regexp_replace(
               regexp_replace(p_body, '^[^\n]{0,60}\[HUVUDAVTALETS NUMMER\][*_.) \t\r]*$\n?\n?', '', 'gn'),
               '^[^\n{]{0,60}\{\{\s*contract\.number\s*\}\}[*_.) \t\r]*$\n?\n?', '', 'gn'),
             '[HUVUDAVTALETS NUMMER]', '…'),
           '\{\{\s*contract\.number\s*\}\}', '…', 'g');
$$;
REVOKE ALL ON FUNCTION public._public_terms_body(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._public_terms_body(text) TO service_role;

-- Proof: pure function, no rows touched.
DO $$
DECLARE
  v text;
BEGIN
  v := public._public_terms_body(E'# Produktspecifikation\n\nBilaga till Order nr {{contract.number}}.\n\nTjänsten levereras.');
  IF v <> E'# Produktspecifikation\n\nTjänsten levereras.' THEN
    RAISE EXCEPTION 'terms page kept the order line with the token: %', v;
  END IF;
  v := public._public_terms_body(E'Bilaga till Order nr [HUVUDAVTALETS NUMMER]\n\nText.');
  IF v <> 'Text.' THEN
    RAISE EXCEPTION 'terms page kept the order line with the bracket: %', v;
  END IF;
  v := public._public_terms_body('Gäller tillsammans med Order {{contract.number}} och villkoren i övrigt, som beskrivs utförligt i avsnitt fyra nedan.');
  IF v NOT LIKE '%Order … och%' THEN
    RAISE EXCEPTION 'terms page left the token inside a long line: %', v;
  END IF;
END $$;
