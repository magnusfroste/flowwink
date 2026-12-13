import { getDocumentSignedUrl } from '@/hooks/useDocuments';

/** A file size as people read it. */
export const fmtBytes = (n: number | null | undefined) => {
  if (!n) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
};

/** Opens a stored file (a short-lived signed URL) or an external one. */
export async function openDocumentFile(path: string) {
  if (/^https?:\/\//i.test(path)) {
    window.open(path, '_blank', 'noopener');
    return;
  }
  const url = await getDocumentSignedUrl(path, 120);
  if (url) window.open(url, '_blank', 'noopener');
}
