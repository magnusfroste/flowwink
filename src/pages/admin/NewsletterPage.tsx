import { useState } from "react";
import { AudienceListsField, SubscriberListsCell } from "@/components/admin/newsletter/NewsletterLists";
import { audienceReach, useNewsletterLists } from "@/hooks/useNewsletterLists";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Mail, Users, Send, Plus, Trash2, Eye, Edit2, Calendar, BarChart3, Link2, Download, Shield, Clock, Workflow, X } from "lucide-react";
import { logger } from "@/lib/logger";

import { supabase } from "@/integrations/supabase/client";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { AdminPageContainer } from "@/components/admin/AdminPageContainer";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";

import { toast } from "sonner";
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { EmailRouteNotice } from "@/components/admin/EmailRouteNotice";
import { useNewsletterDeliveries, describeCarriers, useNewsletterProblemDeliveries } from "@/hooks/useNewsletterDeliveries";
import { EMAIL_PROVIDER_LABEL } from "../../../supabase/functions/_shared/email/provider-choice";
import { NewsletterEditor } from "@/components/admin/NewsletterEditor";
import { businessToday } from '@/lib/platform-fallbacks';
import { NEWSLETTER_FLOW_PRESETS, newsletterFlowConstraints, isNewsletterFlowKey, type NewsletterFlowKey } from '@/lib/newsletter-flows';
import { codeInWords } from '@/lib/code-in-words';
import { confirmAction } from "@/lib/confirm-action";
import { countOf } from '@/lib/count-words';

interface Subscriber {
  id: string;
  email: string;
  name: string | null;
  status: string;
  lists?: string[] | null;
  created_at: string;
  confirmed_at: string | null;
}

interface Newsletter {
  id: string;
  subject: string;
  content_html: string | null;
  audience_lists?: string[] | null;
  status: string;
  sent_at: string | null;
  scheduled_at: string | null;
  sent_count: number;
  unique_opens: number | null;
  open_count: number | null;
  unique_clicks: number | null;
  click_count: number | null;
  created_at: string;
}


/**
 * Has this newsletter actually reached anyone? A 'partial' send is a real send
 * for everyone counted in sent_count — their opens and clicks are as legitimate
 * as any other newsletter's, so the stats columns must not hide behind a status
 * check for 'sent' alone.
 */
const hasDeliveries = (n: Pick<Newsletter, "status" | "sent_count">) =>
  (n.status === "sent" || n.status === "partial") && n.sent_count > 0;

interface EmailOpen {
  id: string;
  recipient_email: string;
  opened_at: string | null;
  opens_count: number;
  user_agent: string | null;
}

interface LinkClick {
  id: string;
  recipient_email: string;
  original_url: string;
  clicked_at: string | null;
  click_count: number;
}

export default function NewsletterPage() {
  const { formatDateTime } = usePlatformFormat();
  const queryClient = useQueryClient();
  const [newNewsletter, setNewNewsletter] = useState<{ subject: string; content_html: string; audience_lists: string[] }>({ subject: "", content_html: "", audience_lists: [] });
  const { data: newsletterLists } = useNewsletterLists();
  const { data: deliverySummary } = useNewsletterDeliveries();
  const [editingNewsletter, setEditingNewsletter] = useState<Newsletter | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [selectedNewsletterForStats, setSelectedNewsletterForStats] = useState<Newsletter | null>(null);
  const { data: problemDeliveries = [] } = useNewsletterProblemDeliveries(selectedNewsletterForStats?.id ?? null);
  // Fetch subscribers
  const { data: subscribers = [], isLoading: loadingSubscribers } = useQuery({
    queryKey: ["newsletter-subscribers"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("newsletter_subscribers")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Subscriber[];
    },
  });

  // Fetch newsletters
  const { data: newsletters = [], isLoading: loadingNewsletters } = useQuery({
    queryKey: ["newsletters"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("newsletters")
        .select("*")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Newsletter[];
    },
  });

  // Fetch email opens for selected newsletter
  const { data: emailOpens = [] } = useQuery({
    queryKey: ["newsletter-opens", selectedNewsletterForStats?.id],
    queryFn: async () => {
      if (!selectedNewsletterForStats) return [];
      const { data, error } = await supabase
        .from("newsletter_email_opens")
        .select("*")
        .eq("newsletter_id", selectedNewsletterForStats.id)
        .order("opened_at", { ascending: false, nullsFirst: false });
      if (error) throw error;
      return data as EmailOpen[];
    },
    enabled: !!selectedNewsletterForStats,
  });

  // Fetch link clicks for selected newsletter
  const { data: linkClicks = [] } = useQuery({
    queryKey: ["newsletter-clicks", selectedNewsletterForStats?.id],
    queryFn: async () => {
      if (!selectedNewsletterForStats) return [];
      const { data, error } = await supabase
        .from("newsletter_link_clicks")
        .select("*")
        .eq("newsletter_id", selectedNewsletterForStats.id)
        .order("clicked_at", { ascending: false, nullsFirst: false });
      if (error) throw error;
      return data as LinkClick[];
    },
    enabled: !!selectedNewsletterForStats,
  });

  // Create newsletter
  const createMutation = useMutation({
    mutationFn: async (data: { subject: string; content_html: string; audience_lists: string[] }) => {
      const { error } = await supabase.from("newsletters").insert(data as never);
      if (error) throw error;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["newsletters"] });
      setNewNewsletter({ subject: "", content_html: "", audience_lists: [] });
      setIsCreateOpen(false);
      toast.success("Newsletter created");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  // Update newsletter
  const updateMutation = useMutation({
    mutationFn: async (data: { id: string; subject: string; content_html: string; audience_lists: string[] }) => {
      const { data: rows, error } = await supabase
        .from("newsletters")
        .update({ subject: data.subject, content_html: data.content_html, audience_lists: data.audience_lists } as never)
        .eq("id", data.id)
        .select("id");
      if (error) throw error;
      if (!rows?.length) throw new Error("Nothing was updated — you may not have permission.");
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["newsletters"] });
      setEditingNewsletter(null);
      toast.success("Newsletter updated");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  // Delete newsletter
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      // RLS-denied deletes return success with 0 rows — count them or lie.
      const { data, error } = await supabase.from("newsletters").delete().eq("id", id).select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("Nothing was deleted — you may not have permission, or it is already gone.");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["newsletters"] });
      toast.success("Newsletter deleted");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  // Send newsletter
  const sendMutation = useMutation({
    mutationFn: async (id: string) => {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Not authenticated");

      const response = await supabase.functions.invoke("newsletter/send", {
        body: { newsletter_id: id },
      });

      if (response.error) throw response.error;
      return response.data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["newsletters"] });
      // "Sent to N subscribers" used to be printed no matter what happened —
      // including when the recipient list was cut short and part of the list was
      // never mailed at all. A run that left anyone outstanding says so, and
      // says the send can be resumed without anyone getting it twice.
      if (data?.status === "partial") {
        const reason = data.recipients_truncated
          ? "the subscriber list could not be read to the end"
          : `${data.failed_now} recipient${data.failed_now === 1 ? "" : "s"} could not be reached`;
        toast.warning(
          `Partially sent — ${data.sent_count} delivered so far, but ${reason}. ` +
          `Resume the send to reach the rest; nobody is mailed twice.`,
          { duration: 12000 },
        );
        return;
      }
      const resumed = data?.skipped_already_claimed > 0
        ? ` (${data.skipped_already_claimed} already had it)`
        : "";
      toast.success(`Newsletter sent to ${data?.sent_count ?? 0} subscribers${resumed}`);
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  // Schedule newsletter
  const scheduleMutation = useMutation({
    mutationFn: async ({ id, scheduled_at }: { id: string; scheduled_at: string }) => {
      const { data: rows, error } = await supabase
        .from("newsletters")
        .update({ status: "scheduled", scheduled_at })
        .eq("id", id)
        .select("id");
      if (error) throw error;
      if (!rows?.length) throw new Error("Nothing was scheduled — you may not have permission.");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["newsletters"] });
      toast.success("Newsletter scheduled");
    },
    onError: (e: Error) => {
      logger.error("Schedule failed", e);
      toast.error(e.message);
    },
  });

  // Cancel schedule
  const cancelScheduleMutation = useMutation({
    mutationFn: async (id: string) => {
      const { data: rows, error } = await supabase
        .from("newsletters")
        .update({ status: "draft", scheduled_at: null })
        .eq("id", id)
        .select("id");
      if (error) throw error;
      if (!rows?.length) throw new Error("Nothing was cancelled — you may not have permission.");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["newsletters"] });
      toast.success("Schedule cancelled");
    },
    onError: (e: Error) => toast.error(e.message),
  });


  const deleteSubscriberMutation = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from("newsletter_subscribers").delete().eq("id", id).select("id");
      if (error) throw error;
      if (!data?.length) throw new Error("Nothing was deleted — you may not have permission, or it is already gone.");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["newsletter-subscribers"] });
      toast.success("Subscriber removed");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  // Delete all subscribers (GDPR)
  const deleteAllSubscribersMutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("newsletter_subscribers").delete().neq("id", "00000000-0000-0000-0000-000000000000");
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["newsletter-subscribers"] });
      toast.success("All subscriber data deleted");
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });

  // Export subscribers
  const handleExportSubscribers = async (format: "csv" | "json") => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        toast.error("Not authenticated");
        return;
      }

      // `format` was never sent, so the function always answered CSV — and the
      // branch below then wrapped that CSV in a .json file. The picker was
      // decorative.
      const response = await supabase.functions.invoke(`newsletter/export?format=${format}`, {
        method: "GET",
      });

      if (response.error) throw response.error;

      // Create and download file
      const blob = format === "json"
        ? new Blob([JSON.stringify(response.data, null, 2)], { type: "application/json" })
        : new Blob([response.data], { type: "text/csv" });

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `subscribers_${businessToday()}.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
      // Count what the FILE contains, never what this page happens to be
      // showing: the page's own subscriber query is itself capped, so it could
      // confirm "exported 1000" over a file holding a different number entirely.
      const exportedCount = format === "json"
        ? Number((response.data as { total_count?: number } | null)?.total_count ?? 0)
        : Math.max(0, String(response.data ?? "").trim().split("\n").length - 1);
      toast.success(`Exported ${countOf(exportedCount, 'subscriber')}`);
    } catch (error: any) {
      toast.error(error.message || "Export failed");
    }
  };

  const confirmedCount = subscribers.filter((s) => s.status === "confirmed").length;
  const pendingCount = subscribers.filter((s) => s.status === "pending").length;

  const statusBadge = (status: string) => {
    switch (status) {
      case "confirmed":
        return <Badge className="bg-green-500">Confirmed</Badge>;
      case "pending":
        return <Badge variant="secondary">Pending</Badge>;
      case "unsubscribed":
        return <Badge variant="outline">Unsubscribed</Badge>;
      case "bounced":
        return <Badge variant="destructive">Bounced</Badge>;
      case "draft":
        return <Badge variant="secondary">Draft</Badge>;
      case "scheduled":
        return <Badge variant="outline" className="border-primary text-primary"><Clock className="h-3 w-3 mr-1" />Scheduled</Badge>;

      case "sent":
        return <Badge className="bg-green-500">Sent</Badge>;
      // Recipients are still outstanding. Not green — the list was not reached.
      // Not "Failed" either: the people counted in sent_count really did get it.
      case "partial":
        return <Badge className="bg-amber-500">Partially sent</Badge>;
      case "sending":
        return <Badge className="bg-blue-500">Sending...</Badge>;
      case "failed":
        return <Badge variant="destructive">Failed</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  return (
    <AdminLayout>
      <AdminPageContainer>
        <AdminPageHeader
          title="Newsletter"
          description="Manage subscribers and send email campaigns"
        />

        <EmailRouteNotice purpose="Newsletters" />

        {/* Stats */}
        <div className="grid sm:grid-cols-3 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Confirmed Subscribers
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-green-500" />
                <span className="text-2xl font-bold">{confirmedCount}</span>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Pending Confirmation
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2">
                <Mail className="h-5 w-5 text-yellow-500" />
                <span className="text-2xl font-bold">{pendingCount}</span>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Newsletters Sent
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2">
                <Send className="h-5 w-5 text-primary" />
                <span className="text-2xl font-bold">
                  {newsletters.filter((n) => n.status === "sent").length}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue="newsletters" className="space-y-4">
          <TabsList>
            <TabsTrigger value="newsletters">Newsletters</TabsTrigger>
            <TabsTrigger value="subscribers">Subscribers</TabsTrigger>
            <TabsTrigger value="flows">Flows</TabsTrigger>
          </TabsList>


          {/* Newsletters Tab */}
          <TabsContent value="newsletters" className="space-y-4">
            <div className="flex justify-end">
              <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
                <DialogTrigger asChild>
                  <Button>
                    <Plus className="h-4 w-4 mr-2" />
                    Create Newsletter
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle>Create Newsletter</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4">
                    <div>
                      <label className="text-sm font-medium">Subject</label>
                      <Input
                        value={newNewsletter.subject}
                        onChange={(e) =>
                          setNewNewsletter((prev) => ({ ...prev, subject: e.target.value }))
                        }
                        placeholder="Newsletter subject..."
                      />
                    </div>
                    <AudienceListsField
                      value={newNewsletter.audience_lists}
                      onChange={(audience_lists) => setNewNewsletter((prev) => ({ ...prev, audience_lists }))}
                      totalConfirmed={confirmedCount}
                    />
                    <div>
                      <label className="text-sm font-medium">Content</label>
                      <NewsletterEditor
                        content={newNewsletter.content_html}
                        onChange={(html) =>
                          setNewNewsletter((prev) => ({ ...prev, content_html: html }))
                        }
                        placeholder="Write your newsletter content..."
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button
                      onClick={() => createMutation.mutate(newNewsletter)}
                      disabled={!newNewsletter.subject || createMutation.isPending}
                    >
                      {createMutation.isPending ? "Creating..." : "Create"}
                    </Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>

            <Card>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Subject</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Sent</TableHead>
                    <TableHead>Open Rate</TableHead>
                    <TableHead>CTR</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingNewsletters ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8">
                        Loading...
                      </TableCell>
                    </TableRow>
                  ) : newsletters.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                        No newsletters yet
                      </TableCell>
                    </TableRow>
                  ) : (
                    newsletters.map((newsletter) => {
                      const openRate = newsletter.sent_count > 0 && newsletter.unique_opens
                        ? Math.round((newsletter.unique_opens / newsletter.sent_count) * 100)
                        : 0;
                      const clickRate = newsletter.sent_count > 0 && newsletter.unique_clicks
                        ? Math.round((newsletter.unique_clicks / newsletter.sent_count) * 100)
                        : 0;
                      return (
                      <TableRow key={newsletter.id}>
                        <TableCell className="font-medium">
                          <div>{newsletter.subject}</div>
                          {(newsletter.audience_lists?.length ?? 0) > 0 && (
                            <div className="text-xs text-muted-foreground">To: {newsletter.audience_lists!.join(", ")}</div>
                          )}
                          {newsletter.status === "scheduled" && newsletter.scheduled_at && (
                            <div className="text-xs text-muted-foreground font-normal mt-0.5 flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {formatDateTime(newsletter.scheduled_at)}
                            </div>
                          )}
                        </TableCell>

                        <TableCell>{statusBadge(newsletter.status)}</TableCell>
                        <TableCell>
                          {newsletter.sent_count > 0 && (
                            <span className="text-sm text-muted-foreground">
                              {countOf(newsletter.sent_count, 'email')}
                            </span>
                          )}
                          {/* The ledger's word, not the counter's: who carried it, and what
                              the provider refused. A send through Composio reads "via
                              Composio (Gmail)" — it is not "not configured". */}
                          {(() => {
                            const d = deliverySummary?.get(newsletter.id);
                            const carriers = describeCarriers(d, (p) => EMAIL_PROVIDER_LABEL[p as keyof typeof EMAIL_PROVIDER_LABEL] ?? p);
                            if (!d || (!carriers && d.failed === 0 && d.pending === 0 && d.bounced === 0 && d.complained === 0 && d.suppressed === 0)) return null;
                            return (
                              <div className="text-xs text-muted-foreground" data-newsletter-carriers>
                                {carriers}
                                {d.failed > 0 && <span className="text-destructive" title={d.last_error ?? undefined}>{carriers ? " · " : ""}{d.failed} failed</span>}
                                {d.bounced > 0 && <span className="text-destructive">{" · "}{d.bounced} bounced</span>}
                                {d.complained > 0 && <span className="text-destructive">{" · "}{d.complained} complained</span>}
                                {d.suppressed > 0 && <span>{" · "}{d.suppressed} suppressed</span>}
                                {d.pending > 0 && <span>{carriers || d.failed > 0 ? " · " : ""}{d.pending} unknown</span>}
                              </div>
                            );
                          })()}
                        </TableCell>
                        <TableCell>
                          {hasDeliveries(newsletter) ? (
                            <div className="flex items-center gap-2 min-w-[100px]">
                              <Progress value={openRate} className="h-2 w-12" />
                              <span className="text-sm text-muted-foreground">
                                {openRate}%
                              </span>
                            </div>
                          ) : (
                            <span className="text-sm text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {hasDeliveries(newsletter) ? (
                            <div className="flex items-center gap-2 min-w-[100px]">
                              <Progress value={clickRate} className="h-2 w-12" />
                              <span className="text-sm text-muted-foreground">
                                {clickRate}%
                              </span>
                            </div>
                          ) : (
                            <span className="text-sm text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {formatDateTime(newsletter.created_at, { year: 'numeric', month: 'short', day: 'numeric', hour: undefined, minute: undefined })}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-2">
                            {hasDeliveries(newsletter) && (
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setSelectedNewsletterForStats(newsletter)}
                                title="View open stats"
                              >
                                <BarChart3 className="h-4 w-4" />
                              </Button>
                            )}
                            {newsletter.status === "draft" && (
                              <>
                                <Dialog
                                  open={editingNewsletter?.id === newsletter.id}
                                  onOpenChange={(open) =>
                                    setEditingNewsletter(open ? newsletter : null)
                                  }
                                >
                                  <DialogTrigger asChild>
                                    <Button variant="ghost" size="icon" aria-label="Edit" title="Edit">
                                      <Edit2 className="h-4 w-4" />
                                    </Button>
                                  </DialogTrigger>
                                  <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
                                    <DialogHeader>
                                      <DialogTitle>Edit Newsletter</DialogTitle>
                                    </DialogHeader>
                                    {editingNewsletter && (
                                      <div className="space-y-4">
                                        <div>
                                          <label className="text-sm font-medium">Subject</label>
                                          <Input
                                            value={editingNewsletter.subject}
                                            onChange={(e) =>
                                              setEditingNewsletter((prev) =>
                                                prev ? { ...prev, subject: e.target.value } : null
                                              )
                                            }
                                          />
                                        </div>
                                        <AudienceListsField
                                          value={editingNewsletter.audience_lists ?? []}
                                          onChange={(audience_lists) =>
                                            setEditingNewsletter((prev) => (prev ? { ...prev, audience_lists } : null))
                                          }
                                          totalConfirmed={confirmedCount}
                                        />
                                        <div>
                                          <label className="text-sm font-medium">Content</label>
                                          <NewsletterEditor
                                            content={editingNewsletter.content_html || ""}
                                            onChange={(html) =>
                                              setEditingNewsletter((prev) =>
                                                prev
                                                  ? { ...prev, content_html: html }
                                                  : null
                                              )
                                            }
                                          />
                                        </div>
                                      </div>
                                    )}
                                    <DialogFooter>
                                      <Button
                                        onClick={() =>
                                          editingNewsletter &&
                                          updateMutation.mutate({
                                            id: editingNewsletter.id,
                                            subject: editingNewsletter.subject,
                                            content_html: editingNewsletter.content_html || "",
                                            audience_lists: editingNewsletter.audience_lists ?? [],
                                          })
                                        }
                                        disabled={updateMutation.isPending}
                                      >
                                        {updateMutation.isPending ? "Saving..." : "Save"}
                                      </Button>
                                    </DialogFooter>
                                  </DialogContent>
                                </Dialog>

                                <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                    <Button variant="default" size="sm">
                                      <Send className="h-4 w-4 mr-1" />
                                      Send
                                    </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent>
                                    <AlertDialogHeader>
                                      <AlertDialogTitle>Send Newsletter?</AlertDialogTitle>
                                      <AlertDialogDescription>
                                        This will send "{newsletter.subject}" to{" "}
                                        {audienceReach(newsletter.audience_lists ?? [], newsletterLists, confirmedCount)}.
                                        This action cannot be undone.
                                      </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                                      <AlertDialogAction
                                        onClick={() => sendMutation.mutate(newsletter.id)}
                                        disabled={sendMutation.isPending}
                                      >
                                        {sendMutation.isPending ? "Sending..." : "Send Now"}
                                      </AlertDialogAction>
                                    </AlertDialogFooter>
                                  </AlertDialogContent>
                                </AlertDialog>

                                <ScheduleDialog
                                  newsletter={newsletter}
                                  onSchedule={(iso) =>
                                    scheduleMutation.mutate({ id: newsletter.id, scheduled_at: iso })
                                  }
                                  pending={scheduleMutation.isPending}
                                />
                              </>
                            )}

                            {newsletter.status === "scheduled" && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => cancelScheduleMutation.mutate(newsletter.id)}
                                disabled={cancelScheduleMutation.isPending}
                              >
                                <X className="h-4 w-4 mr-1" />
                                Cancel schedule
                              </Button>
                            )}

                            {/* A partial send has to have a way forward, or the
                                honest status is just a dead end. Resuming is
                                safe: every recipient already reached is claimed
                                in newsletter_deliveries and is skipped. */}
                            {newsletter.status === "partial" && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => sendMutation.mutate(newsletter.id)}
                                disabled={sendMutation.isPending}
                                title="Send to the recipients who have not received this yet"
                              >
                                <Send className="h-4 w-4 mr-1" />
                                {sendMutation.isPending ? "Resuming..." : "Resume send"}
                              </Button>
                            )}


                            {newsletter.status !== "sent" && (
                              <AlertDialog>
                                <AlertDialogTrigger asChild>
                                  <Button variant="ghost" size="icon" aria-label="Delete" title="Delete">
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                  <AlertDialogHeader>
                                    <AlertDialogTitle>Delete Newsletter?</AlertDialogTitle>
                                    <AlertDialogDescription>
                                      This will permanently delete this newsletter.
                                    </AlertDialogDescription>
                                  </AlertDialogHeader>
                                  <AlertDialogFooter>
                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                    <AlertDialogAction
                                      onClick={() => deleteMutation.mutate(newsletter.id)}
                                    >
                                      Delete
                                    </AlertDialogAction>
                                  </AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </Card>
          </TabsContent>

          {/* Subscribers Tab */}
          <TabsContent value="subscribers" className="space-y-4">
            {/* GDPR Actions */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center gap-2">
                  <Shield className="h-5 w-5 text-primary" />
                  <CardTitle className="text-base">GDPR Data Management</CardTitle>
                </div>
                <CardDescription>
                  Export or delete subscriber data to comply with GDPR requirements
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-3">
                  <Button
                    variant="outline"
                    onClick={() => handleExportSubscribers("csv")}
                    disabled={subscribers.length === 0}
                  >
                    <Download className="h-4 w-4 mr-2" />
                    Export CSV
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => handleExportSubscribers("json")}
                    disabled={subscribers.length === 0}
                  >
                    <Download className="h-4 w-4 mr-2" />
                    Export JSON
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button
                        variant="destructive"
                        disabled={subscribers.length === 0}
                      >
                        <Trash2 className="h-4 w-4 mr-2" />
                        Delete All Data
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete All Subscriber Data?</AlertDialogTitle>
                        <AlertDialogDescription>
                          This will permanently delete all {countOf(subscribers.length, 'subscriber')} and their data.
                          This action cannot be undone and is typically used for GDPR compliance.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() => deleteAllSubscribersMutation.mutate()}
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                          Delete All
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </CardContent>
            </Card>

            <Card>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Email</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Lists</TableHead>
                    <TableHead>Subscribed</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loadingSubscribers ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8">
                        Loading...
                      </TableCell>
                    </TableRow>
                  ) : subscribers.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                        No subscribers yet
                      </TableCell>
                    </TableRow>
                  ) : (
                    subscribers.map((subscriber) => (
                      <TableRow key={subscriber.id}>
                        <TableCell className="font-medium">{subscriber.email}</TableCell>
                        <TableCell>{subscriber.name || "-"}</TableCell>
                        <TableCell>{statusBadge(subscriber.status)}</TableCell>
                        <TableCell><SubscriberListsCell subscriberId={subscriber.id} lists={subscriber.lists} /></TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {formatDateTime(subscriber.created_at, { year: 'numeric', month: 'short', day: 'numeric', hour: undefined, minute: undefined })}
                        </TableCell>
                        <TableCell className="text-right">
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="ghost" size="icon" aria-label="Delete" title="Delete">
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Remove Subscriber?</AlertDialogTitle>
                                <AlertDialogDescription>
                                  This will remove {subscriber.email} from your newsletter list.
                                </AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction
                                  onClick={() => deleteSubscriberMutation.mutate(subscriber.id)}
                                >
                                  Remove
                                </AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </Card>
          </TabsContent>

          {/* Flows Tab */}
          <TabsContent value="flows" className="space-y-4">
            <FlowsTab />
          </TabsContent>
        </Tabs>


        {/* Stats Dialog */}
        <Dialog 
          open={!!selectedNewsletterForStats} 
          onOpenChange={(open) => !open && setSelectedNewsletterForStats(null)}
        >
          <DialogContent className="sm:max-w-3xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>
                Statistics: {selectedNewsletterForStats?.subject}
              </DialogTitle>
            </DialogHeader>
            {selectedNewsletterForStats && (
              <div className="space-y-6">
                {/* Stats cards */}
                <div className="grid grid-cols-4 gap-4">
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium text-muted-foreground">
                        Sent
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <span className="text-2xl font-bold">
                        {selectedNewsletterForStats.sent_count}
                      </span>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium text-muted-foreground">
                        Opens
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <span className="text-2xl font-bold text-green-600">
                        {selectedNewsletterForStats.unique_opens || 0}
                      </span>
                      <span className="text-sm text-muted-foreground ml-1">
                        ({selectedNewsletterForStats.sent_count > 0
                          ? Math.round(
                              ((selectedNewsletterForStats.unique_opens || 0) /
                                selectedNewsletterForStats.sent_count) *
                                100
                            )
                          : 0}%)
                      </span>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium text-muted-foreground">
                        Clicks
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <span className="text-2xl font-bold text-blue-600">
                        {selectedNewsletterForStats.unique_clicks || 0}
                      </span>
                      <span className="text-sm text-muted-foreground ml-1">
                        ({selectedNewsletterForStats.sent_count > 0
                          ? Math.round(
                              ((selectedNewsletterForStats.unique_clicks || 0) /
                                selectedNewsletterForStats.sent_count) *
                                100
                            )
                          : 0}%)
                      </span>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium text-muted-foreground">
                        Total Clicks
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <span className="text-2xl font-bold">
                        {selectedNewsletterForStats.click_count || 0}
                      </span>
                    </CardContent>
                  </Card>
                </div>
                {(() => {
                  const d = deliverySummary?.get(selectedNewsletterForStats.id);
                  const bad = problemDeliveries;
                  if (!d && bad.length === 0) return null;
                  return (
                    <Card data-newsletter-delivery-card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm font-medium text-muted-foreground">Delivery</CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-2">
                        <p className="text-sm">
                          {d?.sent ?? 0} accepted{d && d.delivered > 0 ? ` · ${d.delivered} confirmed delivered` : ""}
                          {d && d.bounced > 0 ? ` · ${d.bounced} bounced` : ""}{d && d.soft_bounced > 0 ? ` · ${d.soft_bounced} soft-bounced` : ""}
                          {d && d.complained > 0 ? ` · ${d.complained} complained` : ""}{d && d.suppressed > 0 ? ` · ${d.suppressed} suppressed` : ""}
                          {d && d.failed > 0 ? ` · ${d.failed} failed` : ""}
                        </p>
                        {bad.length > 0 && (
                          <ul className="text-xs space-y-1 max-h-48 overflow-auto" data-newsletter-problem-list>
                            {bad.map((r) => (
                              <li key={r.recipient_email} className="flex flex-wrap gap-2">
                                <Badge variant={r.status === "suppressed" ? "outline" : "destructive"}>{codeInWords(r.status)}</Badge>
                                <span className="font-mono">{r.recipient_email}</span>
                                {r.event_note && <span className="text-muted-foreground">{r.event_note}</span>}
                              </li>
                            ))}
                          </ul>
                        )}
                        <p className="text-xs text-muted-foreground">
                          Bounces and complaints arrive through the provider webhook (Resend → email-webhook). A hard bounce marks the subscriber bounced; a complaint unsubscribes them.
                        </p>
                      </CardContent>
                    </Card>
                  );
                })()}

                <Tabs defaultValue="opens" className="w-full">
                  <TabsList>
                    <TabsTrigger value="opens" className="flex items-center gap-1">
                      <Eye className="h-4 w-4" />
                      Opens ({emailOpens.filter(o => o.opened_at).length})
                    </TabsTrigger>
                    <TabsTrigger value="clicks" className="flex items-center gap-1">
                      <Link2 className="h-4 w-4" />
                      Link Clicks ({linkClicks.filter(c => c.clicked_at).length})
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="opens" className="mt-4">
                    <div className="max-h-[250px] overflow-auto border rounded-md">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Email</TableHead>
                            <TableHead>Opened</TableHead>
                            <TableHead>Opens</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {emailOpens.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={3} className="text-center py-4 text-muted-foreground">
                                No opens recorded yet
                              </TableCell>
                            </TableRow>
                          ) : (
                            emailOpens.map((open) => (
                              <TableRow key={open.id}>
                                <TableCell className="font-medium">{open.recipient_email}</TableCell>
                                <TableCell>
                                  {open.opened_at ? (
                                    <span className="text-green-600">
                                      {formatDateTime(open.opened_at, { year: undefined, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                  ) : (
                                    <span className="text-muted-foreground">Not opened</span>
                                  )}
                                </TableCell>
                                <TableCell>
                                  {open.opens_count > 0 ? (
                                    <Badge variant="secondary">{open.opens_count}x</Badge>
                                  ) : (
                                    "-"
                                  )}
                                </TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </TabsContent>

                  <TabsContent value="clicks" className="mt-4">
                    <div className="max-h-[250px] overflow-auto border rounded-md">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Email</TableHead>
                            <TableHead>Link</TableHead>
                            <TableHead>Clicked</TableHead>
                            <TableHead>Clicks</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {linkClicks.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={4} className="text-center py-4 text-muted-foreground">
                                No link clicks recorded yet
                              </TableCell>
                            </TableRow>
                          ) : (
                            linkClicks.map((click) => (
                              <TableRow key={click.id}>
                                <TableCell className="font-medium">{click.recipient_email}</TableCell>
                                <TableCell>
                                  <a 
                                    href={click.original_url} 
                                    target="_blank" 
                                    rel="noopener noreferrer"
                                    className="text-blue-600 hover:underline max-w-[200px] truncate block"
                                    title={click.original_url}
                                  >
                                    {new URL(click.original_url).pathname || click.original_url}
                                  </a>
                                </TableCell>
                                <TableCell>
                                  {click.clicked_at ? (
                                    <span className="text-green-600">
                                      {formatDateTime(click.clicked_at, { year: undefined, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                  ) : (
                                    <span className="text-muted-foreground">-</span>
                                  )}
                                </TableCell>
                                <TableCell>
                                  {click.click_count > 0 ? (
                                    <Badge variant="secondary">{click.click_count}x</Badge>
                                  ) : (
                                    "-"
                                  )}
                                </TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </TabsContent>
                </Tabs>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </AdminPageContainer>
    </AdminLayout>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// Schedule dialog (draft newsletters)
// ─────────────────────────────────────────────────────────────────────────

function ScheduleDialog({
  newsletter,
  onSchedule,
  pending,
}: {
  newsletter: Newsletter;
  onSchedule: (isoUtc: string) => void;
  pending: boolean;
}) {
  const [open, setOpen] = useState(false);
  // datetime-local default: 30 minutes from now, in the user's local time.
  const defaultLocal = () => {
    const d = new Date(Date.now() + 30 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  const [when, setWhen] = useState(defaultLocal);

  const localDate = when ? new Date(when) : null;
  const isFuture = !!localDate && !isNaN(localDate.getTime()) && localDate.getTime() > Date.now();

  const submit = () => {
    if (!isFuture || !localDate) {
      toast.error("Schedule time must be in the future");
      return;
    }
    onSchedule(localDate.toISOString());
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <Calendar className="h-4 w-4 mr-1" />
          Schedule
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Schedule "{newsletter.subject}"</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <label className="text-sm font-medium">Send at (your local time)</label>
          <Input
            type="datetime-local"
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            A background dispatcher checks every 5 minutes and sends any newsletters whose
            scheduled time has passed.
          </p>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={!isFuture || pending}>
            {pending ? "Scheduling…" : "Schedule"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─────────────────────────────────────────────────────────────────────────
// Flows tab — newsletter flows are FlowPilot objectives (src/lib/newsletter-flows.ts)
// ─────────────────────────────────────────────────────────────────────────

interface FlowObjective {
  id: string;
  goal: string;
  status: "active" | "paused" | "completed" | "failed";
  constraints: { newsletter_flow?: string; cadence?: { max?: number; per?: string } } | null;
  created_at: string;
}

function FlowsTab() {
  const qc = useQueryClient();
  const [newOpen, setNewOpen] = useState(false);
  const [preset, setPreset] = useState<NewsletterFlowKey>("welcome");

  const { data: flows = [], isLoading } = useQuery({
    queryKey: ["newsletter-flows"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("agent_objectives")
        .select("id, goal, status, constraints, created_at")
        .not("constraints->>newsletter_flow", "is", null)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as FlowObjective[];
    },
  });

  const toggleActive = useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
      const { error } = await supabase
        .from("agent_objectives")
        .update({ status: active ? "active" : "paused" })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["newsletter-flows"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const createFlow = useMutation({
    mutationFn: async (key: NewsletterFlowKey) => {
      const { error } = await supabase.from("agent_objectives").insert({
        goal: NEWSLETTER_FLOW_PRESETS[key].goal,
        status: "paused",
        constraints: newsletterFlowConstraints(key),
        success_criteria: {},
      } as never);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["newsletter-flows"] });
      setNewOpen(false);
      toast.success("Flow created (paused — turn it on to let FlowPilot work it)");
    },
    onError: (e: Error) => {
      logger.error("Create flow failed", e);
      toast.error(e.message);
    },
  });

  const deleteFlow = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("agent_objectives").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["newsletter-flows"] });
      toast.success("Flow removed");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const presetOf = (f: FlowObjective) => {
    const key = f.constraints?.newsletter_flow;
    return isNewsletterFlowKey(key) ? NEWSLETTER_FLOW_PRESETS[key] : null;
  };
  const describeRhythm = (f: FlowObjective): string => {
    const c = f.constraints?.cadence;
    return c?.max && c?.per ? `up to ${c.max} drafts / ${c.per}` : "—";
  };

  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <p className="text-sm text-muted-foreground max-w-2xl">
          A flow is a standing objective FlowPilot works on its heartbeat: it picks the
          leads, writes each email and saves it as a draft. Nothing is sent until a
          person sends it.
        </p>
        <Dialog open={newOpen} onOpenChange={setNewOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              New flow
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>New flow</DialogTitle>
            </DialogHeader>
            <div className="space-y-3 py-2">
              <p className="text-sm text-muted-foreground">
                Pick a preset. Flows are created paused — review and turn them on
                consciously.
              </p>
              <div className="space-y-2">
                {(Object.keys(NEWSLETTER_FLOW_PRESETS) as NewsletterFlowKey[]).map((k) => {
                  const p = NEWSLETTER_FLOW_PRESETS[k];
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setPreset(k)}
                      className={`w-full text-left rounded-md border px-3 py-2 hover:bg-accent transition-colors ${
                        preset === k ? "border-primary bg-accent/50" : ""
                      }`}
                    >
                      <div className="font-medium text-sm">{p.label}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {p.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setNewOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={() => createFlow.mutate(preset)}
                disabled={createFlow.isPending}
              >
                {createFlow.isPending ? "Creating…" : "Create flow"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Rhythm</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">On</TableHead>
              <TableHead className="w-16"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8">
                  Loading…
                </TableCell>
              </TableRow>
            ) : flows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                  <Workflow className="h-6 w-6 mx-auto mb-2 opacity-60" />
                  No flows yet. Use "New flow" to add one.
                </TableCell>
              </TableRow>
            ) : (
              flows.map((f) => (
                <TableRow key={f.id}>
                  <TableCell className="font-medium" title={f.goal}>
                    {presetOf(f)?.name ?? f.goal.slice(0, 60)}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {describeRhythm(f)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={f.status === "active" ? "default" : "secondary"}>{codeInWords(f.status)}</Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Switch
                      checked={f.status === "active"}
                      onCheckedChange={(v) => toggleActive.mutate({ id: f.id, active: v })}
                    />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={async () => { if (await confirmAction('Delete this flow?')) deleteFlow.mutate(f.id); }}
                     aria-label="Delete" title="Delete">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>
    </>
  );
}
