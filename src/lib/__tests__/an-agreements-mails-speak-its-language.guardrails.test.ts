import { describe, it, expect, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { agreementLanguage } from '../../../supabase/functions/_shared/locale/load-ui-text';

// An English order on a Swedish site was mailed in Swedish, and its receipt and
// portal invitation too (optic, 2026-12-15). The signing page follows the
// agreement's language; everything sent about the agreement asks the same one.
const root = join(__dirname, '../../..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');

const db = (template: string | null, partner: string | null) => ({
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: template ? { language: template } : null, error: null }) }) }) }),
  rpc: vi.fn(() => Promise.resolve({ data: partner ? { lang: partner } : null, error: null })),
});

describe('the mails about an agreement speak its language', () => {
  it('the agreement decides, then the party, then the site', async () => {
    expect(await agreementLanguage(db('en', 'sv'), { template_id: 't', partner_id: 'p' })).toBe('en');
    expect(await agreementLanguage(db(null, 'sv'), { template_id: null, partner_id: 'p' })).toBe('sv');
    expect(await agreementLanguage(db(null, 'sv'), { template_id: 'gone', partner_id: 'p' })).toBe('sv');
    expect(await agreementLanguage(db(null, null), { template_id: null, partner_id: null })).toBeNull();
  });

  it('the signing mail, the receipt and the portal invitation ask it', () => {
    const mail = read('supabase/functions/comms-send/contract_email.ts');
    expect(mail).toMatch(/recipientLang = await agreementLanguage\(supabase, contract\)/);
    expect(mail).toMatch(/partner_id, template_id'/);
    const sign = read('supabase/functions/contract-sign/index.ts');
    expect(sign).toMatch(/lang: await agreementLanguage\(supabase, contract\)/);
    expect(sign).toMatch(/resolveUiText\(uiTexts\.map, lang, uiTexts\.siteLang\)/);
    expect(read('supabase/functions/_shared/provision-portal-account.ts')).toMatch(/opts\.lang \|\| uiTexts\.siteLang/);
  });

  it('a template that does not say its language is born in the site\'s', () => {
    const sql = readdirSync(join(root, 'supabase/migrations')).filter((f) => f.endsWith('.sql')).sort()
      .map((f) => read(`supabase/migrations/${f}`)).filter((t) => /CREATE OR REPLACE FUNCTION public\.manage_contract_template\(/.test(t)).pop()!;
    const fn = sql.slice(sql.indexOf('FUNCTION public.manage_contract_template('));
    expect(fn).not.toMatch(/trim\(p_language\), ''\), 'sv'\)/);
    expect(fn).toMatch(/key = 'site_languages'/);
  });
});
