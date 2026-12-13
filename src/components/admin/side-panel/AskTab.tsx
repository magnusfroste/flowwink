import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUp } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';

/**
 * The Ask tab of a side panel — a question to FlowPilot about the thing on the
 * page.
 *
 * FlowPilot is the intelligence layer (Law 3): the question goes to FlowChat,
 * pre-filled with what it is about and never sent by itself, where FlowPilot
 * reads the record with its own skills beside everything else it knows. No
 * surface builds a second AI pipeline.
 */
export function AskTab({ subject, intro, suggestions }: {
  /** Prefixed to the question so FlowPilot knows what it is about: `the contact "Anna Berg" (id …)`. */
  subject: string;
  /** One sentence under the tab, in the surface's words. */
  intro: string;
  suggestions: string[];
}) {
  const navigate = useNavigate();
  const [q, setQ] = useState('');

  const ask = (question: string) => {
    const text = question.trim();
    if (!text) return;
    navigate(`/admin/flowchat?prompt=${encodeURIComponent(`About ${subject}: ${text}`)}`);
  };

  return (
    <div className="flex h-full flex-col gap-3 text-[13px]">
      <p className="px-1 text-muted-foreground">{intro}</p>
      <div className="flex flex-col gap-1.5">
        {suggestions.map((s) => (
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
      <form className="relative mt-2" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
        <Textarea
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(q); }
          }}
          placeholder="Ask FlowPilot…"
          aria-label="Ask FlowPilot"
          className="min-h-[72px] resize-none pr-10 text-[13px]"
        />
        <Button type="submit" size="sm" disabled={!q.trim()} className="absolute bottom-2 right-2 h-7 w-7 p-0" aria-label="Ask in FlowChat">
          <ArrowUp className="h-3.5 w-3.5" />
        </Button>
      </form>
    </div>
  );
}
