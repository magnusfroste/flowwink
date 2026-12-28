-- The seller is whoever puts the deal up (2026-12-28).
--
-- A deal took its owner from the contact's owner first and from the session
-- second. An agent writes as the service role — auth.uid() is NULL — so a deal
-- made over the gateway had no seller, and the agreement drafted from it read
-- [VÅR KONTAKTPERSON] (optic, 2026-12-27). Now: what is given > who made it >
-- the contact's owner. Who made it is the session, else the row's created_by,
-- which the executor stamps with the person behind the call (the API key's
-- owner on the gateway). The same fallback holds for contacts, companies and
-- quotes. Nothing already owned is touched.

CREATE OR REPLACE FUNCTION public.assign_owner_on_insert()
RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public'
AS $$
DECLARE
  v_uid uuid := COALESCE(auth.uid(), NULLIF(to_jsonb(NEW)->>'created_by', '')::uuid);
BEGIN
  IF TG_TABLE_NAME = 'leads' THEN
    IF NEW.assigned_to IS NULL AND v_uid IS NOT NULL THEN
      NEW.assigned_to := v_uid;
    END IF;

  ELSIF TG_TABLE_NAME = 'companies' THEN
    IF NEW.account_owner IS NULL AND v_uid IS NOT NULL THEN
      NEW.account_owner := v_uid;
    END IF;

  ELSIF TG_TABLE_NAME = 'deals' THEN
    -- explicit > who put it up > the contact's owner > NULL
    IF NEW.owner_id IS NULL AND v_uid IS NOT NULL THEN
      NEW.owner_id := v_uid;
    END IF;
    IF NEW.owner_id IS NULL AND NEW.lead_id IS NOT NULL THEN
      SELECT assigned_to INTO NEW.owner_id FROM public.leads WHERE id = NEW.lead_id;
    END IF;

  ELSIF TG_TABLE_NAME = 'quotes' THEN
    -- explicit > deal's owner > lead's owner > creator > NULL
    IF NEW.owner_id IS NULL AND NEW.deal_id IS NOT NULL THEN
      SELECT owner_id INTO NEW.owner_id FROM public.deals WHERE id = NEW.deal_id;
    END IF;
    IF NEW.owner_id IS NULL AND NEW.lead_id IS NOT NULL THEN
      SELECT assigned_to INTO NEW.owner_id FROM public.leads WHERE id = NEW.lead_id;
    END IF;
    IF NEW.owner_id IS NULL AND v_uid IS NOT NULL THEN
      NEW.owner_id := v_uid;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Proof, on rows of its own, rolled back: a deal with a creator and a contact
-- owned by someone else is the creator's.
DO $proof$
DECLARE
  v_a uuid; v_b uuid; v_lead uuid; v_deal uuid; v_owner uuid;
BEGIN
  SELECT id INTO v_a FROM auth.users ORDER BY created_at LIMIT 1;
  SELECT id INTO v_b FROM auth.users WHERE id <> v_a ORDER BY created_at LIMIT 1;
  IF v_a IS NULL OR v_b IS NULL THEN
    RAISE NOTICE 'seller proof skipped: fewer than two users';
    RETURN;
  END IF;
  BEGIN
    INSERT INTO public.leads (name, email, source, assigned_to)
      VALUES ('Seller proof', 'seller-proof-' || gen_random_uuid() || '@example.com', 'proof', v_b)
      RETURNING id INTO v_lead;
    INSERT INTO public.deals (lead_id, created_by, notes)
      VALUES (v_lead, v_a, 'seller proof') RETURNING id, owner_id INTO v_deal, v_owner;
    IF v_owner IS DISTINCT FROM v_a THEN
      RAISE EXCEPTION 'seller proof: the deal belongs to % , not its creator %', v_owner, v_a;
    END IF;
    RAISE EXCEPTION 'seller_proof_ok';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'seller_proof_ok' THEN RAISE; END IF;
  END;
END
$proof$;

NOTIFY pgrst, 'reload schema';
