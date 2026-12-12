/**
 * The views of the two admin pages that hold many — Accounting and HR — as
 * data. The pages draw their tabs from these lists and the ⌘K search offers
 * every entry as a destination, so a view is found by typing its name (or a
 * Swedish word for it) instead of hunting through tabs and "More".
 *
 * One list, two readers: a view added to a page here is searchable the same
 * day (a guard holds that the pages read these lists, not their own copies).
 */

export type AccountingTabId =
  | 'overview'
  | 'journal' | 'ledger' | 'pnl' | 'balance'
  | 'vat' | 'momsdekl' | 'tax'
  | 'opening' | 'analytic' | 'close' | 'filings' | 'yearend' | 'audit' | 'voucher' | 'budgets' | 'cashflow' | 'consolidation'
  | 'pending' | 'events_to_book' | 'templates' | 'export' | 'settings';

export interface PageView<Id extends string = string> {
  id: Id;
  label: string;
  /** Extra words the search matches — the Swedish names an owner types. */
  keywords?: string;
}

export const ACCOUNTING_PRIMARY: PageView<AccountingTabId>[] = [
  { id: 'overview', label: 'Overview', keywords: 'översikt bokföring' },
  { id: 'journal', label: 'Journal', keywords: 'verifikationer bokföringsorder grundbok' },
  { id: 'ledger', label: 'General Ledger', keywords: 'huvudbok konton' },
  { id: 'pnl', label: 'Profit & Loss', keywords: 'resultaträkning resultat' },
  { id: 'balance', label: 'Balance Sheet', keywords: 'balansräkning' },
  { id: 'vat', label: 'VAT', keywords: 'moms mervärdesskatt' },
  { id: 'momsdekl', label: 'VAT Declaration', keywords: 'momsdeklaration skattedeklaration moms' },
  { id: 'tax', label: 'Tax', keywords: 'skatt bolagsskatt' },
];

export const ACCOUNTING_MORE: { group: string; items: PageView<AccountingTabId>[] }[] = [
  {
    group: 'Books',
    items: [
      { id: 'opening', label: 'Opening Balances', keywords: 'ingående balans IB' },
      { id: 'analytic', label: 'Analytic', keywords: 'kostnadsställe projekt resultatenhet' },
      { id: 'budgets', label: 'Budgets', keywords: 'budget' },
      { id: 'cashflow', label: 'Cash flow', keywords: 'kassaflöde likviditet' },
      { id: 'consolidation', label: 'Consolidation', keywords: 'koncern konsolidering' },
    ],
  },
  {
    group: 'Compliance',
    items: [
      { id: 'close', label: 'Month close', keywords: 'månadsbokslut stäng månad period' },
      { id: 'filings', label: 'Filings', keywords: 'deadlines deklarationer myndigheter skatteverket' },
      { id: 'yearend', label: 'Year-End', keywords: 'bokslut årsbokslut årsredovisning' },
      { id: 'audit', label: 'Audit Trail', keywords: 'behandlingshistorik revision' },
      { id: 'voucher', label: 'Voucher Integrity', keywords: 'verifikationsarkiv arkiv underlag' },
    ],
  },
  {
    group: 'Operations',
    items: [
      { id: 'pending', label: 'Approvals', keywords: 'godkännanden väntande' },
      { id: 'events_to_book', label: 'Events to book', keywords: 'att bokföra bankhändelser' },
      { id: 'templates', label: 'Templates', keywords: 'konteringsmallar mallar' },
      { id: 'export', label: 'Export', keywords: 'SIE export' },
      { id: 'settings', label: 'Settings', keywords: 'inställningar kontoplan' },
    ],
  },
];

export const ACCOUNTING_VIEWS: PageView<AccountingTabId>[] = [
  ...ACCOUNTING_PRIMARY,
  ...ACCOUNTING_MORE.flatMap((g) => g.items),
];

export const HR_VIEWS: PageView[] = [
  { id: 'guide', label: 'Start here', keywords: 'guide kom igång' },
  { id: 'employees', label: 'Employees', keywords: 'anställda personal' },
  { id: 'leave', label: 'Leave Requests', keywords: 'ledighet semester frånvaro ansökningar' },
  { id: 'allocations', label: 'Allocations', keywords: 'semesterdagar tilldelning' },
  { id: 'balances', label: 'Balances', keywords: 'saldo semestersaldo' },
  { id: 'payroll', label: 'Payroll', keywords: 'lön löner' },
  { id: 'orgchart', label: 'Org Chart', keywords: 'organisationsschema' },
  { id: 'performance', label: 'Performance', keywords: 'medarbetarsamtal utvecklingssamtal' },
  { id: 'attendance', label: 'Attendance', keywords: 'närvaro' },
  { id: 'skills', label: 'Skills & Certs', keywords: 'kompetens certifikat' },
  { id: 'contracts', label: 'Contracts', keywords: 'anställningsavtal' },
  { id: 'compensation', label: 'Compensation', keywords: 'ersättning förmåner' },
  { id: 'training', label: 'Training', keywords: 'utbildning' },
  { id: 'disciplinary', label: 'Disciplinary', keywords: 'disciplinära ärenden varning' },
  { id: 'shifts', label: 'Shifts', keywords: 'skift schema arbetspass' },
];

export interface SearchableView {
  label: string;
  parent: string;
  href: string;
  moduleId: string;
  keywords: string;
}

/** Every view as a ⌘K destination. */
export const SEARCHABLE_VIEWS: SearchableView[] = [
  ...ACCOUNTING_VIEWS.map((v) => ({
    label: v.label, parent: 'Accounting', href: `/admin/accounting?tab=${v.id}`, moduleId: 'accounting', keywords: v.keywords ?? '',
  })),
  ...HR_VIEWS.map((v) => ({
    label: v.label, parent: 'HR', href: `/admin/hr?tab=${v.id}`, moduleId: 'hr', keywords: v.keywords ?? '',
  })),
];
