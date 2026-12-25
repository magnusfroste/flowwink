import { logger } from '@/lib/logger';
import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from '@/components/ui/command';
import { useLead, useLeadActivities, useUpdateLead, useQualifyLead, useDeleteLead } from '@/hooks/useLeads';
import { useCompanies, useCreateCompany } from '@/hooks/useCompanies';
import { useAddLeadActivity, type ActivityType } from '@/hooks/useActivities';
import { getLeadStatusInfo, type LeadStatus } from '@/lib/lead-utils';
import { useLeadStatusOptions } from '@/hooks/usePipelineStages';
import { DealSection } from '@/components/admin/DealSection';
import { RecordDiscussPanel } from '@/components/admin/crm/RecordDiscussPanel';
import { LeadProcessFlow } from '@/components/admin/crm/LeadProcessFlow';
import { telHref } from '@/lib/tel-href';

import { CrmTasksCard } from '@/components/admin/crm/CrmTasksCard';
import { useCrmTasks } from '@/hooks/useCrmTasks';
import { useDeals } from '@/hooks/useDeals';
import { useIsModuleEnabled } from '@/hooks/useModules';
import { SendEmailDialog } from '@/components/admin/crm/SendEmailDialog';
import { LeadCommunicationsCard } from '@/components/admin/crm/LeadCommunicationsCard';
import { VisitorTimelineWidget } from '@/components/admin/crm/VisitorTimelineWidget';
import { LostReasonDialog, lostReasonLabel } from '@/components/admin/crm/LostReasonDialog';
import { LeadConsentCard } from '@/components/admin/crm/LeadConsentCard';
import { LeadPredictiveScoreCard } from '@/components/admin/crm/LeadPredictiveScoreCard';
import { supabase } from '@/integrations/supabase/client';
import { callSkill } from '@/lib/call-skill';
import { toast } from 'sonner';
import { useQueryClient } from '@tanstack/react-query';
import {
  Mail, Phone, Building, Calendar, Sparkles, AlertCircle, Check, ChevronsUpDown, X, Plus, Loader2, RefreshCw,
  Activity, PanelRight, Share,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidePanel, type SidePanelSection } from '@/components/admin/side-panel/SidePanel';
import { ReadingColumn } from '@/components/admin/side-panel/ReadingColumn';
import { AskTab } from '@/components/admin/side-panel/AskTab';
import { RecordTitleMenu } from '@/components/admin/side-panel/RecordTitleMenu';
import { RecordAgentWork } from '@/components/admin/crm/RecordAgentWork';
import { useSidePanelState } from '@/hooks/useSidePanelState';
import { useAuth } from '@/hooks/useAuth';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { cn } from '@/lib/utils';
import { ProvenanceLine } from '@/components/ui/provenance-line';
import { codeInWords } from '@/lib/code-in-words';

/** Wide enough for the record and both panels side by side. */
const BOTH_FIT = 1600;

export default function LeadDetailPage() {
  const { formatDateTime } = usePlatformFormat();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: lead, isLoading } = useLead(id);
  const { data: companies } = useCompanies();
  const createCompany = useCreateCompany();
  const updateLead = useUpdateLead();
  const qualifyLead = useQualifyLead();
  const addActivity = useAddLeadActivity();
  const deleteLead = useDeleteLead();

  const [companyOpen, setCompanyOpen] = useState(false);
  const [showNewCompanyForm, setShowNewCompanyForm] = useState(false);
  const [newCompanyName, setNewCompanyName] = useState('');
  const [newCompanyDomain, setNewCompanyDomain] = useState('');
  const [newCompanyIndustry, setNewCompanyIndustry] = useState('');
  const [newCompanySize, setNewCompanySize] = useState('');
  const [newCompanyPhone, setNewCompanyPhone] = useState('');
  const [newCompanyAddress, setNewCompanyAddress] = useState('');
  const [newCompanyWebsite, setNewCompanyWebsite] = useState('');
  const [newCompanyNotes, setNewCompanyNotes] = useState('');
  const [isEnrichingInline, setIsEnrichingInline] = useState(false);
  const [showEnrichedFields, setShowEnrichedFields] = useState(false);
  const [showEmailDialog, setShowEmailDialog] = useState(false);
  const [showLostDialog, setShowLostDialog] = useState(false);
  const [isSummarising, setIsSummarising] = useState(false);
  const queryClient = useQueryClient();
  // Above the loading/not-found returns: hooks must run in the same order every
  // render, and the early returns below are exactly the trap.
  const statusOptions = useLeadStatusOptions();
  // Two panels, as Claude has: Activity (what happens) open by default, the
  // side panel (what we know) closed. Below BOTH_FIT only one is open at a
  // time — two docked panels leave the record too narrow a column.
  const panel = useSidePanelState('contact', 'log', true);
  const detailsPanel = useSidePanelState('contact-details', 'details');
  // Both remembered open, then the window shrank: keep the Activity panel.
  useEffect(() => {
    if (panel.open && detailsPanel.open && window.innerWidth < BOTH_FIT) detailsPanel.setOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { data: openTasks = [] } = useCrmTasks({ leadId: id });
  const { data: contactDeals = [] } = useDeals(id);
  const dealsOn = useIsModuleEnabled('deals');
  const { isWriter } = useAuth();
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (isLoading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center h-64">
          <p>Loading...</p>
        </div>
      </AdminLayout>
    );
  }

  if (!lead) {
    return (
      <AdminLayout>
        <div className="flex flex-col items-center justify-center h-64 gap-4">
          <p>Contact not found</p>
          <Button onClick={() => navigate('/admin/contacts')}>
            Back to contacts
          </Button>
        </div>
      </AdminLayout>
    );
  }

  const statusInfo = getLeadStatusInfo(lead.status);
  const companyName = lead.companies?.name;

  const handleCompanyChange = (companyId: string | null) => {
    updateLead.mutate({ id: lead.id, company_id: companyId });
    setCompanyOpen(false);
    setShowNewCompanyForm(false);
  };

  const handleEnrichInline = async () => {
    if (!newCompanyDomain.trim()) {
      toast.error('Enter a domain to enrich');
      return;
    }
    setIsEnrichingInline(true);
    try {
      const data = await callSkill<{ success?: boolean; data?: Record<string, string | null> }>('enrich_company', { domain: newCompanyDomain.trim() });
      if (data?.success && data?.data) {
        const enrichedData = data.data;
        if (enrichedData.industry) setNewCompanyIndustry(enrichedData.industry);
        if (enrichedData.size) setNewCompanySize(enrichedData.size);
        if (enrichedData.phone) setNewCompanyPhone(enrichedData.phone);
        if (enrichedData.address) setNewCompanyAddress(enrichedData.address);
        if (enrichedData.website) setNewCompanyWebsite(enrichedData.website);
        if (enrichedData.description) setNewCompanyNotes(enrichedData.description);
        setShowEnrichedFields(true);
        toast.success('Company information fetched');
      } else {
        toast.error('Could not fetch company information');
      }
    } catch (error) {
      logger.error('Enrichment failed:', error);
      toast.error('Could not fetch company information');
    } finally {
      setIsEnrichingInline(false);
    }
  };

  const resetNewCompanyForm = () => {
    setNewCompanyName('');
    setNewCompanyDomain('');
    setNewCompanyIndustry('');
    setNewCompanySize('');
    setNewCompanyPhone('');
    setNewCompanyAddress('');
    setNewCompanyWebsite('');
    setNewCompanyNotes('');
    setShowEnrichedFields(false);
    setShowNewCompanyForm(false);
  };

  const handleCreateCompany = async () => {
    if (!newCompanyName.trim()) return;
    const hasEnrichedData = newCompanyIndustry || newCompanySize || newCompanyPhone || newCompanyAddress || newCompanyWebsite;
    createCompany.mutate(
      {
        name: newCompanyName.trim(),
        domain: newCompanyDomain.trim() || null,
        industry: newCompanyIndustry.trim() || null,
        size: newCompanySize.trim() || null,
        address: newCompanyAddress.trim() || null,
        phone: newCompanyPhone.trim() || null,
        website: newCompanyWebsite.trim() || null,
        notes: newCompanyNotes.trim() || null,
        created_by: null,
        enriched_at: hasEnrichedData ? new Date().toISOString() : null,
      },
      {
        onSuccess: (newCompany) => {
          handleCompanyChange(newCompany.id);
          resetNewCompanyForm();
        },
      }
    );
  };

  const handleStatusChange = (newStatus: LeadStatus) => {
    if (newStatus === 'lost' && lead.status !== 'lost') {
      // Lost discipline: capture the reason before committing the transition.
      setShowLostDialog(true);
      return;
    }
    updateLead.mutate({
      id: lead.id,
      status: newStatus,
      needs_review: false,
      // Re-open clears the lost reason so win-rate reporting stays honest.
      ...(newStatus !== 'lost' ? { lost_reason: null, lost_note: null } : {}),
    });
  };




  const handleSummarise = async () => {
    setIsSummarising(true);
    try {
      const res = await callSkill<{ skipped?: string; summary?: string }>(
        'summarize_contact_state', { leadId: lead.id },
      );
      // A skipped run is not a failure, but it must not look like a success
      // either: an empty ledger has nothing to say and says so.
      if (res?.skipped) toast.info(res.skipped);
      else toast.success('Summary updated from the activity log');
      queryClient.invalidateQueries({ queryKey: ['lead', lead.id] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not summarise');
    } finally {
      setIsSummarising(false);
    }
  };

  const handleQualify = () => {
    qualifyLead.mutate(lead.id);
  };

  const copyLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    toast.success('Link copied — colleagues with access open this contact');
  };
  const displayName = lead.name || lead.email;
  const iconBtn = 'h-8 w-8 p-0 text-muted-foreground hover:text-foreground';
  // Opening one panel closes the other unless the window holds both beside
  // the record (BOTH_FIT); a sheet on a phone is one at a time anyway.
  const togglePanel = (which: 'activity' | 'details') => {
    const [mine, other] = which === 'activity' ? [panel, detailsPanel] : [detailsPanel, panel];
    if (!mine.open && other.open && window.innerWidth < BOTH_FIT) other.setOpen(false);
    mine.toggle();
  };
  // A timestamp as a short day ("3 dec") — the line under the name is a glance.
  const day = (ts: string) => formatDateTime(ts, { year: 'numeric', month: 'short', day: 'numeric', hour: undefined, minute: undefined });

  const companyPicker = (
    <div>
                  <Popover open={companyOpen} onOpenChange={setCompanyOpen}>
                    <PopoverTrigger asChild>
                      <Button
                        variant="outline"
                        role="combobox"
                        aria-expanded={companyOpen}
                        className="w-full justify-between h-auto min-h-9 py-2"
                      >
                        {lead.companies ? (
                          <span className="truncate">{lead.companies.name}</span>
                        ) : (
                          <span className="text-muted-foreground">Select company...</span>
                        )}
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                      </Button>
                    </PopoverTrigger>
                    <PopoverContent className="w-72 p-0" align="start">
                      {showNewCompanyForm ? (
                        <div className="p-3 space-y-3 max-h-96 overflow-y-auto">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-medium">New company</span>
                            <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={resetNewCompanyForm}>
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                          <Input placeholder="Company name *" value={newCompanyName} onChange={(e) => setNewCompanyName(e.target.value)} autoFocus />
                          <div className="flex gap-2">
                            <Input placeholder="Domain (e.g. acme.com)" value={newCompanyDomain} onChange={(e) => setNewCompanyDomain(e.target.value)} className="flex-1" />
                            <Button variant="outline" size="icon" onClick={handleEnrichInline} disabled={!newCompanyDomain.trim() || isEnrichingInline} title="Enrich with AI">
                              {isEnrichingInline ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                            </Button>
                          </div>
                          
                          {showEnrichedFields && (
                            <div className="space-y-3 pt-2 border-t">
                              <div className="grid grid-cols-2 gap-2">
                                <div className="space-y-1">
                                  <Label className="text-xs">Industry</Label>
                                  <Select value={newCompanyIndustry} onValueChange={setNewCompanyIndustry}>
                                    <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select..." /></SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="IT & Technology">IT & Technology</SelectItem>
                                      <SelectItem value="Finance & Insurance">Finance & Insurance</SelectItem>
                                      <SelectItem value="Retail">Retail</SelectItem>
                                      <SelectItem value="Manufacturing">Manufacturing</SelectItem>
                                      <SelectItem value="Healthcare">Healthcare</SelectItem>
                                      <SelectItem value="Education">Education</SelectItem>
                                      <SelectItem value="Consulting">Consulting</SelectItem>
                                      <SelectItem value="Media & Entertainment">Media & Entertainment</SelectItem>
                                      <SelectItem value="Construction & Real Estate">Construction & Real Estate</SelectItem>
                                      <SelectItem value="Other">Other</SelectItem>
                                    </SelectContent>
                                  </Select>
                                </div>
                                <div className="space-y-1">
                                  <Label className="text-xs">Size</Label>
                                  <Select value={newCompanySize} onValueChange={setNewCompanySize}>
                                    <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select..." /></SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="1-10">1-10 employees</SelectItem>
                                      <SelectItem value="11-50">11-50 employees</SelectItem>
                                      <SelectItem value="51-200">51-200 employees</SelectItem>
                                      <SelectItem value="201-500">201-500 employees</SelectItem>
                                      <SelectItem value="501+">501+ employees</SelectItem>
                                    </SelectContent>
                                  </Select>
                                </div>
                              </div>
                              <div className="space-y-1">
                                <Label className="text-xs">Phone</Label>
                                <Input placeholder="Phone number" value={newCompanyPhone} onChange={(e) => setNewCompanyPhone(e.target.value)} className="h-8 text-xs" />
                              </div>
                              <div className="space-y-1">
                                <Label className="text-xs">Website</Label>
                                <Input placeholder="https://..." value={newCompanyWebsite} onChange={(e) => setNewCompanyWebsite(e.target.value)} className="h-8 text-xs" />
                              </div>
                              <div className="space-y-1">
                                <Label className="text-xs">Address</Label>
                                <Input placeholder="Address" value={newCompanyAddress} onChange={(e) => setNewCompanyAddress(e.target.value)} className="h-8 text-xs" />
                              </div>
                              <div className="space-y-1">
                                <Label className="text-xs">Description</Label>
                                <Textarea placeholder="Company description..." value={newCompanyNotes} onChange={(e) => setNewCompanyNotes(e.target.value)} rows={2} className="text-xs" />
                              </div>
                            </div>
                          )}
                          
                          <Button className="w-full" size="sm" onClick={handleCreateCompany} disabled={!newCompanyName.trim() || createCompany.isPending}>
                            {createCompany.isPending ? 'Creating...' : 'Create & link'}
                          </Button>
                        </div>
                      ) : (
                        <Command>
                          <CommandInput placeholder="Search companies..." />
                          <CommandList>
                            <CommandEmpty>No company found.</CommandEmpty>
                            <CommandGroup>
                              {companies?.map((company) => (
                                <CommandItem key={company.id} value={company.name} onSelect={() => handleCompanyChange(company.id)}>
                                  <Check className={cn("mr-2 h-4 w-4", lead.company_id === company.id ? "opacity-100" : "opacity-0")} />
                                  <div className="flex flex-col">
                                    <span>{company.name}</span>
                                    {company.domain && <span className="text-xs text-muted-foreground">{company.domain}</span>}
                                  </div>
                                </CommandItem>
                              ))}
                            </CommandGroup>
                            <CommandSeparator />
                            <CommandGroup>
                              <CommandItem
                                onSelect={() => {
                                  setShowNewCompanyForm(true);
                                  const emailDomain = lead.email.split('@')[1];
                                  const personalDomains = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com', 'live.com', 'msn.com', 'aol.com'];
                                  if (emailDomain && !personalDomains.includes(emailDomain)) {
                                    setNewCompanyDomain(emailDomain);
                                    setNewCompanyName(emailDomain.split('.')[0].charAt(0).toUpperCase() + emailDomain.split('.')[0].slice(1));
                                  }
                                }}
                                className="text-primary"
                              >
                                <Plus className="mr-2 h-4 w-4" />
                                Create new company
                              </CommandItem>
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      )}
                    </PopoverContent>
                  </Popover>
                  {lead.companies && (
                    <div className="flex items-center gap-2 mt-2">
                      <Link to={`/admin/companies/${lead.companies.id}`} className="text-xs hover:underline text-primary">
                        View company
                      </Link>
                      <Button variant="ghost" size="sm" className="h-6 px-2 text-xs text-muted-foreground hover:text-destructive" onClick={() => handleCompanyChange(null)}>
                        <X className="h-3 w-3 mr-1" />
                        Unlink
                      </Button>
                    </div>
                  )}
    </div>
  );

  /*
   * The SIDE PANEL — what we know about the contact (Magnus 2026-12-14,
   * after Claude's two toggles: activity, and the side panel with what the
   * session knows). It changes seldom and is looked up, not worked in:
   * how to reach them, where they came from, how warm, consent. Ask is here,
   * in the panel's head: a question about the contact. Closed by default —
   * the Activity panel is the first read.
   */
  const detailSections: SidePanelSection[] = [
    {
      id: 'details',
      label: 'Contact',
      content: (
        <div className="text-[13px]">
          <section className="space-y-2.5">
            <div className="flex items-center gap-2.5">
              <Mail className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <a href={`mailto:${lead.email}`} className="truncate hover:underline">{lead.email}</a>
            </div>
            {lead.phone && (
              <div className="flex items-center gap-2.5">
                <Phone className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <a href={telHref(lead.phone)} className="hover:underline">{lead.phone}</a>
              </div>
            )}
            <div className="flex items-start gap-2.5">
              <Building className="mt-2.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">{companyPicker}</div>
            </div>
            <div className="flex items-center gap-2.5">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
              <span>Created {formatDateTime(lead.created_at, { year: 'numeric', month: 'long', day: 'numeric', hour: undefined, minute: undefined })}</span>
            </div>
          </section>
        </div>
      ),
    },
    {
      id: 'source',
      label: 'Source',
      content: (
        <div className="text-[13px]">
          <section className="space-y-1.5">
            <p>{codeInWords(lead.source)}{lead.source_id ? <span className="text-muted-foreground"> · ID: {lead.source_id}</span> : null}</p>
          </section>
        </div>
      ),
    },
    {
      id: 'score',
      label: 'Score',
      content: (
        <div className="space-y-4 text-[13px]">
          <section className="space-y-1.5">
            <p className="text-base font-medium tabular-nums">{lead.score} activity points</p>
            {/* #97 A7: the score is deterministic activity counting —
                never let a bare number read as an AI judgement. */}
            <ProvenanceLine>
              Activity points from logged interactions — not an AI judgement.
            </ProvenanceLine>
            <Button variant="outline" size="sm" onClick={handleQualify} disabled={qualifyLead.isPending}>
              <Sparkles className="mr-1.5 h-3.5 w-3.5" />
              {qualifyLead.isPending ? 'Scoring...' : 'Score activity'}
            </Button>
          </section>
          {/* Predictive scoring (crm parity: scoring) */}
          <LeadPredictiveScoreCard leadId={lead.id} />
        </div>
      ),
    },
    {
      id: 'consent',
      label: 'Consent',
      content: (
        <div className="text-[13px]">
          {/* GDPR consent center (crm parity: consent_center) */}
          <LeadConsentCard email={lead.email} />
        </div>
      ),
    },
  ];

  /*
   * The ACTIVITY panel (Magnus 2026-12-14: "är inte det aktiviteter som skall
   * ligga på den — den är väl default synlig"): what happens with the contact
   * over time — the tasks ahead, the log to write in and read, the emails and
   * the visits, and what the agents did with it. Open by default on a wide
   * screen, as Claude's activity panel is. The middle keeps the record
   * itself: where we stand, the deals, the process.
   */
  const sections: SidePanelSection[] = [
    {
      id: 'tasks',
      label: 'Tasks',
      count: openTasks.length || null,
      content: <CrmTasksCard leadId={lead.id} bare />,
    },
    {
      // Note / Call / Email / Meeting, and the timeline under it.
      id: 'log',
      label: 'Log',
      content: <RecordDiscussPanel leadId={lead.id} email={lead.email} bare />,
    },
    {
      // What FlowPilot and the connected agents changed on the contact —
      // Claude's activity panel shows what Claude is doing.
      id: 'agents',
      label: 'Agents',
      content: <RecordAgentWork leadId={lead.id} />,
    },
    {
      // Drill-downs into what the log already tells: the email-only view
      // (full bodies, open quotes) …
      id: 'emails',
      label: 'Emails',
      collapsed: true,
      content: <LeadCommunicationsCard leadId={lead.id} />,
    },
    {
      // … and the behavioural one (module: visitorIntelligence).
      id: 'visits',
      label: 'Visits',
      collapsed: true,
      content: <VisitorTimelineWidget leadId={lead.id} />,
    },
  ];

  // Ask is a conversation, not a part of the record: the button in the
  // panel's head turns the panel into it, and back.
  const ask = isWriter ? (
        <AskTab
          subject={`the contact "${displayName}" (lead id ${lead.id})`}
          intro="Ask FlowPilot about this contact. Your question opens in FlowChat, where it reads the activity log, deals and emails."
          suggestions={[
            'Summarise where we stand with this contact',
            'What should the next step be, and why?',
            'Draft a follow-up email',
          ]}
        />
      ) : undefined;

  return (
    <AdminLayout>
      {/* The top bar: where you are on the left, what you can do on the right. */}
      {/* The top bar: the record and its menu on the left, what you do next
          and the two panels on the right. */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-[13px] text-muted-foreground">
          <Link to="/admin/contacts" className="shrink-0 hover:text-foreground">Contacts</Link>
          <span aria-hidden="true">/</span>
          <RecordTitleMenu name={displayName} label={`${displayName} — actions`}>
            <DropdownMenuItem onSelect={handleQualify} disabled={qualifyLead.isPending}>Score activity</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => document.getElementById('lead-process')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
              Where in the process
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={copyLink}>Copy link</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setConfirmDelete(true)} className="text-destructive focus:text-destructive">
              Delete contact
            </DropdownMenuItem>
          </RecordTitleMenu>
        </nav>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={() => setShowEmailDialog(true)}>Email</Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 rounded-full px-3">
                <Share className="mr-1.5 h-3.5 w-3.5" /> Share
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={copyLink}>Copy link</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <span aria-hidden="true" className="mx-1 h-5 w-px bg-border" />
          <Button
            variant="ghost"
            size="sm"
            className={cn(iconBtn, panel.open && 'bg-muted text-foreground')}
            onClick={() => togglePanel('activity')}
            aria-label={panel.open ? 'Hide activity' : 'Show activity'}
            aria-pressed={panel.open}
            title="Activity — tasks, log, agents, emails, visits"
          >
            <Activity className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className={cn(iconBtn, detailsPanel.open && 'bg-muted text-foreground')}
            onClick={() => togglePanel('details')}
            aria-label={detailsPanel.open ? 'Hide contact details' : 'Show contact details'}
            aria-pressed={detailsPanel.open}
            title="Details — contact, source, score, consent, Ask"
          >
            <PanelRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="flex items-start gap-6">
        <main className="min-w-0 flex-1">
          <ReadingColumn width="record" className="space-y-10 pb-24">
            <header>
              <h1 className="text-3xl font-semibold leading-tight tracking-tight">{displayName}</h1>
              {/* ONE line: who they are with, how to reach them, since when. */}
              <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
                {lead.companies && (
                  <>
                    <Link to={`/admin/companies/${lead.companies.id}`} className="hover:text-foreground">{companyName}</Link>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                <a href={`mailto:${lead.email}`} className="hover:text-foreground">{lead.email}</a>
                {lead.phone && (
                  <>
                    <span aria-hidden="true">·</span>
                    <a href={telHref(lead.phone)} className="hover:text-foreground">{lead.phone}</a>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>Added {day(lead.created_at)}</span>
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                {/* "Lifecycle", not "Status": where the PERSON stands with us
                    (prospect → lead → opportunity → customer). A deal's
                    pipeline stage is the other axis — a contact can be an
                    opportunity with a deal in "New" (Peter, 2026-11-05). */}
                <span className="text-[13px] text-muted-foreground">Lifecycle:</span>
                <Select value={lead.status} onValueChange={handleStatusChange}>
                  <SelectTrigger className="h-8 w-40 text-[13px]" aria-label="Lifecycle">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {/* The whole funnel, from the configured pipeline —
                        prospect first (triage, outside the pipeline). A
                        record whose status is missing here renders a blank
                        trigger, which is exactly what a prospect did. */}
                    {statusOptions.map((o) => (
                      <SelectItem key={o.key} value={o.key}>{o.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {lead.needs_review && (
                  <Badge variant="destructive" className="flex items-center gap-1">
                    <AlertCircle className="h-3 w-3" />
                    Needs review
                  </Badge>
                )}
              </div>
            </header>

            {/* Lost reason (Odoo lost discipline) — shown while the contact is lost */}
            {lead.status === 'lost' && (lead.lost_reason || lead.lost_note) && (
              <section className="rounded-lg bg-destructive/5 px-4 py-3 text-sm">
                <p className="font-medium">
                  Lost{lead.lost_reason ? ` · ${lostReasonLabel(lead.lost_reason)}` : ''}
                </p>
                {lead.lost_note && <p className="mt-1 text-muted-foreground">{lead.lost_note}</p>}
                <p className="mt-1 text-xs text-muted-foreground">Re-opening (any other status) clears the lost reason.</p>
              </section>
            )}

            {/* Where we stand — the balance to the activity ledger. Always
                rendered: an empty panel with a button is an invitation, while a
                hidden one is a feature nobody discovers. The provenance line is
                not decoration — a sales ledger is never complete, so a summary
                that does not say what it rests on is an assertion. */}
            <section>
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="text-sm font-medium">Where we stand</h2>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs text-muted-foreground"
                  disabled={isSummarising}
                  onClick={handleSummarise}
                >
                  {isSummarising
                    ? <><Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" /> Reading the log…</>
                    : <><RefreshCw className="h-3.5 w-3.5 mr-1" /> {lead.ai_summary ? 'Update' : 'Summarise'}</>}
                </Button>
              </div>
              {lead.ai_summary ? (
                <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{lead.ai_summary}</p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  No standing summary yet. It is written from the activity log — log what happened, then summarise.
                </p>
              )}
              {lead.ai_summary && lead.ai_summary_at && (
                <p className="text-xs text-muted-foreground mt-2">
                  {formatDateTime(lead.ai_summary_at, { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  {lead.ai_summary_basis?.entries != null && (
                    <> · based on {lead.ai_summary_basis.entries} logged {lead.ai_summary_basis.entries === 1 ? 'entry' : 'entries'}
                      {lead.ai_summary_basis.through ? ` through ${lead.ai_summary_basis.through.slice(0, 10)}` : ''}</>
                  )}
                  . Anything that never reached the log is not in here.
                </p>
              )}
            </section>

            {/* The deals — what is being sold to this person. The process
                flow's "Create deal" opens this section's dialog. */}
            {dealsOn && (
              <section id="lead-deals" className="scroll-mt-4">
                <h2 className="mb-2 text-sm font-medium">
                  Deals{contactDeals.length > 0 && <span className="ml-1.5 font-normal text-muted-foreground">{contactDeals.length}</span>}
                </h2>
                <DealSection leadId={lead.id} variant="panel" />
              </section>
            )}

            {/* Where this record stands in quote-to-cash — an onboarding read:
                new colleagues read the chain, not the modules. */}
            <section id="lead-process" className="scroll-mt-4">
              <h2 className="mb-3 text-sm font-medium">Process</h2>
              <LeadProcessFlow leadId={lead.id} email={lead.email} />
            </section>

          </ReadingColumn>
        </main>

        <SidePanel
          label="Contact activity"
          title="Activity"
          sections={sections}
          active={panel.tab}
          onActiveChange={panel.setTab}
          open={panel.open}
          onOpenChange={panel.setOpen}
        />
        <SidePanel
          label="Contact details"
          title="Details"
          sections={detailSections}
          ask={ask}
          active={detailsPanel.tab}
          onActiveChange={detailsPanel.setTab}
          open={detailsPanel.open}
          onOpenChange={detailsPanel.setOpen}
        />
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete contact?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete {displayName} and all associated activity history. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteLead.mutate(lead.id, { onSuccess: () => navigate('/admin/contacts') })}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Email Dialog */}
      <SendEmailDialog
        open={showEmailDialog}
        onOpenChange={setShowEmailDialog}
        recipientEmail={lead.email}
        recipientName={lead.name || undefined}
        leadId={lead.id}
        leadContext={{
          name: lead.name,
          email: lead.email,
          status: lead.status,
          source: lead.source,
          notes: (lead as any).notes,
          company_name: lead.companies?.name,
          industry: (lead.companies as any)?.industry,
          role: (lead as any).title || (lead as any).role,
        }}
      />

      {/* Lost reason prompt (Odoo lost discipline) */}
      <LostReasonDialog
        open={showLostDialog}
        entityLabel="contact"
        isPending={updateLead.isPending}
        onCancel={() => setShowLostDialog(false)}
        onConfirm={(reason, lostNote) => {
          updateLead.mutate(
            {
              id: lead.id,
              status: 'lost',
              needs_review: false,
              lost_reason: reason,
              lost_note: lostNote || null,
            },
            { onSettled: () => setShowLostDialog(false) },
          );
        }}
      />

    </AdminLayout>
  );
}
