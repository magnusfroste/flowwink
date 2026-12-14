-- What the agents did with one invoice (2026-12-14). The invoice page's
-- Activity panel lists the agent calls whose arguments named the invoice
-- (`agent_activity.input->>'invoice_id'`), as the contact's, the deal's and
-- the quote's do (20261214140000, 20261214160000, 20261214210000). The
-- partial index holds only the rows that name an invoice, so opening an
-- invoice never walks the whole journal.

CREATE INDEX IF NOT EXISTS agent_activity_input_invoice_id_idx
  ON public.agent_activity ((input->>'invoice_id'), created_at DESC)
  WHERE (input->>'invoice_id') IS NOT NULL;
