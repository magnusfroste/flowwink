/**
 * The side panel as SECTIONS (Magnus 2026-12-13, after Claude's activity
 * panel): every part named, with its count, shown at once and folded by a
 * click. Tabs hide all but one part; a record's panel shows them together.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { SidePanel, type SidePanelSection } from '@/components/admin/side-panel/SidePanel';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
      removeItem: (k: string) => { store.delete(k); },
    },
  });
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1440 });
  window.matchMedia = ((q: string) => ({
    matches: /min-width/.test(q), media: q, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});

const sections: SidePanelSection[] = [
  { id: 'tasks', label: 'Tasks', count: 2, content: <p>two tasks</p> },
  { id: 'deals', label: 'Deals', content: <p>the deals</p>, hidden: true },
  { id: 'emails', label: 'Emails', content: <p>the emails</p>, collapsed: true },
];

const draw = (active = 'tasks', onActiveChange: (id: string) => void = () => {}) =>
  render(
    <SidePanel
      label="Contact details"
      title="Contact"
      sections={sections}
      ask={<p>ask view</p>}
      active={active}
      onActiveChange={onActiveChange}
      open
      onOpenChange={() => {}}
    />,
  );

describe('a panel of sections', () => {
  it('names every shown section with its count, and leaves a hidden one out', () => {
    draw();
    expect(screen.getByText('Contact')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Tasks/ }).textContent).toContain('2');
    expect(screen.queryByText('Deals')).toBeNull();
    expect(screen.getByText('two tasks')).toBeTruthy();
  });

  it('a collapsed section starts folded but stays mounted, and a click opens it and is remembered', () => {
    draw();
    const head = screen.getByRole('button', { name: /Emails/ });
    expect(head.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByText('the emails').closest('[hidden]')).toBeTruthy();
    fireEvent.click(head);
    expect(head.getAttribute('aria-expanded')).toBe('true');
    expect(JSON.parse(store.get('side-panel-folded:Contact details')!)).toEqual({ emails: false });
  });

  it('Ask is a mode of the panel, opened from its head', () => {
    let asked = '';
    draw('tasks', (id) => { asked = id; });
    fireEvent.click(screen.getByRole('button', { name: /Ask/ }));
    expect(asked).toBe('ask');
  });

  it('the Ask view replaces the sections', () => {
    draw('ask');
    expect(screen.getByText('ask view')).toBeTruthy();
    expect(screen.queryByText('two tasks')).toBeNull();
  });
});

/**
 * The docked panel is 384 px to start and the person drags it wider or
 * narrower by its left edge (2026-12-14, after the Modules drawer at 512 px
 * read better than the contact's 320). Remembered per panel and device.
 */
describe('the docked panel can be resized', () => {
  const width = () => (screen.getByRole('complementary') as HTMLElement).style.width;

  it('starts at 384 px', () => {
    draw();
    expect(width()).toBe('384px');
  });

  it('the left edge is a separator the keyboard moves, kept between 320 and 560 and remembered', () => {
    draw();
    const edge = screen.getByRole('separator', { name: /resize contact details/i });
    fireEvent.keyDown(edge, { key: 'ArrowLeft' });
    expect(width()).toBe('400px');
    expect(store.get('side-panel-width:Contact details')).toBe('400');
    for (let i = 0; i < 30; i++) fireEvent.keyDown(edge, { key: 'ArrowLeft' });
    expect(width()).toBe('560px');
    for (let i = 0; i < 30; i++) fireEvent.keyDown(edge, { key: 'ArrowRight' });
    expect(width()).toBe('320px');
    fireEvent.doubleClick(edge);
    expect(width()).toBe('384px');
  });

  it('a remembered width is used, and dragging moves it', () => {
    store.set('side-panel-width:Contact details', '480');
    draw();
    expect(width()).toBe('480px');
    const edge = screen.getByRole('separator');
    fireEvent.pointerDown(edge, { clientX: 1000 });
    fireEvent.pointerMove(window, { clientX: 960 });
    fireEvent.pointerUp(window);
    expect(width()).toBe('520px');
  });
});
