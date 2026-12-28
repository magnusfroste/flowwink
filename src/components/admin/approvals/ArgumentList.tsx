import { skillInWords } from '@/lib/approval-subject';
import { valueInWords } from '@/lib/value-in-words';

/**
 * What an agent proposes to send, as a person reads it: each field in words,
 * plain values as text, and only a nested structure as code. Every field is
 * shown — approving runs the action with exactly these values (2026-12-20;
 * the queues printed the arguments as one JSON block).
 */
export function ArgumentList({ args, omit = [] }: { args: Record<string, unknown>; omit?: string[] }) {
  const entries = Object.entries(args).filter(([k]) => !omit.includes(k));
  if (entries.length === 0) return null;
  return (
    <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[max-content_1fr]">
      {entries.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="pt-0.5 text-xs text-muted-foreground">{skillInWords(k)}</dt>
          <dd className="min-w-0 break-words text-sm">
            {typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' ? (
              valueInWords(v)
            ) : v == null ? (
              <span className="text-muted-foreground">—</span>
            ) : (
              <pre className="max-h-48 overflow-auto whitespace-pre-wrap font-mono text-xs">{JSON.stringify(v, null, 2)}</pre>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
