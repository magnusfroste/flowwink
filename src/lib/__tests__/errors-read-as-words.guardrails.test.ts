/**
 * What went wrong reads in words (2026-12-24): a toast showed the database's
 * own sentence. The toast layer translates; this pins the words and the two
 * places that call them.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { errorInWords } from '@/lib/error-in-words';

const root = join(__dirname, '..', '..', '..');

describe('errors read as words', () => {
  it.each([
    ['new row violates row-level security policy for table "invoices"', /permission/],
    ['duplicate key value violates unique constraint "leads_email_key"', /already exists/],
    ['update or delete on table "products" violates foreign key constraint "x" on table "order_items"', /still uses it/],
    ['null value in column "customer_email" violates not-null constraint', /required field is empty: customer email/],
    ['invalid input syntax for type uuid: "abc"', /could not be found/],
    ['TypeError: Failed to fetch', /reach the server/],
    ['JWT expired', /session has expired/],
    ['Could not find the function public.x(p_a) in the schema cache', /latest update/],
  ])('%s', (text, said) => {
    expect(errorInWords(text)).toMatch(said);
  });

  it("a handler's own words stay as written", () => {
    expect(errorInWords('Pick a date first')).toBe('Pick a date first');
    expect(errorInWords('A contact with that e-mail already exists')).toBe('A contact with that e-mail already exists');
  });

  it('both toast layers translate', () => {
    expect(readFileSync(join(root, 'src/components/ui/sonner.tsx'), 'utf8')).toMatch(/for \(const kind of \["success", "info", "warning", "error", "message", "loading"\]/);
    expect(readFileSync(join(root, 'src/hooks/use-toast.ts'), 'utf8')).toMatch(/variant === 'destructive'[\s\S]*toastTextInWords/);
  });

  it('the silencer holds for every direct sonner import', () => {
    const c = readFileSync(join(root, 'src/components/ui/sonner.tsx'), 'utf8');
    expect(c).toMatch(/if \(toastSilencer\.silent\) return "";/);
  });
});
