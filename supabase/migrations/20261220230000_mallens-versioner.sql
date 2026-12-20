-- A contract template keeps its versions (2026-12-20).
--
-- A template is legal text a person and an agent both edit, and until now it
-- kept no history: a changed clause overwrote the old one, and nobody could say
-- what the text said when an agreement was drafted from it last month. Every
-- save that changes the template's name or text is now a version, written by
-- the row itself, whoever saves it (the admin, manage_contract_template, an
-- import). A restore is a save of an old text, so it is a version too: history
-- only grows.
--
-- The page shows them as the template's Activity, like a wiki page's versions.
-- Idempotent.

CREATE TABLE IF NOT EXISTS public.contract_template_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL REFERENCES public.contract_templates(id) ON DELETE CASCADE,
  version_no integer NOT NULL,
  name text NOT NULL,
  body_markdown text NOT NULL,
  changed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (template_id, version_no)
);
COMMENT ON TABLE public.contract_template_versions IS
  'Every saved name and text of a contract template, numbered per template. Written only by the trigger on contract_templates; never edited.';

CREATE INDEX IF NOT EXISTS contract_template_versions_template_idx
  ON public.contract_template_versions (template_id, version_no DESC);

ALTER TABLE public.contract_template_versions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Contracts staff read template versions" ON public.contract_template_versions;
CREATE POLICY "Contracts staff read template versions" ON public.contract_template_versions
  FOR SELECT USING (public.can_access_module(auth.uid(), 'contracts'));

-- The row writes its version: one more when the name or the text changed.
CREATE OR REPLACE FUNCTION public.contract_template_keeps_its_versions()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.body_markdown IS NOT DISTINCT FROM OLD.body_markdown
     AND NEW.name IS NOT DISTINCT FROM OLD.name THEN
    RETURN NEW;
  END IF;
  INSERT INTO public.contract_template_versions (template_id, version_no, name, body_markdown, changed_by)
  SELECT NEW.id,
         COALESCE(MAX(v.version_no), 0) + 1,
         COALESCE(NEW.name, ''),
         COALESCE(NEW.body_markdown, ''),
         auth.uid()
    FROM public.contract_template_versions v
   WHERE v.template_id = NEW.id;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.contract_template_keeps_its_versions() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS contract_template_keeps_its_versions ON public.contract_templates;
CREATE TRIGGER contract_template_keeps_its_versions
  AFTER INSERT OR UPDATE OF body_markdown, name ON public.contract_templates
  FOR EACH ROW EXECUTE FUNCTION public.contract_template_keeps_its_versions();

-- What every template says today is its first version (dated by its last save).
INSERT INTO public.contract_template_versions (template_id, version_no, name, body_markdown, created_at)
SELECT t.id, 1, COALESCE(t.name, ''), COALESCE(t.body_markdown, ''), COALESCE(t.updated_at, now())
  FROM public.contract_templates t
 WHERE NOT EXISTS (SELECT 1 FROM public.contract_template_versions v WHERE v.template_id = t.id);

-- Reads follow the writes (see or manage).
SELECT public.matrix_view_policies();

-- Proof, on a template of its own (rolled back): a save that changes the text
-- adds a version, a save that changes neither name nor text adds none.
DO $$
DECLARE
  v_id uuid;
  v_n integer;
BEGIN
  INSERT INTO public.contract_templates (name, body_markdown)
  VALUES ('Proof template ' || gen_random_uuid(), 'First text of the proof template, long enough to be a body.')
  RETURNING id INTO v_id;
  UPDATE public.contract_templates SET body_markdown = 'Second text of the proof template, long enough to be a body.' WHERE id = v_id;
  UPDATE public.contract_templates SET description = 'no new version for this' WHERE id = v_id;
  SELECT count(*) INTO v_n FROM public.contract_template_versions WHERE template_id = v_id;
  IF v_n <> 2 THEN
    RAISE EXCEPTION 'template versions proof: expected 2 versions, found %', v_n;
  END IF;
  RAISE EXCEPTION 'template versions proof passed' USING ERRCODE = 'P0002';
EXCEPTION WHEN SQLSTATE 'P0002' THEN
  NULL;
END;
$$;
