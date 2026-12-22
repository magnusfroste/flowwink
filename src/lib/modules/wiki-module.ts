import { defineModule } from '@/lib/module-def';
import { z } from 'zod';
import type { SkillSeed } from '@/lib/module-bootstrap';

/**
 * Wiki — internal TEdit-style knowledge wiki / intranet.
 *
 * What this module owns:
 *   - `wiki_pages` table (slug PK, content_md, RLS authenticated read+write,
 *     admin delete)
 *   - Admin UI under `/admin/wiki/:slug` with double-click-to-edit and
 *     `[[WikiWord]]` / `CamelCase` auto-linking that creates missing pages
 *     on click.
 *
 * Skills exposed to FlowPilot / MCP (handler `module:wiki`):
 *   - `manage_wiki_page`  — list / get / create / update / delete
 *   - `search_wiki`       — full-text-ish search over title + content
 *
 * Flowwork integration:
 *   - The `workspace-chat` edge function exposes `wiki` as a selectable
 *     knowledge source so support staff can ground answers in the intranet.
 *
 * @see docs/modules/wiki.md
 */

const inputSchema = z.object({
  action: z.enum(['get_config']).default('get_config'),
});
const outputSchema = z.object({
  success: z.boolean(),
  error: z.string().optional(),
});

type Input = z.infer<typeof inputSchema>;
type Output = z.infer<typeof outputSchema>;

const WIKI_SKILLS: SkillSeed[] = [
  {
    name: 'manage_wiki_page',
    description:
      'Manage internal wiki pages (intranet): list, get, create, update, delete, and upload_image (a picture for a page, answered as a markdown line). THE skill whenever someone asks for a wiki page — "skriv en wikisida om X", "skapa en intern sida i wikin", "uppdatera wikisidan". update with content_md REPLACES the whole body — to change a phrase or a paragraph use replace ([{ find, with }]: only the named text changes, the page is not re-sent), for an addition use append_md, and never regenerate a page you have not read in full. Use when: creating or editing any wiki page; drafting onboarding notes; updating an internal SOP; capturing a process; seeding the intranet with a new topic. NOT for: product documentation pages (manage_docs_page); public knowledge base articles (manage_kb_article); public website pages (manage_page); blog posts (write_blog_post).',
    category: 'content',
    handler: 'module:wiki',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'manage_wiki_page',
        description:
          'Manage internal wiki pages (intranet): list, get, create, update, delete, upload_image (a picture for a page: answers the markdown line to place). On update, content_md replaces the ENTIRE body; replace changes named text in place; append_md adds a section without touching what is already there.',
        parameters: {
          type: 'object',
          properties: {
            action: {
              type: 'string',
              enum: ['list', 'get', 'create', 'update', 'delete', 'upload_image'],
            },
            content_base64: {
              type: 'string',
              description: 'upload_image: the picture\'s bytes, base64 (a data: prefix is accepted). Max 10 MB.',
            },
            mime_type: {
              type: 'string',
              enum: ['image/png', 'image/jpeg', 'image/webp', 'image/gif'],
              description: 'upload_image: the picture\'s type.',
            },
            alt: {
              type: 'string',
              description: 'upload_image: what the picture shows — the alt text in the markdown it answers.',
            },
            slug: {
              type: 'string',
              description:
                'Wiki page slug — PascalCase WikiWord (e.g. "OnboardingChecklist"). Required for get/update/delete; optional for create (derived from title if absent).',
            },
            title: {
              type: 'string',
              description: 'Human-readable page title. Required for create.',
            },
            content_md: {
              type: 'string',
              description:
                'REQUIRED for create; on update it REPLACES the entire body — everything not re-sent is lost. Full markdown body of the page — write the actual content, not just a stub or a title placeholder. The title is shown above the body: do NOT start content_md with a heading that repeats it (no "# <title>") — begin with the content, and use ## for the sections. Use [[WikiWord]] or CamelCase to auto-link to other pages. The server rejects empty strings with an explicit error.',
            },
            append_md: {
              type: 'string',
              description:
                'Append this markdown as a new section at the end — use for ADDITIVE changes instead of regenerating the whole body; full-body content_md REPLACES everything.',
            },
            replace: {
              type: 'array',
              description:
                'update: change part of the body WITHOUT sending the body — the way to fix a phrase, a figure or a paragraph on a long page. Each edit names the text as it stands (find, matched exactly) and what replaces it (with; "" removes it). find must occur exactly once unless all is true. All edits apply or none does; one call is one revision. Not together with content_md.',
              items: {
                type: 'object',
                properties: {
                  find: { type: 'string', description: 'The text as it stands in the page — exact case, spaces and line breaks. Long enough to occur once.' },
                  with: { type: 'string', description: 'What replaces it. An empty string removes the text.' },
                  all: { type: 'boolean', description: 'true: change every occurrence (a renamed product, a term). Default false: the text must occur exactly once.' },
                },
                required: ['find', 'with'],
              },
            },
            tags: {
              type: 'array',
              items: { type: 'string' },
              description: 'create/update: the page\'s tags — lowercase labels the wiki groups on ("möte", "sälj", "instruktion"). On update this REPLACES the field; use add_tags to add. Read wiki_tags first and reuse an existing tag rather than a new spelling.',
            },
            add_tags: {
              type: 'array',
              items: { type: 'string' },
              description: 'update: tags to add to the field without touching the others.',
            },
            tag: {
              type: 'string',
              description: 'list: only pages bearing this tag (field or a #tag written in the body).',
            },
            limit: {
              type: 'number',
              description: 'list: max rows to return (default 50, max 200).',
            },
          },
          required: ['action'],
          additionalProperties: false,
        },
      },
    },
    instructions: `## manage_wiki_page
### What
CRUD for the internal wiki / intranet (\`wiki_pages\`). Pages are keyed by a
PascalCase \`slug\` (e.g. \`OnboardingChecklist\`). Body is markdown and may
contain \`[[WikiWord]]\` or bare \`CamelCase\` links — clicking a missing one
in the UI auto-creates the page.

### When to use
- An admin asks to draft an onboarding doc, SOP, runbook, or team note.
- Support staff need a single internal place for "how do we handle X".
- You're seeding the intranet with a new topic that doesn't belong on the
  public website, blog, or KB.

### Adding to a page vs rewriting it
\`update\` is **whole-body replacement**: whatever \`content_md\` you send
becomes the page, and every section you did not re-send is gone. Regenerating
a body from memory is how sections disappear silently.
- **Adding** a section, a note, a new step → **\`append_md\`**. The server reads
  the stored body and concatenates \`\\n\\n\` + your markdown. Nothing existing
  can be lost, and the revision is recorded exactly like any other update.
- **Changing** a phrase, a figure, a paragraph → **\`replace\`**:
  \`[{ find: "the text as it stands", with: "the new text" }]\`. The server
  reads the stored body, changes exactly what you named and writes once. You
  do not send the page, so nothing else can change — on a long page this is
  one short call instead of the whole body again. \`find\` is matched exactly
  and must occur once; \`all: true\` changes every occurrence (a renamed
  product). All edits apply or none does: a refusal lists \`failed_edits\`
  (not in the page, or occurs N times) and nothing was written.
- **Rewriting** the page on purpose → \`content_md\`, and only after an
  \`action: 'get'\` so you are replacing text you have actually read. Never
  rewrite a page to change a phrase, and never in several calls: between the
  first and the last the page is a fragment.
- \`append_md\` with \`content_md\`: \`content_md\` wins (full replacement) and
  the response says so. \`replace\` with \`content_md\` is refused; \`replace\`
  with \`append_md\` edits first, then appends.

### Parameters
- **action**: list | get | create | update | delete
- **slug**: identifies the page for get/update/delete; a **title** works too —
  get and update resolve slug → exact title → derived PascalCase slug. For
  create the slug is derived from title if omitted.
- **title**: required for create.
- **content_md**: **REQUIRED for create; on update it REPLACES the whole body.**
  Pass the full markdown — the server rejects empty strings to prevent
  blank-page artifacts. Use \`[[Slug]]\` or \`CamelCase\` to link.
  **The title is the page's heading** — the wiki draws it above the body. Do
  not open \`content_md\` with \`# <title>\` or any heading that repeats or
  shortens it: readers saw the title twice (optic, 2026-12-13, 30 of 91
  pages). Begin with the first sentence of content; sections are \`##\`.
- **append_md**: additive alternative to content_md on update — appended as a
  new section at the end.
- **replace**: \`[{ find, with, all? }]\` on update — changes the named text in
  place. The answer carries \`edits\` (how many times each was replaced).
- **tags** / **add_tags**: labels the wiki groups on (the left column is
  grouped by tag, not by tree). A page may bear several. \`tags\` replaces the
  field, \`add_tags\` adds. A \`#tag\` written in the body counts too and
  follows the text — it cannot be removed through the field. Call
  \`wiki_tags\` first and reuse what exists: "möte" and "möten" are one tag
  misspelled twice. Meeting notes: tag the series ("tisdagsmöte") and the
  area ("sälj"), never the week — the date orders the series.
- **tag** (list): only pages bearing that tag.

### Pictures
A wiki page is plain markdown, and so is a picture in it:
\`![What it shows](/admin/wiki-files/<name>)\`. The wiki's pictures live in
their own private store — only people signed in to the wiki see them; the path
in the text never expires.
1. \`action: 'upload_image'\` with \`content_base64\`, \`mime_type\`
   (image/png | image/jpeg | image/webp | image/gif, max 10 MB) and \`alt\`.
   It answers \`markdown\` and \`path\`; nothing is placed yet.
2. Place the line with \`update\`: \`append_md\` for the end of the page, or
   \`replace\` ([{ find: "the paragraph it follows", with: "the paragraph\\n\\n<markdown>" }]).
- A picture already on the web can be linked as it stands
  (\`![alt](https://…)\`) — but anyone with that address sees it.
- Never invent a \`/admin/wiki-files/\` path: only one upload_image answered opens.

### Edge cases
- Delete is admin-only (RLS enforced).
- Slug collisions on create return an error — pick a different title.
- \`get\` with no match returns \`found: false\` **plus** \`error\` and \`hint\` —
  follow the hint (action=list or search_wiki) instead of concluding the topic
  is undocumented.`,
  },
  {
    name: 'search_wiki',
    description:
      'Search the internal wiki by words against title and markdown body: pages bearing all the words first, else those bearing some (the answer says which). Use when: finding existing intranet pages before creating duplicates; answering a support/HR question that may already be documented; building a list of related pages. NOT for: public knowledge base search (search_kb); every place an exact phrase occurs, across wiki, pages, blog and KB (find_in_content).',
    category: 'content',
    handler: 'module:wiki',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'search_wiki',
        description:
          'Search internal wiki pages (title + content) and return matches.',
        parameters: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description: 'Free-text search query.',
            },
            limit: {
              type: 'number',
              description: 'Max matches to return (default 10, max 50).',
            },
            tag: {
              type: 'string',
              description: 'Only pages bearing this tag (see wiki_tags).',
            },
          },
          required: ['query'],
          additionalProperties: false,
        },
      },
    },
    instructions: `## search_wiki
### What
Word search over wiki page title + content_md. Each word is matched on its
own, anywhere in the page.
### When to use
- Before creating a new wiki page, check for existing coverage.
- Looking up an internal process during a support chat.
### Parameters
- **query**: required free-text — a few words, not a sentence.
- **limit**: optional, defaults to 10.
- **tag**: optional — narrow to pages bearing the tag.
### The answer
- \`match: "all_terms"\` — every page bears every word, title hits first.
- \`match: "some_terms"\` — no page bears them all; these bear some, most
  first, each with \`matched_terms\`. Shorten the query before concluding
  the topic is undocumented.
- \`excerpt\` is the text around the first matched word, not the page's opening.
- An exact phrase, counted, across wiki, pages, blog and KB: \`find_in_content\`.`,
  },
  {
    name: 'wiki_tags',
    description:
      'Which tags the wiki uses and how many pages bear each, plus how many pages have none. The left column groups pages by these. Use when: about to tag a page (reuse an existing tag over a new spelling), finding the untagged pages to label, describing how the wiki is organised. NOT for: reading pages (manage_wiki_page, search_wiki).',
    category: 'content',
    handler: 'rpc:wiki_tags',
    scope: 'internal',
    tool_definition: {
      type: 'function',
      function: {
        name: 'wiki_tags',
        description: 'Read-only: {tags:[{tag, pages}], untagged}. Most used first.',
        parameters: { type: 'object', properties: {} },
      },
    },
  },
  {
    name: 'manage_wiki_hierarchy',
    description:
      'Organize wiki pages into a parent/child tree: set a page\'s parent, fetch the full tree, or list direct children. Use when: structuring the intranet (e.g. all SOPs under a Handbook page), rendering navigation, moving a page. NOT for: editing page content (manage_wiki_page) or permissions (manage_wiki_permissions).',
    category: 'content',
    handler: 'rpc:manage_wiki_hierarchy',
    scope: 'internal',
    trust_level: 'notify',
    tool_definition: {
      type: 'function',
      function: {
        name: 'manage_wiki_hierarchy',
        description: 'set_parent/tree/children over wiki_pages.parent_slug. Cycles are rejected; tree returns a flat depth-first list with depth + path.',
        parameters: {
          type: 'object',
          required: ['p_action'],
          properties: {
            p_action: { type: 'string', enum: ['set_parent', 'tree', 'children'] },
            p_slug: { type: 'string', description: 'Page slug (set_parent/children)' },
            p_parent_slug: { type: 'string', description: 'New parent slug; omit/null to move the page to the top level' },
          },
        },
      },
    },
    instructions:
      'set_parent rejects self-parenting and cycles (moving a page under its own descendant). Deleting a parent page re-roots its children (parent_slug set to NULL), it does not delete them.',
  },
  {
    name: 'wiki_page_history',
    description:
      'Version history for wiki pages: list revisions, read an old revision, restore one. Every content/title edit and every delete is captured automatically. Use when: reviewing what changed on a page, recovering overwritten or deleted content. NOT for: current content (manage_wiki_page get).',
    category: 'content',
    handler: 'rpc:wiki_page_history',
    scope: 'internal',
    trust_level: 'notify',
    tool_definition: {
      type: 'function',
      function: {
        name: 'wiki_page_history',
        description: 'list (per slug, newest first) / get (full revision body) / restore (write a revision back — recreates deleted pages).',
        parameters: {
          type: 'object',
          required: ['p_action'],
          properties: {
            p_action: { type: 'string', enum: ['list', 'get', 'restore'] },
            p_slug: { type: 'string', description: 'Page slug (list)' },
            p_revision_id: { type: 'string', format: 'uuid', description: 'Revision id (get/restore)' },
            p_limit: { type: 'integer', default: 20, description: 'list: max revisions (max 100)' },
          },
        },
      },
    },
    instructions:
      'Revisions store the page state BEFORE each change. restore is admin-only and itself creates a new revision, so nothing is ever lost. If the page was deleted, restore recreates it.',
  },
  {
    name: 'manage_wiki_permissions',
    description:
      'Per-page wiki access control: visibility (internal = all authenticated staff, admin = admins only) and editable_by (authenticated or admin). Use when: locking a policy page so only admins can edit it, hiding a sensitive page from non-admins, auditing page permissions. NOT for: page content (manage_wiki_page) or hierarchy (manage_wiki_hierarchy).',
    category: 'content',
    handler: 'rpc:manage_wiki_permissions',
    scope: 'internal',
    trust_level: 'notify',
    tool_definition: {
      type: 'function',
      function: {
        name: 'manage_wiki_permissions',
        description: 'get (one page, or all pages when slug omitted) / set (admin-only) visibility + editable_by. Enforced by RLS.',
        parameters: {
          type: 'object',
          required: ['p_action'],
          properties: {
            p_action: { type: 'string', enum: ['get', 'set'] },
            p_slug: { type: 'string', description: 'Page slug (required for set; omit on get to list all)' },
            p_visibility: { type: 'string', enum: ['internal', 'admin'], description: 'Who can read the page' },
            p_editable_by: { type: 'string', enum: ['authenticated', 'admin'], description: 'Who can edit the page' },
          },
        },
      },
    },
    instructions:
      'Defaults are visibility=internal, editable_by=authenticated (the classic open wiki). set is admin-only and enforced at the database level (RLS), not just in the UI.',
  },
];

export const wikiModule = defineModule<Input, Output>({
  id: 'wiki',
  name: 'Wiki',
  version: '1.0.0',
  processes: ['hire-to-retire'],
  maturity: 'L4',
  description:
    'Internal TEdit-style wiki / intranet with page hierarchy, automatic version history (list/diff/restore), and per-page permissions (visibility + edit lock, RLS-enforced). CamelCase / [[WikiWord]] auto-linking creates missing pages on click. Surfaces as a selectable knowledge source in Flowwork.',
  capabilities: ['data:read', 'data:write', 'content:receive'],
  tier: 'standard',
  inputSchema,
  outputSchema,
  skills: ['manage_wiki_page', 'search_wiki', 'manage_wiki_hierarchy', 'wiki_page_history', 'manage_wiki_permissions'],
  data: {
    tables: ['wiki_page_revisions', 'wiki_pages'],
  },
  skillSeeds: WIKI_SKILLS,
  async publish(_input: Input): Promise<Output> {
    return { success: true };
  },
});
