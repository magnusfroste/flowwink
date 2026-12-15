import { useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { MessageSquareQuote, Send } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { cn } from "@/lib/utils";
import { type Ticket, useAddTicketComment, useTicketComments } from "@/hooks/useTickets";
import { useCannedResponses, useIncrementCannedUsage } from "@/hooks/useCannedResponses";

/*
 * The case's conversation — the middle of the ticket page: what the customer
 * wrote, what we answered, the team's notes between, and the box to answer
 * in. It was the bottom of a 520 px drawer, under status, owner, tags,
 * suggestions, a timeline and time tracking.
 */
export function TicketConversation({ ticket }: { ticket: Ticket }) {
  const { data: comments = [] } = useTicketComments(ticket.id);
  const addComment = useAddTicketComment();
  const { data: cannedResponses = [] } = useCannedResponses(true);
  const incrementUsage = useIncrementCannedUsage();
  const [newComment, setNewComment] = useState("");
  // A reply is mailed to the customer; a note is the team's. The box wrote
  // every comment as a public reply and said "Add a comment…" — harmless while
  // nothing was mailed, a leak the day replies are (2026-11-18). The person
  // chooses, and the box says who will read it.
  const [commentKind, setCommentKind] = useState<"reply" | "note">("reply");

  const handleAddComment = () => {
    if (!newComment.trim()) return;
    addComment.mutate(
      { ticket_id: ticket.id, content: newComment.trim(), is_internal: commentKind === "note" },
      { onSuccess: () => setNewComment("") }
    );
  };

  const insertCanned = (id: string, body: string) => {
    setNewComment((prev) => (prev ? `${prev}\n\n${body}` : body));
    incrementUsage.mutate(id);
  };

  return (
    <section className="space-y-6">
      <h2 className="text-sm font-medium">
        Conversation <span className="font-normal text-muted-foreground">· {comments.length}</span>
      </h2>

      {comments.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">Nobody has answered yet.</p>
      ) : (
        <ol className="space-y-5">
          {comments.map((c) => (
            <li
              key={c.id}
              className={cn(
                "border-l-2 pl-4",
                c.is_internal ? "border-amber-400 dark:border-amber-600" : "border-border",
              )}
            >
              <p className="mb-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">{c.author_name || "Agent"}</span>
                {c.is_internal && <Badge variant="outline" className="text-[10px] font-normal">Internal note</Badge>}
                <span>{formatDistanceToNow(new Date(c.created_at), { addSuffix: true })}</span>
              </p>
              <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{c.content}</p>
            </li>
          ))}
        </ol>
      )}

      {/* The answer box: who reads it is chosen first, and said under it. */}
      <div className="space-y-2 rounded-lg border border-border/60 p-3">
        <div className="flex items-center gap-1" role="tablist" aria-label="Who reads this">
          <Button type="button" size="sm" role="tab" aria-selected={commentKind === "reply"}
            variant={commentKind === "reply" ? "secondary" : "ghost"} className="h-7 text-xs" onClick={() => setCommentKind("reply")}>
            Reply to customer
          </Button>
          <Button type="button" size="sm" role="tab" aria-selected={commentKind === "note"}
            variant={commentKind === "note" ? "secondary" : "ghost"} className="h-7 text-xs" onClick={() => setCommentKind("note")}>
            Internal note
          </Button>
        </div>
        <Textarea
          placeholder={commentKind === "reply" ? "Write your reply to the customer…" : "Write a note for your team…"}
          value={newComment}
          onChange={(e) => setNewComment(e.target.value)}
          rows={4}
          className="resize-y border-0 px-1 text-[15px] shadow-none focus-visible:ring-0"
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) handleAddComment();
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Popover>
            <PopoverTrigger asChild>
              <Button size="sm" variant="ghost" className="h-8 gap-1.5 text-xs" disabled={cannedResponses.length === 0}>
                <MessageSquareQuote className="h-3.5 w-3.5" />
                Canned
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[320px] p-0" align="start">
              <Command>
                <CommandInput placeholder="Search canned responses…" />
                <CommandList>
                  <CommandEmpty>No responses.</CommandEmpty>
                  <CommandGroup>
                    {cannedResponses.map((r) => (
                      <CommandItem
                        key={r.id}
                        value={`${r.title} ${r.shortcut ?? ""} ${r.category ?? ""}`}
                        onSelect={() => insertCanned(r.id, r.body_md)}
                        className="flex flex-col items-start gap-0.5"
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="truncate text-sm font-medium">{r.title}</span>
                          {r.category && <Badge variant="outline" className="text-[10px]">{r.category}</Badge>}
                        </div>
                        <span className="line-clamp-2 text-xs text-muted-foreground">{r.body_md}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </CommandList>
              </Command>
            </PopoverContent>
          </Popover>
          <Button size="sm" onClick={handleAddComment} disabled={!newComment.trim() || addComment.isPending}>
            <Send className="mr-1 h-3.5 w-3.5" />
            {commentKind === "reply" ? "Send reply" : "Save note"}
          </Button>
        </div>
      </div>
      <p className="-mt-4 text-xs text-muted-foreground" data-testid="ticket-comment-audience">
        {commentKind === "note"
          ? "Only your team sees this. Nothing is e-mailed."
          : ticket.contact_email
            ? `E-mailed to ${ticket.contact_email} and shown in their portal.`
            : "This case has no contact e-mail — the reply is only shown in the customer portal."}
      </p>
    </section>
  );
}
