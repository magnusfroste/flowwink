/**
 * "Draft contract" on a quote filled in the contact person as the counterparty,
 * beside the company's org number and address (optic's order, 2026-12-15).
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getQuoteCounterparty, type Quote } from '@/hooks/useQuotes';

const quote = (over: Record<string, unknown>) => ({ leads: null, ...over }) as unknown as Quote;
const lead = { id: 'l', name: 'Kim Berg', email: 'kim@bolaget.test', company_id: 'c' };

describe('the counterparty of an agreement drafted from a quote', () => {
  it('is the company the quote belongs to', () => {
    expect(getQuoteCounterparty(quote({ company: { name: 'Bolaget AB' }, leads: { ...lead, companies: { name: 'Gamla Bolaget AB' } } })))
      .toEqual({ name: 'Bolaget AB', email: 'kim@bolaget.test' });
  });
  it('is the contact\'s company when the quote carries none of its own', () => {
    expect(getQuoteCounterparty(quote({ leads: { ...lead, companies: { name: 'Bolaget AB' } } })).name).toBe('Bolaget AB');
    expect(getQuoteCounterparty(quote({ customer_company: 'Bolaget AB', customer_name: 'Kim Berg' })).name).toBe('Bolaget AB');
  });
  it('is the person for a private customer, with or without a contact', () => {
    expect(getQuoteCounterparty(quote({ leads: lead })).name).toBe('Kim Berg');
    expect(getQuoteCounterparty(quote({ customer_name: 'Kim Berg', customer_email: 'kim@hem.test' })))
      .toEqual({ name: 'Kim Berg', email: 'kim@hem.test' });
  });
  it('is never the dash the list draws for an unknown customer', () => {
    expect(getQuoteCounterparty(quote({}))).toEqual({ name: '', email: '' });
  });
  it('the quote page hands exactly that to the contract dialog', () => {
    const page = readFileSync(join(process.cwd(), 'src/pages/admin/QuoteDetailPage.tsx'), 'utf-8');
    expect(page).toMatch(/counterparty_name: counterparty\.name/);
    expect(page).toMatch(/counterparty_email: counterparty\.email/);
  });
});
