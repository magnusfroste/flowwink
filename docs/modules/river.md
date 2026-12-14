---
id: river
name: River
manual: true
description: Internal team social feed — X / Instagram / Slack-inspired, with threads, reactions, and realtime.
title: "River"
category: modules
---

# River

Internal team social feed — X / Instagram / Slack-inspired. Short messages, images, threaded replies, emoji reactions, realtime.

## What it is
A lightweight internal channel for the staff. Think Slack #general crossed with X: post a status, drop a screenshot, reply in a thread, react with an emoji. Authenticated-only — never exposed to visitors.

## Schema
- `river_posts` — `author_id`, `body`, `media_urls jsonb`, `parent_id` (thread), `pinned`, counters (`reply_count`, `reaction_count`), `link_preview jsonb` (the card under the first link)
- `river_reactions` — `post_id`, `user_id`, `emoji` (unique per triple)
- Storage bucket `river-media` (public read, authenticated upload, owner delete)

## RLS
- Read: any authenticated user
- Insert: `author_id = auth.uid()`
- Update/Delete: author of the row, OR admin
- Pin/Unpin: admin only

## Realtime
Both tables are on the `supabase_realtime` publication. The feed UI subscribes in `useRiverFeed` and invalidates queries on any change so other browsers see new posts/reactions instantly.

## Skills (MCP-exposed)
- `post_to_river` — `action: create | reply | pin | unpin | delete | list`, optional `body`, `parent_id`, `id`, `media_urls[]`
- `preview_river_link` — `post_id`: fetches the card of the post's first link (Open Graph: picture, title, description, site name) through the outbound rule and stores it in `link_preview`; trust `auto`
- `search_river` — `query`, `limit`

Both routed via `agent-execute` handler `module:river` → `executeRiverAction`.

## Routes / UI
- `/admin/river` (admin nav: **Content → River**)
- Composer with markdown body, image upload (max 4), `⌘↵` to post
- Pinned posts float to the top with a primary-tinted card
- URLs and `#tags` auto-link in the rendered body
- The first link gets a card (picture, title, description) under the post (2026-12-14). The page is read by the platform, never the browser (CORS), once when the post is written: the River page calls `preview_river_link` after a person posts, `post_to_river` does it itself for an agent. A video-call link keeps its Join button instead (`supabase/functions/_shared/net/link-preview.ts`, `LinkPreviewCard.tsx`)
- Click "Reply" to open a thread inline with its own composer

## Files
- `src/lib/modules/river-module.ts` — module manifest + skill seeds
- `src/hooks/useRiver.ts` — queries, mutations, upload helper
- `src/pages/admin/RiverPage.tsx` — the feed UI
- `supabase/functions/_shared/execute/core.ts` — `executeRiverAction`
- Migration: creates `river_posts`, `river_reactions`, triggers, RLS, storage bucket

## When to use it
- Team announcements, deploy notes, quick wins, questions, memes, screenshots.
- For SOPs / structured knowledge → use Wiki.
- For customer conversations (chat, email, tickets, forms, calls) → use FlowBox.

<!-- generated:skills:start — written by scripts/generate-module-docs.ts, edits here are overwritten -->
## Skills

These skills are seeded into `agent_skills` when the module is enabled and exposed via MCP.
External operators (FlowPilot, OpenClaw, Claude Desktop, custom MCP clients) can call them directly.

| Skill | Scope | Description |
|-------|-------|-------------|
| `post_to_river` | internal | Post a message to the internal River feed (team social channel, Slack/X-style). This is also the agent's team voice. Use when: announcing a release, sharing a quick win, posting a positive/informat… |
| `search_river` | internal | Search the internal River feed by free-text query against post body. Use when: looking up an internal announcement, finding a thread you remember reading, or summarising what the team posted recent… |
| `share_weekly_knowledge` | internal | Post the weekly knowledge digest to River: new and updated wiki pages plus new KB articles from the last 7 days, as one positive team post. Runs automatically every Monday (cron weekly-knowledge-ri… |

<!-- generated:skills:end -->
