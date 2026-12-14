-- A link in River shows its card (Magnus 2026-12-14: "när man klistrar in en
-- länk i river, kan OG visas?").
--
-- The page's picture, title, description and site name, read from its Open
-- Graph tags by the platform (skill `preview_river_link`, the outbound rule
-- `fetchPublic`) and kept on the post: fetched once when the post is written,
-- never once per reader. NULL is "no card" — no link, or a page that names
-- itself nothing. Shape: { url, title, description?, image?, site_name? }.

ALTER TABLE public.river_posts
  ADD COLUMN IF NOT EXISTS link_preview jsonb;

COMMENT ON COLUMN public.river_posts.link_preview IS
  'The card under the post''s first link: {url, title, description?, image?, site_name?} from the page''s Open Graph tags, written by preview_river_link. NULL = no card.';
