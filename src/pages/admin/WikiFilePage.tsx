import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { signedWikiImageUrl, wikiImageName, WIKI_IMAGE_PREFIX } from '@/lib/wiki-images';

/**
 * A wiki picture's own address (/admin/wiki-files/<name>), opened in a tab:
 * behind every admin gate, it asks for a short-lived URL and goes there. The
 * page text links this path, so it never expires; the picture stays private.
 */
function WikiFile() {
  const { name: raw } = useParams<{ name: string }>();
  const name = wikiImageName(`${WIKI_IMAGE_PREFIX}${raw ?? ''}`);
  const [missing, setMissing] = useState(!name);
  useEffect(() => {
    if (!name) return;
    void signedWikiImageUrl(name).then((url) => {
      if (url) window.location.replace(url);
      else setMissing(true);
    });
  }, [name]);
  return (
    <div className="flex h-full items-center justify-center p-8 text-sm text-muted-foreground">
      {missing ? <p>No wiki picture <code>{raw}</code>.</p> : <Loader2 className="h-5 w-5 animate-spin" />}
    </div>
  );
}

export default function WikiFilePage() {
  return <AdminLayout bare><WikiFile /></AdminLayout>;
}
