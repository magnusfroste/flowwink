/**
 * A part that only ever lives in a side panel draws no card or title of its
 * own — the panel's section names it (docs/contributing/admin-surfaces.md).
 * A card inside a panel is a box in a box, and its own heading under the
 * section's heading says the same word twice (2026-12-15: the contact's
 * Predictive score and Consent, the document's versions, signatures and
 * share links, the company's portal access, the KB article's versions).
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf-8');

const PANEL_PARTS = [
  'src/components/admin/crm/LeadPredictiveScoreCard.tsx',
  'src/components/admin/crm/LeadConsentCard.tsx',
  'src/components/admin/documents/DocumentParts.tsx',
  'src/components/admin/CompanyContactsSection.tsx',
  'src/components/admin/kb/KbVersionHistoryCard.tsx',
];

describe('a part that lives in a panel draws no card of its own', () => {
  it.each(PANEL_PARTS)('%s', (file) => {
    const src = read(file);
    expect(src).not.toMatch(/<Card\b|<CardHeader\b|<CardTitle\b/);
    expect(src).not.toMatch(/from '@\/components\/ui\/card'/);
  });

  it('the document parts name no section the panel already names', () => {
    const parts = read('src/components/admin/documents/DocumentParts.tsx');
    for (const heading of ['> Version history', '> Signature requests', '> Share links']) {
      expect(parts, heading).not.toContain(heading);
    }
  });
});
