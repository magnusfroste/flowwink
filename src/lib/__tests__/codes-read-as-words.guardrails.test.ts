/**
 * A stored code reads as words (2026-12-25). The journal said where a
 * verification came from as "order_paid", an approval named its record
 * "purchase_order", a contact's source was "chat_widget", a salary row
 * "revision", an e-mail suppression "hard_bounce". These go through
 * `codeInWords` ("Order paid", "Purchase order", "Chat widget").
 *
 * What is left is mostly the machine room (HTTP methods, workflow triggers,
 * observability events), where the code is the information. Ratchet: the
 * count may only shrink.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '..', '..', '..');
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? (n === '__tests__' ? [] : walk(p)) : p.endsWith('.tsx') ? [p] : [];
  });
}

const RAW_CODE = /(?<![=(\w$])\{[a-zA-Z_.?]+\.(?:source|action|event_type|entity_type|kind|channel|method|payment_method|trigger_type)\}/;
const BASELINE = 21;

describe('codes read as words', () => {
  it('the admin prints no more stored codes raw than it did', () => {
    const hits: string[] = [];
    for (const f of [...walk(join(root, 'src/pages/admin')), ...walk(join(root, 'src/components/admin'))]) {
      readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (RAW_CODE.test(line) && !/key=|value=/.test(line)) hits.push(`${f.slice(root.length + 1)}:${i + 1}`);
      });
    }
    expect(hits.length, hits.join('\n')).toBeLessThanOrEqual(BASELINE);
  });

  it('the journal says where an entry came from in words', () => {
    const tab = readFileSync(join(root, 'src/components/admin/accounting/JournalTab.tsx'), 'utf8');
    expect(tab).toMatch(/codeInWords\(e\.source\)/);
  });
});
