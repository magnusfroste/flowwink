/**
 * Guardrail: a knowledge-base write says what it means for the site chat.
 *
 * Optic, 2026-12-05: a colleague's agent unpublished 35 public articles and
 * each answer was `{ article_id, status: 'unpublished' }` — nothing said the
 * visitor chat had lost them, or how many it still reads. The answer now
 * carries `site_chat`, judged by the chat's own rule (kb/chat-reach.ts):
 * module on, includeKbArticles, published, public, not opted out.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chatDialsFrom, chatReach } from '../../../supabase/functions/_shared/kb/chat-reach';

const ROOT = resolve(__dirname, '../../..');
const core = readFileSync(join(ROOT, 'supabase/functions/_shared/execute/core.ts'), 'utf8');
const chat = readFileSync(join(ROOT, 'supabase/functions/chat-completion/index.ts'), 'utf8');

const on = { moduleOn: true, readsKnowledgeBase: true };
const live = { is_published: true, visibility: 'public', include_in_chat: true };

describe('chat reach of a KB article', () => {
  it('a published public article reaches a chat that reads the knowledge base', () => {
    expect(chatReach(on, live)).toEqual({ reaches_site_chat: true });
    expect(chatReach(on, { ...live, include_in_chat: null })).toEqual({ reaches_site_chat: true });
  });

  it('says why not, the instance before the article', () => {
    expect(chatReach({ ...on, moduleOn: false }, { ...live, is_published: false }).why_not).toMatch(/Chat module is off/);
    expect(chatReach({ ...on, readsKnowledgeBase: false }, live).why_not).toMatch(/includeKbArticles/);
    expect(chatReach(on, { ...live, is_published: false }).why_not).toMatch(/not published/);
    expect(chatReach(on, { ...live, visibility: 'internal' }).why_not).toMatch(/internal/);
    expect(chatReach(on, { ...live, include_in_chat: false }).why_not).toMatch(/include_in_chat: false/);
  });

  it('reads the dials as the chat does: absent means off', () => {
    expect(chatDialsFrom({ chat: { enabled: true } }, { includeKbArticles: true })).toEqual(on);
    expect(chatDialsFrom({}, {})).toEqual({ moduleOn: false, readsKnowledgeBase: false });
    expect(chatDialsFrom(null, null)).toEqual({ moduleOn: false, readsKnowledgeBase: false });
    // The rule it mirrors: chat-completion adds kb_articles only on the dial
    // and drops an article opted out with include_in_chat=false.
    expect(chat).toContain("...(settings?.includeKbArticles ? ['kb_articles'] : [])");
    expect(chat).toContain('c.metadata.include_in_chat === false');
  });

  it('every KB write answers through withChatReach', () => {
    const start = core.indexOf('async function executeKbAction(');
    const end = core.indexOf('\n}\n', start);
    const body = core.slice(start, end);
    expect(body).toContain("return withChatReach({ article_id: data.id, status: 'unpublished' }, data.id);");
    expect(body).toContain("return withChatReach({ article_id: data.id, slug: data.slug, status: 'published' }, data.id);");
    expect(body.match(/return withChatReach\(\{/g)?.length).toBe(4);
    expect(body).toContain('chatDialsFrom(byKey.modules, byKey.chat)');
  });
});
