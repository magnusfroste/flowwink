import { logger } from '@/lib/logger';
import { SubjectReports } from '@/components/admin/reports/SubjectReports';
import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Building2,
  Globe,
  Phone,
  MapPin,
  Users,
  Plus,
  Sparkles,
  Activity,
  PanelRight,
  Share,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidePanel, type SidePanelSection } from '@/components/admin/side-panel/SidePanel';
import { RecordTitleMenu } from '@/components/admin/side-panel/RecordTitleMenu';
import { AgentWorkList } from '@/components/admin/crm/RecordAgentWork';
import { CompanyTimeline } from '@/components/admin/companies/CompanyTimeline';
import { ReadingColumn } from '@/components/admin/side-panel/ReadingColumn';
import { AskTab } from '@/components/admin/side-panel/AskTab';
import { useSidePanelState } from '@/hooks/useSidePanelState';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/lib/utils';
import { useCompany, useCompanyLeads, useUpdateCompany, useDeleteCompany } from '@/hooks/useCompanies';
import { CreateLeadDialog } from '@/components/admin/CreateLeadDialog';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { getLeadStatusInfo } from '@/lib/lead-utils';
import { CompanyResearchHistory } from '@/components/admin/companies/CompanyResearchHistory';
import { callSkill } from '@/lib/call-skill';
import { CompanyContactsSection } from '@/components/admin/CompanyContactsSection';
import { CompanyCustomerFields } from '@/components/admin/companies/CompanyCustomerFields';
import { toast } from 'sonner';
import { ProvenanceLine } from '@/components/ui/provenance-line';
import { telHref } from '@/lib/tel-href';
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
import { codeInWords } from '@/lib/code-in-words';

/*
 * Two panels, as a contact (docs/contributing/admin-surfaces.md): Activity —
 * what happens with the company, open by default — and the side panel — what
 * we know about it, with Ask in its head. Below BOTH_FIT one at a time.
 */
const BOTH_FIT = 1600;

export default function CompanyDetailPage() {
  const { formatDateTime } = usePlatformFormat();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: company, isLoading: companyLoading } = useCompany(id);
  const { data: leads, isLoading: leadsLoading } = useCompanyLeads(id);
  const updateCompany = useUpdateCompany();
  const deleteCompany = useDeleteCompany();
  
  const [isEditing, setIsEditing] = useState(false);
  const [isEnriching, setIsEnriching] = useState(false);
  const [createLeadOpen, setCreateLeadOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const panel = useSidePanelState('company', 'info');
  const activity = useSidePanelState('company-activity', 'timeline', true);
  const { isWriter } = useAuth();

  // Both remembered open on a window too narrow for both: the record wins.
  useEffect(() => {
    if (panel.open && activity.open && window.innerWidth < BOTH_FIT) panel.setOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const togglePanel = (which: 'activity' | 'details') => {
    const [mine, other] = which === 'activity' ? [activity, panel] : [panel, activity];
    if (!mine.open && other.open && window.innerWidth < BOTH_FIT) other.setOpen(false);
    mine.toggle();
  };
  const showPanel = (which: 'activity' | 'details', section: string) => {
    const [mine, other] = which === 'activity' ? [activity, panel] : [panel, activity];
    if (other.open && window.innerWidth < BOTH_FIT) other.setOpen(false);
    mine.show(section);
  };
  const [editForm, setEditForm] = useState({
    name: '',
    domain: '',
    industry: '',
    size: '',
    website: '',
    phone: '',
    address: '',
    notes: '',
    // B2B master data. These existed in the schema and the agent surface
    // (manage_company, enrichment writes org_number) long before this form —
    // contracts render them into legal text, so the human must be able to
    // see and correct what the documents will say.
    org_number: '',
    vat_number: '',
    peppol_id: '',
  });

  const handleEdit = () => {
    if (company) {
      setEditForm({
        name: company.name,
        domain: company.domain || '',
        industry: company.industry || '',
        size: company.size || '',
        website: company.website || '',
        phone: company.phone || '',
        address: company.address || '',
        notes: company.notes || '',
        org_number: company.org_number || '',
        vat_number: company.vat_number || '',
        peppol_id: company.peppol_id || '',
      });
      setIsEditing(true);
    }
  };

  const handleSave = async () => {
    if (!id) return;
    await updateCompany.mutateAsync({
      id,
      name: editForm.name,
      domain: editForm.domain || null,
      industry: editForm.industry || null,
      size: editForm.size || null,
      website: editForm.website || null,
      phone: editForm.phone || null,
      address: editForm.address || null,
      notes: editForm.notes || null,
      org_number: editForm.org_number.trim() || null,
      vat_number: editForm.vat_number.trim() || null,
      peppol_id: editForm.peppol_id.trim() || null,
    });
    setIsEditing(false);
  };

  const handleDelete = async () => {
    if (!id) return;
    await deleteCompany.mutateAsync(id);
    navigate('/admin/companies');
  };

  const handleEnrich = async () => {
    if (!company?.domain) {
      toast.error('No domain specified for this company');
      return;
    }
    
    setIsEnriching(true);
    try {
      const data = await callSkill<{ success?: boolean; data?: Record<string, string | null> }>('enrich_company', { domain: company.domain });

      if (data?.success && data?.data) {
        const enrichedData = data.data;
        
        await updateCompany.mutateAsync({
          id: company.id,
          industry: enrichedData.industry || company.industry,
          size: enrichedData.size || company.size,
          phone: enrichedData.phone || company.phone,
          address: enrichedData.address || company.address,
          website: enrichedData.website || company.website,
          notes: enrichedData.description 
            ? `${company.notes ? company.notes + '\n\n' : ''}AI description: ${enrichedData.description}`
            : company.notes,
          enriched_at: new Date().toISOString(),
        });
        toast.success('Company information updated');
      } else {
        toast.error('Could not fetch company information');
      }
    } catch (error) {
      logger.error('Enrichment failed:', error);
      toast.error('Could not fetch company information');
    } finally {
      setIsEnriching(false);
    }
  };

  if (companyLoading) {
    return (
      <AdminLayout>
        <div className="space-y-6">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-64 w-full" />
        </div>
      </AdminLayout>
    );
  }

  if (!company) {
    return (
      <AdminLayout>
        <div className="text-center py-12">
          <Building2 className="h-12 w-12 mx-auto mb-4 text-muted-foreground opacity-50" />
          <p className="text-muted-foreground">Company not found</p>
          <Button variant="outline" className="mt-4" asChild>
            <Link to="/admin/companies">Back to companies</Link>
          </Button>
        </div>
      </AdminLayout>
    );
  }

  const day = (ts: string) => formatDateTime(ts, { year: 'numeric', month: 'short', day: 'numeric', hour: undefined, minute: undefined });
  const longDay = (ts: string) => formatDateTime(ts, { year: 'numeric', month: 'long', day: 'numeric', hour: undefined, minute: undefined });
  const iconBtn = 'h-8 w-8 p-0 text-muted-foreground hover:text-foreground';
  const copyLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    toast.success('Link copied — colleagues with access open this company');
  };

  /*
   * The Activity panel: what happens with the company — what it holds moving
   * (quotes, invoices, agreements), people added, research run — and what the
   * agents changed on it.
   */
  const activitySections: SidePanelSection[] = [
    { id: 'timeline', label: 'Timeline', content: <CompanyTimeline company={company} /> },
    {
      id: 'agents',
      label: 'Agents',
      content: <AgentWorkList scope={{ companyId: company.id }} empty="No agent has changed anything on this company yet." />,
    },
  ];

  /*
   * The side panel: what the page knows ABOUT the company, closed until asked
   * for. The middle keeps the people, the notes and what we found out about
   * them.
   */
  const sections: SidePanelSection[] = [
    {
      id: 'info',
      label: 'Info',
      content: (
        <div className="space-y-6 text-[13px]">
          <section className="space-y-2.5">
            <h4 className="text-xs font-medium text-muted-foreground">Company</h4>
            {company.website && (
              <div className="flex items-center gap-2.5">
                <Globe className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <a href={company.website} target="_blank" rel="noopener noreferrer" className="truncate hover:underline">
                  {company.website}
                </a>
              </div>
            )}
            {company.phone && (
              <div className="flex items-center gap-2.5">
                <Phone className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <a href={telHref(company.phone)} className="hover:underline">{company.phone}</a>
              </div>
            )}
            {company.address && (
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span className="whitespace-pre-wrap">{company.address}</span>
              </div>
            )}
            {!company.website && !company.phone && !company.address && (
              <p className="text-muted-foreground">No website, phone or address yet.</p>
            )}
          </section>

          {/* Registered identity — what contracts render into legal text.
              Shown even when empty: an absent org number is a gap the
              operator should SEE (the contract will show "[KUNDENS ORGNR]"),
              not discover in a signed document. */}
          <section className="space-y-1.5">
            <h4 className="text-xs font-medium text-muted-foreground">Registered identity</h4>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Org number</span>
              {company.org_number
                ? <span className="font-mono">{company.org_number}</span>
                : <Badge variant="outline" className="text-amber-600 dark:text-amber-500 font-normal">missing</Badge>}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">VAT number</span>
              {company.vat_number
                ? <span className="font-mono">{company.vat_number}</span>
                : <span className="text-muted-foreground/60">—</span>}
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Peppol id</span>
              {company.peppol_id
                ? <span className="font-mono">{company.peppol_id}</span>
                : <span className="text-muted-foreground/60">from org number</span>}
            </div>
          </section>

          {/* #97 A4: the text that grounds fit scoring and intro letters was
              stored but never shown — an admin could not see what the AI
              believed about this company. */}
          {company.web_summary && (
            <section className="space-y-2">
              <ProvenanceLine icon={Sparkles}>
                What we read on their site
                {company.web_raw?.fetched_at
                  ? ` (${formatDateTime(company.web_raw.fetched_at, { hour: undefined, minute: undefined })})`
                  : ''}{' '}
                — this grounds fit scoring and intro letters.
              </ProvenanceLine>
              <p className="whitespace-pre-wrap text-muted-foreground line-clamp-[12]">{company.web_summary}</p>
            </section>
          )}

          <section className="space-y-1 text-xs text-muted-foreground">
            <p>Created {longDay(company.created_at)}</p>
            <p>Updated {longDay(company.updated_at)}</p>
            {company.enriched_at && <p>Enriched {longDay(company.enriched_at)}</p>}
          </section>
        </div>
      ),
    },
    {
      // What an agreement prints about the customer beyond its own columns.
      id: 'customer-fields',
      label: 'Fields',
      content: id ? <CompanyCustomerFields companyId={id} raw={company.customer_facts} /> : null,
    },
    {
      // Who at the company may sign in to the customer portal, and what they see.
      id: 'portal',
      label: 'Portal',
      content: id ? <CompanyContactsSection companyId={id} /> : null,
    },
  ];
  const ask = isWriter ? (
    <AskTab
      subject={`the company "${company.name}" (company id ${company.id})`}
      intro="Ask FlowPilot about this company. Your question opens in FlowChat, where it reads the contacts, deals and research."
      suggestions={[
        'Summarise where we stand with this company',
        'Who should we talk to next, and why?',
        'What do we know about their needs?',
      ]}
    />
  ) : undefined;

  return (
    <AdminLayout>
      {/* The top bar: where you are on the left, what you can do on the right. */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground">
          <Link to="/admin/companies" className="shrink-0 hover:text-foreground">Companies</Link>
          <span aria-hidden="true">/</span>
          {/* The company's name is its menu (RecordTitleMenu), as a contact's is. */}
          <RecordTitleMenu name={company.name} label={`${company.name} — actions`}>
            <DropdownMenuItem onSelect={copyLink}>Copy link</DropdownMenuItem>
            <DropdownMenuItem onSelect={handleEdit}>Edit company</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setCreateLeadOpen(true)}>Add contact</DropdownMenuItem>
            <DropdownMenuItem onSelect={handleEnrich} disabled={isEnriching || !company.domain}>
              {isEnriching ? 'Enriching…' : company.domain ? 'Enrich from website' : 'Enrich (add a domain first)'}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => showPanel('details', 'portal')}>Portal access</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setConfirmDelete(true)} className="text-destructive focus:text-destructive">
              Delete company
            </DropdownMenuItem>
          </RecordTitleMenu>
        </nav>
        <div className="flex items-center gap-1">
          {isEditing ? (
            <>
              <Button variant="ghost" size="sm" onClick={() => setIsEditing(false)}>Cancel</Button>
              <Button size="sm" onClick={handleSave} disabled={updateCompany.isPending}>Save</Button>
            </>
          ) : (
            <>
              <Button variant="ghost" size="sm" onClick={handleEdit}>Edit</Button>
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
                className={cn(iconBtn, activity.open && 'bg-muted text-foreground')}
                onClick={() => togglePanel('activity')}
                aria-label={activity.open ? 'Hide activity' : 'Show activity'}
                aria-pressed={activity.open}
                title="Activity — timeline, agents"
              >
                <Activity className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className={cn(iconBtn, panel.open && 'bg-muted text-foreground')}
                onClick={() => togglePanel('details')}
                aria-label={panel.open ? 'Hide company details' : 'Show company details'}
                aria-pressed={panel.open}
                title="Details — info, portal access, Ask"
              >
                <PanelRight className="h-4 w-4" />
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="flex items-start gap-6">
        <main className="min-w-0 flex-1">
          <ReadingColumn width="record" className="space-y-10 pb-24">
            {isEditing ? (
              /* Editing is the middle's job, as in the wiki: the form takes the
                 page, the panel steps aside. */
              <section className="max-w-xl space-y-4">
                <h1 className="text-2xl font-semibold tracking-tight">Edit company</h1>
                    <div className="space-y-2">
                      <Label>Name</Label>
                      <Input
                        value={editForm.name}
                        onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Domain</Label>
                      <Input
                        value={editForm.domain}
                        onChange={(e) => setEditForm({ ...editForm, domain: e.target.value })}
                        placeholder="example.com"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Industry</Label>
                      <Input
                        value={editForm.industry}
                        onChange={(e) => setEditForm({ ...editForm, industry: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Size</Label>
                      <Input
                        value={editForm.size}
                        onChange={(e) => setEditForm({ ...editForm, size: e.target.value })}
                        placeholder="1-10, 11-50, 51-200..."
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Website</Label>
                      <Input
                        value={editForm.website}
                        onChange={(e) => setEditForm({ ...editForm, website: e.target.value })}
                        placeholder="https://..."
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Phone</Label>
                      <Input
                        value={editForm.phone}
                        onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-2">
                        <Label>Org number</Label>
                        <Input
                          value={editForm.org_number}
                          onChange={(e) => setEditForm({ ...editForm, org_number: e.target.value })}
                          placeholder="556616-1658"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>VAT number</Label>
                        <Input
                          value={editForm.vat_number}
                          onChange={(e) => setEditForm({ ...editForm, vat_number: e.target.value })}
                          placeholder="SE556616165801"
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label>Peppol id</Label>
                      <Input
                        value={editForm.peppol_id}
                        onChange={(e) => setEditForm({ ...editForm, peppol_id: e.target.value })}
                        placeholder="0007:5566161658 — leave empty to use the org number"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Address</Label>
                      <Textarea
                        value={editForm.address}
                        onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                        rows={2}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Notes</Label>
                      <Textarea
                        value={editForm.notes}
                        onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                        rows={3}
                      />
                    </div>
              </section>
            ) : (
              <>
                <header>
                  <h1 className="text-3xl font-semibold leading-tight tracking-tight">{company.name}</h1>
                  {/* ONE line: what they are and since when. A missing org
                      number is said here too — the contract would print a gap. */}
                  <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
                    {[company.domain, company.industry, company.size && `${company.size} employees`]
                      .filter(Boolean)
                      .map((part) => (
                        <span key={part as string} className="after:ml-1.5 after:content-['·']">{part}</span>
                      ))}
                    <span>Added {day(company.created_at)}</span>
                    {!company.org_number && (
                      <>
                        <span aria-hidden="true">·</span>
                        <button type="button" onClick={() => showPanel('details', 'info')} className="text-amber-600 hover:underline dark:text-amber-500">
                          No org number
                        </button>
                      </>
                    )}
                  </p>
                </header>

                {company.notes && (
                  <section>
                    <h2 className="mb-2 text-sm font-medium">Notes</h2>
                    <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{company.notes}</p>
                  </section>
                )}

                {/* The people — the work of a company page. */}
                <section>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h2 className="text-sm font-medium">
                      Contacts <span className="font-normal text-muted-foreground">· {leads?.length ?? 0}</span>
                    </h2>
                    <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setCreateLeadOpen(true)}>
                      <Plus className="mr-1 h-3.5 w-3.5" /> Add contact
                    </Button>
                  </div>
                  {leadsLoading ? (
                    <div className="space-y-2">
                      {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}
                    </div>
                  ) : !leads?.length ? (
                    <div className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">
                      <Users className="mx-auto mb-2 h-6 w-6 opacity-50" />
                      No contacts linked to this company yet.
                    </div>
                  ) : (
                    <ul className="divide-y">
                      {leads.map((lead) => (
                        <li key={lead.id}>
                          <Link
                            to={`/admin/contacts/${lead.id}`}
                            className="-mx-2 flex items-baseline justify-between gap-4 rounded-md px-2 py-2.5 hover:bg-muted/60"
                          >
                            <span className="min-w-0">
                              <span className="block truncate font-medium">{lead.name || 'Unnamed'}</span>
                              <span className="block truncate text-[13px] text-muted-foreground">{lead.email}</span>
                            </span>
                            <span className="shrink-0 text-right text-[13px] text-muted-foreground">
                              {getLeadStatusInfo(lead.status).label}
                              <span className="block text-xs">{codeInWords(lead.source)} · {day(lead.created_at)}</span>
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {/* Research below the contacts and full width of the reading
                    column: fit advice, decision makers and problem→solution
                    pairs are a lot of text (Magnus 2026-08-29). Both hide when
                    there is nothing to show. */}
                <SubjectReports subjectType="company" subjectId={company.id} />
                <CompanyResearchHistory companyId={company.id} />
              </>
            )}
          </ReadingColumn>
        </main>

        {!isEditing && (
          <SidePanel
            label="Company activity"
            title="Activity"
            sections={activitySections}
            active={activity.tab}
            onActiveChange={activity.setTab}
            open={activity.open}
            onOpenChange={activity.setOpen}
          />
        )}
        {!isEditing && (
          <SidePanel
            label="Company details"
            title="Details"
            sections={sections}
            ask={ask}
            active={panel.tab}
            onActiveChange={panel.setTab}
            open={panel.open}
            onOpenChange={panel.setOpen}
          />
        )}
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete company?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the company. Contacts linked to the company will be kept but will lose their association.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <CreateLeadDialog 
        open={createLeadOpen} 
        onOpenChange={setCreateLeadOpen}
        defaultCompanyId={id}
        defaultCompanyName={company.name}
      />
    </AdminLayout>
  );
}
