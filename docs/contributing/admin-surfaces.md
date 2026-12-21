---
title: "Admin surfaces — content first, details on request"
description: The layout rule for admin pages: the thing in the middle, a list on the left, a side panel on the right that stays closed until asked for, and the same four actions top right.
category: general
---

# Admin surfaces — content first, details on request

> The rule every admin page is laid out by. Decided by Magnus on 2026-12-12,
> when optic's wiki had grown to 90 pages and the page had become more
> metadata than content: "the focus should be on the content itself … more
> Apple, less visual clutter but still highly efficient". The model is the
> Claude app, which has the conversation in the middle, a drawer on the right
> (files, terminal, changes) and fixed buttons top right.
>
> Reference implementation: the wiki (`src/pages/admin/WikiPage.tsx`, #1146).

## The four places

```
┌──────────────────────────────────────────────────────────────────────┐
│ [≡] Breadcrumb / Parent / Title          Edit  [Share]  │ [▣]  [···] │  ← top bar
├────────────┬──────────────────────────────────┬──────────────────────┤
│ Search ⌘K  │                                  │ Outline Info History │
│            │   Title                          │ Links Ask        [×] │
│ Pinned     │   Anna · Updated 3 Dec · 4 min   │                      │
│ Recent     │                                  │  (closed until       │
│ All · 90 ▾ │   The content, in a reading      │   the person opens   │
│            │   column.                        │   it)                │
│ (can be    │                                  │                      │
│  put away) │   Linked from 3 · History        │                      │
└────────────┴──────────────────────────────────┴──────────────────────┘
```

### 1. The middle is the thing

- The record, document or conversation the person came for, and nothing in
  front of it. Reading text has no card or frame around it.
- **The reading column is one platform rule** (2026-12-13): centred in the
  space beside the list, as Claude, Notion and Apple Notes do. A narrower
  window moves it left with its margins. No surface sets its own width or
  position: draw it with `ReadingColumn`
  (`src/components/admin/side-panel/ReadingColumn.tsx`): `document` (794 px,
  an A4 sheet's width, since 2026-12-21: every classic document a person
  reads — agreement and template, quote, invoice, wiki, KB, blog, report, an
  uploaded file), `record` (768 px, a record with sections: contact, company,
  deal, booking, ticket) or `full` (a layout of its own). To change how every content page sits, change that file.
  `reading-column-is-one-rule` holds every surface that mounts `SidePanel`
  to it.
- **A text that is printed is written on its sheet** (2026-12-21): an
  agreement's and a template's text sit in `DocumentSheet`
  (`src/components/documents/DocumentSheet.tsx`) — the paper's width and
  margins from Settings → General → Documents: page setup
  (`site_settings.document_page`, `src/lib/document-page.ts`), so what is
  seen is what prints. The same setting is the customer's `@page`
  (`PrintPageRule` on the agreement, quote and invoice pages) and the invoice
  PDF's paper and margins. A screen-only document (wiki, KB, blog, report)
  has no sheet.
- Under the title goes **one line** of who, when and how long, in
  `text-[13px] text-muted-foreground`. No badges, pills, slugs, ids, word
  counts or tag editors above the content.
- What leads elsewhere (links, history, related records) is one quiet row
  under the content, and each item opens the matching tab of the panel.

### 2. Details live in the side panel, closed by default

- Everything a page knows *about* the thing (tags, authors, dates, address,
  outline, history, links, related records) goes in
  `SidePanel` (`src/components/admin/side-panel/SidePanel.tsx`).
- The panel is **closed until the person opens it**. Open or closed and the
  chosen tab are remembered per surface and per device
  (`useSidePanelState(surface, defaultTab)`).
- **Tabs or sections.** A *document* (wiki, KB, blog, a file) reads one
  part at a time: tabs. A *record* (contact, company, deal, invoice) has
  several parts a person wants to see together: **sections**
  (`sections={…}`), stacked under each other, each with its name and a
  count, folded by a click and remembered per device. This is Claude's
  activity panel: it says what each part is and shows them all at once
  (Magnus 2026-12-13, first on the contact). Order: what is ahead (tasks),
  what happened (the log), then the drill-downs, folded from the start
  (`collapsed: true`: emails, visits).
- **What goes where on a record (2026-12-14).** The middle is the RECORD:
  the title, one line, the summary ("where we stand"), then its parts —
  on a contact the deals, the process and the details, last. The panel is
  the ACTIVITY: what happens with the record over time — tasks, the log
  (Note · Call · Email · Meeting and the timeline), emails, visits. A first
  try put tasks, deals, process and details in the panel and left the
  middle nearly empty (Magnus: "vi kanske flyttade för mycket till side
  panel"). A component built for the middle gets a panel form
  (`CrmTasksCard bare`, `RecordDiscussPanel bare`): no card of its own (the
  panel is the frame), one thing per line, fields stacked to fit 320 px.
- **Width.** A docked panel starts at 384 px; the person drags its left edge
  between 320 and 560 (arrow keys on the focused edge, double click to
  reset), remembered per panel and device, never more than 40 % of the
  window. It slides in beside the page without dimming it.
- **A drawer or a docked panel.** The Modules and Integrations pages open a
  *drawer* (`Sheet`, over the page, dimmed): you pick one thing from a grid,
  set it up and go back. A record or a document opens a *docked panel*
  (`SidePanel`, beside the page): you work in the middle with the panel in
  view. Choose by that: settings of one chosen item → drawer; a companion
  to the thing being read → panel.
- A record's panel may start **open** where it docks
  (`useSidePanelState(surface, tab, true)`): its sections are part of the
  first read. On a phone it never opens by itself: a sheet would cover the
  record.
- **What a page makes opens in the panel** (`focus={{ title, content }}`):
  it fills the panel, which widens, with Overview to go back. The chats
  (FlowChat, Flowwork) are the first users: a document or a post the chat
  wrote is their artifact. A chat's panel docks at the page's edge (`edge`)
  and is shown and hidden from the chat's head (`ChatShell panel`).
- In sections, **Ask** is not a section but a mode: the button in the
  panel's head (`ask={…}`) turns the panel into it and back.
- Each surface chooses its tabs or sections. One with nothing to show is
  `hidden`. Typical sets:
  - wiki page, as a record (2026-12-14): Activity = Versions; details = Outline · Info · Links, and Ask in the head
  - report, as a record (2026-12-15): Activity = Versions; details = Info, and Ask in the head; both closed (it is read first), `BOTH_FIT` 1800 px beside its list
  - agreement, as a record (2026-12-14): Activity = Timeline (sent, opened, signed or declined and by whom, ended) · Versions · Agents; details = linked documents, and Ask in the head
  - editor or document, as a record (2026-12-15): KB article — Activity = Versions, details = Settings; uploaded document — Activity = Versions · Signatures, details = Share links; blog post — details only (Settings · SEO, it keeps no history); Ask in the head
  - person (contact, lead), as sections: Tasks · Log · Emails · Visits, and Ask (deals, process and details in the middle)
  - company, as a record (2026-12-15): people, notes and research in the middle; Activity = Timeline (people added, research, quotes, invoices and agreements sent, accepted, signed, paid — each module only when it is on) · Agents; details = Info · Portal, and Ask in the head
  - money (quote, invoice), as a record (2026-12-14): Activity = Timeline · (revisions | credit notes) · Agents; details = what we keep beside it (prepayment and notes, files | the e-invoice), and Ask in the head
- **Ask** is always FlowPilot. It hands the question to FlowChat
  (`/admin/flowchat?prompt=…`), pre-filled with what the page is about and
  never sent by itself. A surface never builds its own AI call (Law 3); see
  `WikiAsk.tsx`.
- On a phone, and in any window under 1024 px, the panel is a sheet: beside
  the admin menu a docked panel left a 768 px window a 136 px column.

### 3. The same actions in the same place

Top right, in this order:

1. **The primary action** (Edit, or the surface's own verb) as a ghost or
   quiet button.
2. **Share**: copy link, plus copy-as-text where it makes sense.
3. A separator, then **the panel toggle** (`PanelRight`, `aria-pressed`).
4. **··· menu** for the rare actions: new, version history, and
   **destructive actions last, after a separator**. Delete never sits next
   to the primary action.

The left of the top bar is a list toggle and the breadcrumb (follow the
record's parent where there is one).

**The record's name is its menu (2026-12-14, first on the contact).** In
Claude the session's name top left ("Flowwink Cloud ▾") opens everything you
do with the session; in Figma and Google Docs the file's name does. A
record does the same: the last crumb is `RecordTitleMenu`
(`src/components/admin/side-panel/RecordTitleMenu.tsx`) — the record's name
with a chevron, opening the actions ON the record (score, jump to a part,
copy link, delete last after a separator). It replaces `···`: the menu sits
by the name of the thing it acts on, and the top right keeps what you do
next (primary, Share) and the panel toggles. Surfaces adopt it one at a
time; until then `···` stays where rule 3 puts it.

**Two panels on a record (2026-12-14, first on the contact).** Claude has
two toggles, the activity panel and the side panel; a record can have both:
- **Activity** (`Activity` icon, left of the two): what HAPPENS with the
  record — tasks, the log and its timeline, what the agents changed
  (`RecordAgentWork`: `agent_activity` rows naming the record, changes only,
  read through the table's policy), emails, visits. Open by default where it
  docks.
- **Side panel** (`PanelRight`, right): what we KNOW about it — contact
  details, source, score, consent — and Ask, a question about the record.
  Closed by default.
- One at a time below 1600 px (opening one closes the other); both beside
  the record above it. Each remembers its width and folds.
- **The deal** follows (2026-12-14): its stage, notes and quotes are the
  middle; Tasks, Log, Notes, Agents and Change history the Activity panel;
  value, team, contact, tags, followers and reports the side panel. A
  timeline or form that goes into a panel takes `bare` (no card, the form
  stacked to the panel's width, an outline Add instead of a filled one).
- **The quote** follows (2026-12-14): the middle stays what the customer
  reads; the Activity panel is its Timeline (`quoteTimeline` — created, sent,
  opened, reminded, accepted or declined by whom, invoiced, paid), Revisions
  and Agents; prepayment, internal notes, files and Ask the side panel; its
  number in the breadcrumb is the menu (approval, the status steps, delete
  last). A component that only ever lives in a panel draws no card or title
  of its own — the section names it.

**A chat has the record's two panels (2026-12-19).** FlowChat and Flowwork
read like Claude: **Activity** (what happens in the session — Running, the
last turn's Steps, Changes waiting for approval) open where it docks, and the
**side panel** (what it made and knows — Outputs, Context, Sources) closed
until asked for or until the chat makes something, which opens there.
`useChatPanels` keeps the pair, one at a time below 1600 px. The head carries
actions only (call, settings, New) and the two toggles: the mode, the sources,
the skills and the session's length are told in Context, never as badges.
**A service and a product are records (2026-12-19).** A service (a
`subscriptions` row) is `/admin/subscriptions/:id` (`ServiceDetailPage`): the
price per period, delivered or waiting, the commitment, the next invoice, its
agreement and its invoices in the middle; History (`serviceHistory`), notes and
agents in Activity; customer, billing and the provider's ids in the side panel.
The list and the page take their steps and words from one place
(`src/lib/service-actions.ts`). A product is `/admin/products/:id`
(`ProductRecordPage`; `ProductDetailPage` is the shop's): the price, the
description, the customers who have it, the quotes it is on and the agreement
texts that follow it; sale, stock and codes in the side panel; Edit is the
primary action and opens the product dialog.
**A service order is a record (2026-12-20).** `/admin/field-service/:id`
(`ServiceOrderDetailPage`): the job in the middle — address, time, what is to
be done, its visits (clock in and out, proof) and its lines; History
(`serviceOrderHistory`), notes and agents in Activity; customer, SLA,
recurrence, links and packages in the side panel
(`field-service/ServiceOrderParts.tsx`). The next step — Schedule or Complete —
is the primary action; Cancel order is last in the number's menu. The
five-tab dialog is gone.
**A contract template is a record (2026-12-20).**
`/admin/contracts/templates/:id` (`ContractTemplatesPage`): the library on the
left (name and one line, search first, type and language filter it), the text
in the middle, read by default, Edit turns it into the editor; Details holds
Settings · Comes with these products · Always attached · Tokens and Ask;
Activity holds Versions (`contract_template_versions`, written by the row's
trigger whoever saves; a restore is a new version) and the agreements drafted
from it. The dialog is gone; the old `?template=<id>` link leads to the
address. Delete is last in the name's menu.
The list is a `ListColumn` (`src/components/admin/side-panel/ListColumn.tsx`,
2026-12-21): the mirror of the panel's edge — 288 px to start, dragged by its
right edge between 224 and 520, remembered per surface and device — and, as a
mail client's message list, names wrap. The contract templates list shows the
name and its language (`Order · SV`): the text is read in the middle and the description is under
Settings. One heading: a text that opens with its own `# heading` is titled
by it, and the template's name is said in the line below. A new left list
uses it.
**The same rule off a record (2026-12-14).** A chat's session is a record:
its header reads `FlowChat / <session> ▾` (`ChatSessionTitle` in
`ChatShell`'s `session` slot) — new, rename, copy link where the surface has
an address for a session, all sessions, delete last. FlowPilot's status bar
reads `FlowPilot ▾` (behaviour, what needs you, FlowChat, copy link,
Modules) and ends with an Activity toggle: what it changed lately
(`AgentWorkList scope={{ agent }}`, the reader behind a contact's Agents
section). Tabs stay in the middle — they are where you read, not what you
do. A wiki page has both panels and the name menu, like a contact: its
versions are its Activity, the outline, tags and links its details, both
closed until asked for (it is read first), and below `BOTH_FIT` (1800 px —
it has its page list too) one at a time. **The editors follow (2026-12-15):**
a KB article and an uploaded document have both panels the same way (their
versions — and a document's signatures — are Activity, closed until asked
for), and every editor's name in the breadcrumb is its menu. A page with
nothing happening of its own (a blog post keeps no history) has only the
details panel and the name menu — never an empty Activity panel.
**A support case follows (2026-12-15)** and stopped being a drawer: a record
needs an address (`/admin/tickets/:id`). The middle is the conversation and
the answer box; Activity the timeline, time and agents; the side panel
status, owner, requester, tags, suggested articles and Ask. A record shown
in a drawer over its list is a record without an address — make it a page.
**An order follows (2026-12-15)**: what was bought, where it goes and the
fulfillment in the middle; notes, history and agents in Activity; payment,
customer, invoice, tags and followers in the side panel.
**A booking follows (2026-12-15)**: who comes, when and what they told us
before in the middle; the booking's history, notes and agents in Activity;
status, staff, the customer's contact and internal notes in the side panel.
Delete sits last in the name's menu and says that cancelling keeps a record.
**A return follows (2026-12-17)**: what comes back, what the customer said
and where the refund stands in the middle, the next step (approve, receive,
inspect, refund) as the primary action; history, pickups, what goes back to
the supplier, notes and agents in Activity; customer, order, the label and
the confirmation mail, internal notes in the side panel.
**A project follows (2026-12-19)** and stopped being state on the list page:
`/admin/projects/:id` (`ProjectDetailPage`). Where it stands and the work —
board, areas, timeline, milestones, capacity — in the middle; what changed,
the reports about it and the agents in Activity, closed until asked for
because the board needs the width; client, deadline, budget and visibility in
the side panel. The project list stays on the left (`ProjectRail`, put away
with the left toggle), because a team moves between many projects;
`/admin/projects` is the list, the tasks across projects and the changes, and
`?project=<id>` leads to the page.

### 4. The list on the left is for coming back; search is for finding

- **Search first**, as the heaviest element in the column, opened with ⌘K.
  It is a palette (`Dialog` + `Command` with `shouldFilter={false}`) where
  words search the text and `key:value` narrows in the same field
  (`tag:` today, see `parseWikiQuery`).
- Then three short lists: **Pinned** (the person's own), **Recent** and
  **All**.
- **Every item appears once.** A label (tag, category, status) is a
  **filter** on the list, never a group the item is repeated under. Grouped
  by tag, optic's 90 pages made ~190 rows.
- The list can be **put away** (remembered per device) and keeps a
  draggable width. On a phone it is a sheet.
- Creating something is a quiet `+` icon with an `aria-label`, never a
  filled full-width button.

## Visual quietness

- **One filled button per screen at most**, and only while the person is
  doing something (Save while editing). Reading screens have none.
- Design tokens only (`bg-muted`, `text-muted-foreground`, `border-border/60`).
  Secondary text is 12–13 px. Hierarchy comes from size and weight, not
  colour, borders or boxes.
- Section labels are sentence case at `text-xs font-medium text-muted-foreground`,
  not uppercase tracking.
- Icons-only buttons carry `aria-label`. Hover reveals affordances (pin), and
  state is always visible (a pinned item shows its pin).

## Where state is kept

| What | Where | Why |
|---|---|---|
| Panel open or closed, chosen tab, list shown, column width | `localStorage`, per device | How one screen is arranged; a width from a 34-inch screen is wrong on a laptop |
| Pins, ownership lens, anything that is a way of working | `profiles.preferences` | Follows the person between devices |

## Adopting it on a surface

The column: `<main className="min-w-0 flex-1"><ReadingColumn width="record">…` (see `LeadDetailPage.tsx`).

1. Move metadata out from above the content into `SidePanel` tabs; keep one
   line under the title.
2. Put the actions in the top-bar order above; move delete into `···`.
3. If the surface has a list, show each item once, labels as a filter,
   search first.
4. Add an **Ask** tab that hands off to FlowChat.
5. Write or extend a guard that reads the surface. The wiki's is
   `src/lib/__tests__/wiki-reading-surface.guardrails.test.ts`, and
   new surfaces follow its shape.
6. Look at it in a browser at 390, 768 and 1280 px before calling it done.

Not every admin page is a reading surface. Dashboards, tables and settings
keep their own shape, but take rules 3 (actions) and the visual quietness
section.
