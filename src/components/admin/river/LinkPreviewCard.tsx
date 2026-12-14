import { useState } from 'react';
import { cn } from '@/lib/utils';

export interface RiverLinkPreview {
  url: string;
  title: string;
  description?: string;
  image?: string;
  site_name?: string;
}

/**
 * The card under a pasted link — the page's picture, title and description
 * (its Open Graph tags), as Slack and LinkedIn draw it. Fetched by the platform
 * when the post is written and kept on the post (`river_posts.link_preview`,
 * skill `preview_river_link`), so every reader sees the same card without a
 * fetch of their own. A picture that does not load is left out, the text stays.
 */
export function LinkPreviewCard({ preview, compact = false }: { preview: RiverLinkPreview; compact?: boolean }) {
  const [imageOk, setImageOk] = useState(true);
  const showImage = !!preview.image && imageOk;
  return (
    <a
      href={preview.url}
      target="_blank"
      rel="noopener noreferrer"
      data-testid="river-link-preview"
      className={cn(
        'group mt-3 block overflow-hidden rounded-lg border border-border bg-card transition-colors hover:bg-muted/40',
        compact ? 'max-w-md' : 'max-w-xl',
      )}
    >
      {showImage && (
        <img
          src={preview.image}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImageOk(false)}
          className={cn('w-full border-b border-border object-cover', compact ? 'max-h-40' : 'aspect-[1.91/1] max-h-72')}
        />
      )}
      <div className="space-y-0.5 px-3 py-2.5">
        {preview.site_name && (
          <p className="truncate text-xs text-muted-foreground">{preview.site_name}</p>
        )}
        <p className="line-clamp-2 text-sm font-medium leading-snug group-hover:underline">{preview.title}</p>
        {preview.description && !compact && (
          <p className="line-clamp-2 text-[13px] leading-snug text-muted-foreground">{preview.description}</p>
        )}
      </div>
    </a>
  );
}
