/**
 * A NULL that is sent does not defeat a DEFAULT (2026-12-17).
 *
 * Invoices → Aging Report read 0,00 kr in every age bucket and "As of —",
 * beside a total outstanding of 110 298 kr. The admin called
 * `ar_aging_report({ p_as_of: asOf || null })`; `DEFAULT CURRENT_DATE` answers
 * an argument that is LEFT OUT, never one that is NULL, and NULL minus a due
 * date matches no bucket. The scanner then found the same shape in receiving:
 * every goods receipt made in the admin was stored with no received date.
 *
 * The scanner (scripts/lib/scan-null-defeats-default.mjs) reads every browser
 * `.rpc()` for `<value> || null` / `?? null`, and the LAST migration that
 * defines the function for that parameter's default and whether the body asks
 * if it is NULL. Either side may fix it: leave the argument out, or COALESCE it.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { nullDefeatsDefault, nullsSent, functionDefaults } from '../../../scripts/lib/scan-null-defeats-default.mjs';

const root = join(__dirname, '../../..');

describe('a null that is sent does not defeat a default', () => {
  const fns = functionDefaults(root) as Map<string, { file: string; params: Map<string, { def: string | null; asked: boolean }> }>;

  it('the scanner reads what it exists for', () => {
    expect(fns.size).toBeGreaterThan(800);
    expect((nullsSent(root) as unknown[]).length).toBeGreaterThan(150);
    // A default it must read as a default, brackets and all.
    const receive = fns.get('receive_purchase_order')?.params;
    expect(receive?.get('p_received_date')?.def).toMatch(/^CURRENT_DATE/i);
    expect(receive?.get('p_received_date')?.asked).toBe(false);
    expect(receive?.get('p_to_location_id')?.def).toMatch(/^NULL/i);
    expect(receive?.get('p_purchase_order_id')?.def).toBeNull();
  });

  it('no browser call sends a null where the function expected its default', () => {
    expect(nullDefeatsDefault(root)).toEqual([]);
  });

  it('the aging report counts on today when it is given no day', () => {
    const aging = fns.get('ar_aging_report');
    expect(aging?.params.get('p_as_of')?.asked).toBe(true);
    const sql = readFileSync(join(root, 'supabase/migrations', aging!.file), 'utf8');
    const body = sql.slice(sql.indexOf('FUNCTION public.ar_aging_report'));
    expect(body).toContain('v_as_of date := COALESCE(p_as_of, public.platform_today());');
    // The default says the same thing as the body: no day given.
    expect(aging?.params.get('p_as_of')?.def).toMatch(/^NULL/i);
    // Nothing in the body counts on the raw parameter.
    expect(body.split('p_as_of').length - 1).toBe(2);
    // And it is the newest definition there is.
    const later = readdirSync(join(root, 'supabase/migrations')).filter((f) => f > aging!.file && readFileSync(join(root, 'supabase/migrations', f), 'utf8').includes('FUNCTION public.ar_aging_report'));
    expect(later).toEqual([]);
  });

  it('and the two calls that sent one leave the date out', () => {
    expect(readFileSync(join(root, 'src/hooks/useInvoices.ts'), 'utf8')).toContain("supabase.rpc('ar_aging_report' as any, asOf ? { p_as_of: asOf } : {})");
    expect(readFileSync(join(root, 'src/hooks/useReceiving.ts'), 'utf8')).toContain('...(input.received_date ? { p_received_date: input.received_date } : {}),');
  });
});
