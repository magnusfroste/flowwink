import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUp } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';

const SUGGESTIONS = [
  'Summarise this page in three points',
  'What is missing or out of date here?',
  'Which other pages say something different?',
];

/**
 * Ask FlowPilot about the page — the Ask tab of the side panel.
 *
 * FlowPilot is the intelligence layer (Law 3): the question goes to FlowChat,
 * pre-filled with which page it is about and never sent by itself, where
 * FlowPilot reads the page with its own wiki skills beside the rest of what it
 * knows. No second pipeline lives in the wiki.
 */
export function WikiAsk({ slug, title }: { slug: string; title: string }) {
  const navigate = useNavigate();
  const [q, setQ] = useState('');

  const ask = (question: string) => {
    const text = question.trim();
    if (!text) return;
    const prompt = `About the wiki page "${title}" (slug ${slug}): ${text}`;
    navigate(`/admin/flowchat?prompt=${encodeURIComponent(prompt)}`);
  };

  return (
    <div className="flex h-full flex-col gap-3 text-[13px]">
      <p className="px-1 text-muted-foreground">
        Ask FlowPilot about this page. Your question opens in FlowChat, where it reads the page alongside the rest of the wiki.
      </p>
      <div className="flex flex-col gap-1.5">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => ask(s)}
            className="rounded-lg border px-3 py-2 text-left hover:bg-muted"
          >
            {s}
          </button>
        ))}
      </div>
      <form
        className="relative mt-2"
        onSubmit={(e) => { e.preventDefault(); ask(q); }}
      >
        <Textarea
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(q); }
          }}
          placeholder="Ask about this page…"
          aria-label="Ask about this page"
          className="min-h-[72px] resize-none pr-10 text-[13px]"
        />
        <Button type="submit" size="sm" disabled={!q.trim()} className="absolute bottom-2 right-2 h-7 w-7 p-0" aria-label="Ask in FlowChat">
          <ArrowUp className="h-3.5 w-3.5" />
        </Button>
      </form>
    </div>
  );
}
