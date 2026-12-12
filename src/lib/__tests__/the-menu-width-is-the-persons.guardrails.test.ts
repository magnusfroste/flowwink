/**
 * The admin menu is 224 px by default (our labels are short) and the person
 * may drag its edge between 208 and 320 px (every label still fits at 208); the choice lives in this browser
 * and a double-click goes back (2026-12-12). src/lib/sidebar-width.ts.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  SIDEBAR_DEFAULT_PX,
  SIDEBAR_MAX_PX,
  SIDEBAR_MIN_PX,
  SIDEBAR_WIDTH_KEY,
  clampSidebarWidth,
  readSidebarWidth,
  saveSidebarWidth,
} from '../sidebar-width';

const read = (p: string) => readFileSync(p, 'utf8');

describe('the menu width is the person’s', () => {
  beforeEach(() => localStorage.clear());

  it('clamps to the range and never answers NaN', () => {
    expect(clampSidebarWidth(100)).toBe(SIDEBAR_MIN_PX);
    expect(clampSidebarWidth(900)).toBe(SIDEBAR_MAX_PX);
    expect(clampSidebarWidth(250.4)).toBe(250);
    expect(clampSidebarWidth(Number('abc'))).toBe(SIDEBAR_DEFAULT_PX);
  });

  it('remembers a chosen width, and forgets it at the default', () => {
    expect(readSidebarWidth()).toBe(SIDEBAR_DEFAULT_PX);
    saveSidebarWidth(280);
    expect(readSidebarWidth()).toBe(280);
    saveSidebarWidth(SIDEBAR_DEFAULT_PX);
    expect(localStorage.getItem(SIDEBAR_WIDTH_KEY)).toBeNull();
  });

  it('a stored value out of range or garbage reads as a usable width', () => {
    localStorage.setItem(SIDEBAR_WIDTH_KEY, '5000');
    expect(readSidebarWidth()).toBe(SIDEBAR_MAX_PX);
    localStorage.setItem(SIDEBAR_WIDTH_KEY, 'wide');
    expect(readSidebarWidth()).toBe(SIDEBAR_DEFAULT_PX);
  });

  it('the admin runs the resizable provider, and a drag is not animated', () => {
    const layout = read('src/components/admin/AdminLayout.tsx');
    expect(layout).toMatch(/<ResizableSidebarProvider>/);
    expect(layout).not.toMatch(/<SidebarProvider\b/);
    const ui = read('src/components/ui/sidebar.tsx');
    expect(ui).toMatch(/SIDEBAR_WIDTH = "14rem"/);
    expect(ui.match(/group-data-\[resizing=true\]\/sidebar-wrapper:transition-none/g)?.length).toBe(2);
    const handle = read('src/components/admin/ResizableSidebarProvider.tsx');
    expect(handle).toMatch(/role="separator"/);
    expect(handle).toMatch(/onDoubleClick=\{\(\) => commit\(SIDEBAR_DEFAULT_PX\)\}/);
  });
});
