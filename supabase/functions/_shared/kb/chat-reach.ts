/**
 * Whether a knowledge-base article reaches the site chat — said in the answer
 * to every write, from the instance's own dials, so an agent learns the
 * consequence of what it just did instead of remembering it from a manual.
 *
 * Optic, 2026-12-05: Svante's Claude unpublished 35 public articles in one
 * session. Every answer was `{ article_id, status: 'unpublished' }`; nothing
 * said that the visitor chat had just lost them as ground, or how many were
 * left. And the skill's description says "visitors and the site chat"
 * unconditionally, also on an instance where the chat is off.
 *
 * The rule is the chat's own (chat-completion): the Chat module answers
 * visitors, `chat.includeKbArticles === true` lets it read the knowledge
 * base, and only published, public articles not opted out with
 * `include_in_chat: false` are retrieved.
 */

export interface ChatDials {
  /** The Chat module is on (site_settings.modules.chat.enabled). */
  moduleOn: boolean;
  /** chat.includeKbArticles === true — absent reads as off, as chat-completion reads it. */
  readsKnowledgeBase: boolean;
}

export interface ArticleFacts {
  is_published: boolean | null | undefined;
  visibility: string | null | undefined;
  include_in_chat: boolean | null | undefined;
}

export interface ChatReach {
  reaches_site_chat: boolean;
  /** Why not, in the order a person would fix it. Absent when it reaches. */
  why_not?: string;
}

export function chatDialsFrom(
  modulesValue: unknown,
  chatValue: unknown,
): ChatDials {
  const modules = (modulesValue ?? {}) as Record<string, { enabled?: boolean } | undefined>;
  const chat = (chatValue ?? {}) as Record<string, unknown>;
  return {
    moduleOn: modules.chat?.enabled === true,
    readsKnowledgeBase: chat.includeKbArticles === true,
  };
}

export function chatReach(dials: ChatDials, article: ArticleFacts): ChatReach {
  if (!dials.moduleOn) {
    return { reaches_site_chat: false, why_not: 'The Chat module is off: no site chat answers visitors on this instance.' };
  }
  if (!dials.readsKnowledgeBase) {
    return { reaches_site_chat: false, why_not: 'The site chat does not read the knowledge base (Chat settings → "Answer from the knowledge base", chat.includeKbArticles).' };
  }
  if (article.is_published !== true) {
    return { reaches_site_chat: false, why_not: 'The article is not published: drafts are not indexed.' };
  }
  if (article.visibility === 'internal') {
    return { reaches_site_chat: false, why_not: 'The article is internal: only staff-facing agents read it.' };
  }
  if (article.include_in_chat === false) {
    return { reaches_site_chat: false, why_not: 'The article is opted out of the chat (include_in_chat: false).' };
  }
  return { reaches_site_chat: true };
}
