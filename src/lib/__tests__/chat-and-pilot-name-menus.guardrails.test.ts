/**
 * FlowChat, Flowwork and FlowPilot follow the contact's rule
 * (docs/contributing/admin-surfaces.md, "The record's name is its menu"):
 * what you do WITH the thing opens from its name. Magnus 2026-12-14:
 * "applicera en variant för flowchat och flowpilot".
 *
 * - A chat's header reads "FlowChat / <session> ▾": new, rename, copy link
 *   (where the surface has a session address), all sessions, delete last.
 * - FlowPilot's status bar reads "FlowPilot ▾" (behaviour, what needs you,
 *   FlowChat, copy link, Modules), and ends with an Activity toggle: what it
 *   changed lately, the same reader as a contact's Agents section.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(p, 'utf8');

describe('a chat session’s name is its menu', () => {
  const title = read('src/components/admin/chat/ChatSessionTitle.tsx');
  const shell = read('src/components/admin/chat/ChatShell.tsx');

  it('is the record title menu, delete last behind a confirmation', () => {
    expect(title).toContain('<RecordTitleMenu');
    const del = title.indexOf('Delete chat');
    expect(del).toBeGreaterThan(title.indexOf('All sessions'));
    expect(title).toContain('<AlertDialog open={confirmDelete}');
  });

  it('sits after the assistant’s name in the shell', () => {
    expect(shell).toContain('session?: ReactNode');
    expect(shell.indexOf('{session}')).toBeGreaterThan(shell.indexOf('{title}</span>'));
  });

  it('is used by FlowChat and Flowwork', () => {
    expect(read('src/pages/admin/FlowChatPage.tsx')).toContain('<ChatSessionTitle');
    const work = read('src/pages/admin/WorkspaceChatPage.tsx');
    expect(work).toContain('<ChatSessionTitle');
    expect(work).toContain('linkFor={(id) => `/admin/flowwork?session=${id}`}');
  });
});

describe('FlowPilot’s name is its menu, and it has an Activity panel', () => {
  const page = read('src/pages/admin/CopilotPage.tsx');
  const bar = read('src/components/admin/copilot/FlowPilotStatusBar.tsx');

  it('passes its menu and the Activity toggle to the status bar', () => {
    expect(page).toContain('<RecordTitleMenu name="FlowPilot"');
    expect(page).toContain('<FlowPilotStatusBar name={nameMenu} actions={activityToggle} />');
    expect(bar).toContain("{name ?? <span className=\"text-muted-foreground\">FlowPilot</span>}");
  });

  it('lists what FlowPilot changed with the same reader as a contact', () => {
    expect(page).toContain("<AgentWorkList scope={{ agent: 'flowpilot' }}");
    expect(page).toContain('label="FlowPilot activity"');
  });

  it('switches FlowPilot off nowhere but Modules', () => {
    expect(page).toContain('<Link to="/admin/modules">');
    expect(page).not.toMatch(/manage_modules|module-switch/);
  });
});
