/**
 * FlowChat and Flowwork look the same: one frame (ChatShell), one text box
 * (ChatComposer), sessions on the LEFT beside the admin menu (left as the
 * person set it — never folded for them), and on the right the session's overview in folding
 * sections — Running, Outputs, Changes, Context, Sources — where an opened
 * output (a document) takes the whole panel (2026-10-30, after comparing
 * with the Claude Code app's session panel).
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { stepSummary } from '../step-summary';

const read = (p: string) => readFileSync(p, 'utf8');
const flowchat = read('src/pages/admin/FlowChatPage.tsx');
const flowwork = read('src/pages/admin/WorkspaceChatPage.tsx');
const operate = read('src/components/admin/copilot/OperateChat.tsx');
const shell = read('src/components/admin/chat/ChatShell.tsx');

describe('one chat layout', () => {
  it('both pages render inside ChatShell: sessions left, the side panel right', () => {
    for (const page of [flowchat, flowwork]) {
      expect(page).toMatch(/<ChatShell\b/);
      expect(page).toMatch(/sessions=\{\s*<SessionsAside\s+side="left"/);
      expect(page).toMatch(/aside=\{\s*<ChatSidePanel/);
      expect(page).not.toMatch(/h-\[calc\(100vh/);
    }
    expect(existsSync('src/components/admin/chat/ContextAside.tsx')).toBe(false);
  });

  it('a chat leaves the admin menu as the person set it — no fold on the way in', () => {
    for (const src of [shell, flowchat, flowwork]) {
      expect(src).not.toMatch(/setOpen\(false\)/);
      expect(src).not.toMatch(/setOpenMobile\(false\)/);
    }
  });

  it('both type into ChatComposer — no pill input of their own', () => {
    expect(operate).toMatch(/<ChatComposer\b/);
    expect(operate).not.toMatch(/from '@\/components\/ui\/input'/);
    expect(flowwork).toMatch(/<ChatComposer\b/);
    expect(flowwork).not.toMatch(/<Textarea\b/);
  });

  it('an empty chat is a hero with the box in the middle, a running one has it in the bar', () => {
    expect(operate).toMatch(/<ChatHero\b/);
    expect(operate).toMatch(/\{!isEmpty && <ChatComposerBar>\{composer\(\)\}<\/ChatComposerBar>\}/);
  });

  it('the shell fills the admin main exactly, edge to edge', () => {
    expect(shell).toMatch(/-m-8 flex h-\[calc\(100%\+4rem\)\]/);
  });
});

describe('the chat panel is the platform side panel (2026-12-14)', () => {
  const chatPanel = read('src/components/admin/chat/ChatSidePanel.tsx');
  it('ChatSidePanel is SidePanel docked at the edge — sections, focus, a sheet on a phone', () => {
    expect(chatPanel).toMatch(/from '@\/components\/admin\/side-panel\/SidePanel'/);
    expect(chatPanel).toMatch(/<SidePanel[\s\S]*\bedge\b[\s\S]*focus=\{focus\}/);
    expect(chatPanel).not.toMatch(/hidden md:flex/);
  });

  it('both chats have two panels, as Claude has: Activity and the side panel, each with its button in the head', () => {
    const hook = read('src/components/admin/chat/useChatPanels.ts');
    expect(shell).toMatch(/onClick=\{panel\.onToggle\}/);
    expect(shell).toMatch(/aria-pressed=\{panel\.open\}/);
    expect(shell).toMatch(/onClick=\{activity\.onToggle\}/);
    expect(shell).toMatch(/aria-pressed=\{activity\.open\}/);
    // Activity first, then the side panel — on the page and in the head.
    expect(shell).toMatch(/\{activityAside\}\s*\{aside\}/);
    expect(shell.indexOf('onClick={activity.onToggle}')).toBeLessThan(shell.indexOf('onClick={panel.onToggle}'));
    // Activity open where it docks, the side panel closed until asked for; one at a time below the fit.
    expect(hook).toMatch(/useSidePanelState\(`\$\{chat\}-activity`, 'activity', true\)/);
    expect(hook).toMatch(/useSidePanelState\(chat, 'overview', false\)/);
    expect(hook).toMatch(/CHAT_BOTH_FIT = 1600/);
    for (const [page, name] of [[flowchat, 'flowchat'], [flowwork, 'flowwork']] as const) {
      expect(page).toContain(`useChatPanels('${name}')`);
      expect(page).toMatch(/activity=\{activity\}\s*panel=\{panel\}/);
      expect(page).toMatch(/activityAside=\{\s*<ChatSidePanel[\s\S]*?title="Activity"\s*open=\{activity\.open\}\s*onOpenChange=\{activity\.setOpen\}/);
      expect(page).toMatch(/open=\{panel\.open\}\s*onOpenChange=\{panel\.setOpen\}/);
    }
  });

  it('the head carries actions, never status: no badges or provenance lines beside the panel buttons', () => {
    for (const page of [flowchat, flowwork]) {
      const head = page.slice(page.indexOf('actions={'), page.indexOf('</ChatShell>'));
      const actions = head.slice(0, head.indexOf('\n        }\n      >'));
      expect(actions).not.toMatch(/<Badge\b/);
      expect(actions).not.toMatch(/<ProvenanceLine\b/);
    }
  });

  it('Flowwork opens a document and its sources in the panel — no second sheet of its own', () => {
    expect(flowwork).toMatch(/const openDocument = \(\) => \{ setDocFocus\(true\); panel\.setOpen\(true\); \}/);
    expect(flowwork).toMatch(/onClick=\{openDocument\}/);
    expect(flowwork).not.toMatch(/<SheetContent/);
  });
});

describe('what happens is Activity, what was made and is known is the side panel', () => {
  const between = (src: string, from: string, to: string) => src.slice(src.indexOf(from), src.indexOf(to, src.indexOf(from)));
  it('Flowwork: Activity = Running, Changes; side panel = Outputs, Context, Sources — an opened document fills it', () => {
    const act = between(flowwork, 'activityAside={', 'aside={\n');
    const side = between(flowwork, '        aside={\n', 'actions={');
    for (const id of ["id: 'running'", "id: 'changes'", "id: 'quiet'"]) expect(act).toContain(id);
    for (const id of ["id: 'outputs'", "id: 'context'", "id: 'sources'"]) expect(side).toContain(id);
    expect(flowwork).toMatch(/focus=\{doc && docFocus \? \{/);
  });

  it('FlowChat: Activity = Running, Steps; side panel = Outputs, Context', () => {
    const act = between(flowchat, 'activityAside={', 'aside={\n');
    const side = between(flowchat, '        aside={\n', 'actions={');
    for (const id of ["id: 'running'", "id: 'steps'", "id: 'quiet'"]) expect(act).toContain(id);
    for (const id of ["id: 'outputs'", "id: 'context'"]) expect(side).toContain(id);
  });

  it('a turn’s steps are one line in the chat that opens in place', () => {
    expect(operate).toMatch(/Ran \{stepSummary\(results\)\}/);
    expect(stepSummary([{ status: 'failed' }, { status: 'success' }, { status: 'refused' }, { status: 'success' }])).toBe('4 steps · 1 failed · 1 refused');
    expect(stepSummary([{ status: 'pending_approval' }])).toBe('1 step · 1 awaiting approval');
  });
});

describe('a suggestion is a template, not an order', () => {
  it('FlowChat quick actions land in the box to be adjusted — never sent on click', () => {
    expect(operate).not.toMatch(/onClick=\{\(\) => onSendMessage\(qa\.action\)\}/);
    expect(operate).toMatch(/setInput\(qa\.action\);/);
    expect(flowwork).toMatch(/onClick=\{\(\) => setInput\(s\)\}/);
  });
});
