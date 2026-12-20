import { describe, it, expect, vi } from 'vitest';
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { isRouteAllowed, findNavMatch, findRouteOwner, moduleOffForRoute, routeModuleId, ROUTE_OWNERS } from '../admin-route-access';
import { discoverRoutes } from '../../../scripts/view-sweep/routes';
import type { AppRole } from '@/types/cms';
import { navigationGroups } from '@/components/admin/adminNavigation';
import { defaultModulesSettings } from '@/hooks/useModules';

/**
 * A salesperson typed /admin/settings and got the page. The sidebar hid the
 * link — nothing guarded the route. Hiding is not gating. The guard resolves
 * routes against the SAME navigationGroups the sidebar renders from, so
 * these tests run against the real navigation data: if someone moves Site
 * Settings out of an admin-only group, this suite says so.
 */

const salesAccess = {
  isAdmin: false,
  roles: ['sales'] as AppRole[],
  accessMap: { sales: new Set(['deals', 'quotes', 'contracts', 'blog']) } as never,
};

describe('admin-only surfaces are gated, not just hidden', () => {
  it.each(['/admin/settings', '/admin/branding', '/admin/users', '/admin/roles', '/admin/modules'])(
    'sales is denied %s',
    (path) => {
      expect(isRouteAllowed(path, salesAccess)).toBe(false);
    },
  );

  it('admin passes everything', () => {
    expect(isRouteAllowed('/admin/settings', { ...salesAccess, isAdmin: true })).toBe(true);
  });
});

describe('granted modules stay reachable', () => {
  it('sales reaches the modules their roles grant', () => {
    expect(isRouteAllowed('/admin/deals', salesAccess)).toBe(true);
  });

  it('sales is denied modules outside the grant', () => {
    // Accounting is a nav item with a moduleId not in the sales grant.
    expect(isRouteAllowed('/admin/accounting', salesAccess)).toBe(false);
  });

  it('sub-paths inherit the parent item verdict', () => {
    expect(isRouteAllowed('/admin/users/login-activity', salesAccess)).toBe(false);
  });

  it('the dashboard stays open to any staff role', () => {
    expect(isRouteAllowed('/admin', salesAccess)).toBe(true);
  });
});

describe('resolution mechanics', () => {
  it('longest href wins, not first hit', () => {
    const m = findNavMatch('/admin/users/login-activity');
    expect(m?.item.href).toBe('/admin/users');
  });

  it('a path nobody owns is denied — the gate fails closed', () => {
    // It used to return true ("the page's own guard decides") and no such page
    // had a guard: the view sweep was served /admin/leads, /admin/skills and
    // six more as the most restricted staff role (2026-09-19).
    expect(isRouteAllowed('/admin/some-detail-page/42', salesAccess)).toBe(false);
  });

  it('an empty access map fails closed for module items', () => {
    expect(isRouteAllowed('/admin/deals', { ...salesAccess, accessMap: undefined })).toBe(false);
  });
});

describe('FlowChat is admin-only in nav, matching its backend', () => {
  // agent-operate runs skills with the SERVICE ROLE and gates on
  // has_role(admin) — a non-admin got the page and a 401 per message.
  // Nav and engine must agree, or the UI lies about what it can do.
  it('sales cannot reach /admin/flowchat', () => {
    expect(isRouteAllowed('/admin/flowchat', salesAccess)).toBe(false);
  });

  it('admin can', () => {
    expect(isRouteAllowed('/admin/flowchat', { ...salesAccess, isAdmin: true })).toBe(true);
  });

  it('FlowWork stays open to non-admins — it reads with the caller\'s own eyes', () => {
    // workspace-chat retrieves under RLS as the caller, so it cannot surface
    // anything the user may not see. Different authority, different gate.
    expect(isRouteAllowed('/admin/flowwork', {
      ...salesAccess,
      accessMap: { sales: new Set(['workspaceChat']) } as never,
    })).toBe(true);
  });
});

describe('every /admin route has an owner', () => {
  // Discovered from the route table, not listed: a new admin page that no nav
  // item claims and nobody put in ROUTE_OWNERS fails here instead of being
  // served to every staff role.
  const ROOT = resolve(__dirname, '../../..');
  const appSrc = readFileSync(join(ROOT, 'src/App.tsx'), 'utf8');
  const adminRoutes = discoverRoutes(join(ROOT, 'src/App.tsx'), ROOT).filter((r) => r.area === 'admin');
  const concrete = (pattern: string) => pattern.replace(/:\w+/g, 'x');

  it('reads the route table', () => {
    expect(adminRoutes.length).toBeGreaterThan(100);
  });

  it('a nav item or ROUTE_OWNERS claims each one', () => {
    const orphans = adminRoutes
      .filter((r) => !findNavMatch(concrete(r.pattern)) && !findRouteOwner(concrete(r.pattern)))
      .map((r) => r.pattern);
    expect(orphans, 'add the route to ROUTE_OWNERS in src/lib/admin-route-access.ts').toEqual([]);
  });

  it('an owner marked redirect really is a bare <Navigate> in App.tsx', () => {
    // `redirect` lets the path through ungated because the destination is
    // gated on arrival. A real page hiding behind that flag would be open.
    const lying = Object.entries(ROUTE_OWNERS)
      .filter(([, o]) => 'redirect' in o)
      .map(([href]) => href)
      .filter((href) => {
        const line = appSrc.split('\n').find((l) => l.includes(`path: "${href}"`)) ?? '';
        return !/element:\s*<(Navigate|\w+Redirect)\b/.test(line);
      });
    expect(lying).toEqual([]);
  });

  it('the restricted role is denied the pages the sweep was served', () => {
    for (const path of ['/admin/leads', '/admin/leads/42', '/admin/skills', '/admin/platform-tests', '/admin/autonomy-tests',
      '/admin/migration-audit', '/admin/process-coverage', '/admin/template-live-preview']) {
      expect(isRouteAllowed(path, salesAccess), path).toBe(false);
    }
    expect(isRouteAllowed('/admin/leads/42', { ...salesAccess, accessMap: { sales: new Set(['leads']) } as never })).toBe(true);
  });
});

describe('a module that is off is off for the route too (2026-11-07)', () => {
  // The sidebar hid a disabled module's pages; the route gate asked only the
  // role matrix, so /admin/webinars with Webinars off was served to an admin
  // and the first write there woke the module. Same rule as the sidebar now.
  const row = { webinars: { enabled: false }, blog: { enabled: true }, pages: { enabled: true, core: true } };

  it('names the module a route belongs to', () => {
    expect(routeModuleId('/admin/webinars')).toBe('webinars');
    expect(routeModuleId('/admin/webinars/42')).toBe('webinars');
    expect(routeModuleId('/admin/leads/42')).toBe('leads'); // ROUTE_OWNERS
    expect(routeModuleId('/admin')).toBeNull();
    expect(routeModuleId('/admin/modules')).toBeNull();
    expect(routeModuleId('/admin/profile')).toBeNull();
  });

  it('a disabled module\'s route answers with the module, an enabled one with null', () => {
    expect(moduleOffForRoute('/admin/webinars', row)).toBe('webinars');
    expect(moduleOffForRoute('/admin/webinars/42', row)).toBe('webinars');
    expect(moduleOffForRoute('/admin/blog', row)).toBeNull();
    // Absent from the row = not enabled, exactly as the sidebar reads it.
    expect(moduleOffForRoute('/admin/leads', row)).toBe('leads');
  });

  it('routes without a module, and a missing row, never block — Modules stays reachable to switch things on', () => {
    expect(moduleOffForRoute('/admin/modules', { webinars: { enabled: false } })).toBeNull();
    expect(moduleOffForRoute('/admin', row)).toBeNull();
    expect(moduleOffForRoute('/admin/webinars', undefined)).toBeNull();
    expect(moduleOffForRoute('/admin/webinars', {})).toBeNull();
  });

  it('both gates ask it, for everyone — admins included — and answer with ModuleOff', () => {
    for (const file of ['src/components/admin/AdminLayout.tsx', 'src/components/admin/AdminRouteGate.tsx']) {
      const src = readFileSync(resolve(__dirname, '../../..', file), 'utf8');
      expect(src, file).toMatch(/const offModule = moduleOffForRoute\(location\.pathname, modules\);/);
      expect(src, file).toMatch(/<ModuleOff moduleId=\{offModule\} isAdmin=\{isAdmin\} \/>/);
      // Not inside the `!isAdmin` branch: the admin is gated too.
      expect(src.indexOf('const offModule'), file).toBeGreaterThan(src.indexOf('<AccessDenied reason="route"'));
    }
  });
});

/**
 * The salesperson runs the whole chain (Optic, 2026-12-18): Staffan, role
 * sales, opened the quote the deal sent him to and was told "Your role does
 * not include /admin/quotes/…". The matrix granted 'quotes' and every quote
 * table's policy asked 'quotes'; the page asked 'invoicing'.
 */
describe('the sales role reaches every step of the sale', () => {
  // Optic's sales grant as it stood that day (role_module_access, read only).
  const opticSales = {
    isAdmin: false,
    roles: ['sales'] as AppRole[],
    accessMap: { sales: new Set(['analytics', 'blog', 'bookings', 'calendar', 'chat', 'companies', 'companyInsights',
      'consultants', 'contracts', 'deals', 'docs', 'documents', 'ecommerce', 'email', 'fieldService', 'flowtable',
      'forms', 'handbook', 'knowledgeBase', 'leads', 'meetingPolls', 'newsletter', 'pricelists', 'projects', 'quotes',
      'reports', 'river', 'salesIntelligence', 'shipping', 'subscriptions', 'tickets', 'wiki', 'workspaceChat']) } as never,
  };
  const everyModuleOn = Object.fromEntries(Object.keys(defaultModulesSettings).map((k) => [k, { enabled: true }]));

  it.each([
    '/admin/contacts', '/admin/contacts/c1', '/admin/companies', '/admin/deals', '/admin/deals/d1',
    '/admin/activities', '/admin/quotes', '/admin/quotes/b845ddb5-cecf-450e-9cd7-244299580b41',
    '/admin/quotes/templates', '/admin/contracts', '/admin/contracts/k1', '/admin/contracts/templates',
    '/admin/contracts/templates/b845ddb5-cecf-450e-9cd7-244299580b41',
    '/admin/products', '/admin/subscriptions',
  ])('sales opens %s', (path) => {
    expect(isRouteAllowed(path, opticSales)).toBe(true);
    expect(moduleOffForRoute(path, everyModuleOn)).toBeNull();
  });

  it('a quote follows the quotes grant, not the invoicing one', () => {
    expect(routeModuleId('/admin/quotes/q1')).toBe('quotes');
    expect(isRouteAllowed('/admin/quotes/q1', { ...opticSales, accessMap: { sales: new Set(['invoicing']) } as never })).toBe(false);
  });

  it('the invoices stay finance\'s', () => {
    expect(isRouteAllowed('/admin/invoices', opticSales)).toBe(false);
  });
});

describe('every menu item names a module that exists', () => {
  // A key no modules row carries hides the item from everyone and answers
  // "module off" on its route; a key no role is granted locks out all but
  // admins. 'crm' (Activities, Pipeline Stages) was both, unnoticed.
  const known = new Set(Object.keys(defaultModulesSettings));
  const items = navigationGroups.flatMap((g) => g.items.filter((i) => i.moduleId).map((i) => [g.label, i.name, i.moduleId!] as const));
  it.each(items)('%s → %s (%s)', (_g, _n, id) => {
    expect(known.has(id)).toBe(true);
  });
});
