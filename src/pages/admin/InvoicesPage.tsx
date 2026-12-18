import { useState } from 'react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { AdminPageHeader } from '@/components/admin/AdminPageHeader';
import { AdminPageContainer } from '@/components/admin/AdminPageContainer';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Plus, Clock, FileOutput } from 'lucide-react';
import { useInvoices, getInvoiceCustomerName, getInvoiceCustomerEmail, getInvoiceCompanyName, type InvoiceStatus } from '@/hooks/useInvoices';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CreateInvoiceDialog } from '@/components/admin/invoices/CreateInvoiceDialog';
import { InvoiceFromTimesheetsDialog } from '@/components/admin/invoices/InvoiceFromTimesheetsDialog';
import { InvoiceBasisExportDialog } from '@/components/admin/invoices/InvoiceBasisExportDialog';
import { EinvoiceSettingsCard } from '@/components/admin/invoices/EinvoiceSettingsCard';
import { PaymentRemindersCard } from '@/components/admin/invoices/PaymentRemindersCard';
import { ArAgingReportTab } from '@/components/admin/invoices/ArAgingReportTab';
import { useOpenOnQueryParam } from '@/hooks/useOpenOnQueryParam';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';

import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { useTabParam } from '@/hooks/useTabParam';
import { useModuleAccess } from '@/hooks/useRoleModuleAccess';

const STATUS_COLORS: Record<InvoiceStatus, string> = {
  draft: 'bg-muted text-muted-foreground',
  sent: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300',
  partially_paid: 'bg-warning/10 text-warning',
  overdue: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300',
  paid: 'bg-success/10 text-success',
  cancelled: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300',
};

export default function InvoicesPage() {
  const { formatCurrency, formatDate, formatDateTime } = usePlatformFormat();
  // ?tab=einvoice from an invoice's e-invoice panel ("Invoices → E-invoice").
  const [tabParam, setTabParam] = useTabParam('invoices');
  const view = (['invoices', 'aging', 'einvoice'].includes(tabParam) ? tabParam : 'invoices') as 'invoices' | 'aging' | 'einvoice';
  const setView = setTabParam;
  const [statusFilter, setStatusFilter] = useState<InvoiceStatus | 'all'>('all');
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [createOpen, setCreateOpen] = useState(false);
  const [timesheetOpen, setTimesheetOpen] = useState(false);
  const [basisOpen, setBasisOpen] = useState(false);
  const { canManage } = useModuleAccess();
  const manage = canManage('invoicing');
  useOpenOnQueryParam('new', '1', () => { if (manage) setCreateOpen(true); });
  // An invoice is a page (/admin/invoices/:id). The old deep link
  // /admin/invoices?invoice=<id> (SLA Monitor, orders, agent work) still lands on it.
  const deepLinked = searchParams.get('invoice');


  const { data: invoices = [], isLoading } = useInvoices(
    statusFilter === 'all' ? undefined : statusFilter
  );

  if (deepLinked) return <Navigate to={`/admin/invoices/${deepLinked}`} replace />;

  return (
    <AdminLayout>
      <AdminPageContainer>
        <AdminPageHeader title="Invoices">
          {/* A view-only grant lists and opens invoices; creating and exporting (it marks the basis handed over) is the managers'. */}
          {manage && (
            <>
              <Button variant="outline" size="sm" onClick={() => setBasisOpen(true)}>
                <FileOutput className="h-4 w-4 mr-1" /> Export basis
              </Button>
              <Button variant="outline" size="sm" onClick={() => setTimesheetOpen(true)}>
                <Clock className="h-4 w-4 mr-1" /> From Timesheets
              </Button>
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-4 w-4 mr-1" /> New Invoice
              </Button>
            </>
          )}
        </AdminPageHeader>
        <Tabs value={view} onValueChange={(v) => setView(v as 'invoices' | 'aging' | 'einvoice')}>
          <TabsList>
            <TabsTrigger value="invoices">Invoices</TabsTrigger>
            <TabsTrigger value="aging">Aging Report</TabsTrigger>
            {manage && <TabsTrigger value="einvoice">E-invoice</TabsTrigger>}
          </TabsList>
        </Tabs>

        {view === 'aging' ? (
          <>
            {/* The reminder plan is a setting; the aging report is a read anyone who sees invoices may read. */}
            {manage && <PaymentRemindersCard />}
            <ArAgingReportTab />
          </>
        ) : view === 'einvoice' && manage ? (
          <EinvoiceSettingsCard />
        ) : (
          <>
            <Tabs value={statusFilter} onValueChange={(v) => setStatusFilter(v as any)} className="mt-4">
              <TabsList>
                <TabsTrigger value="all">All</TabsTrigger>
                <TabsTrigger value="draft">Draft</TabsTrigger>
                <TabsTrigger value="sent">Sent</TabsTrigger>
                <TabsTrigger value="overdue">Overdue</TabsTrigger>
                <TabsTrigger value="paid">Paid</TabsTrigger>
                <TabsTrigger value="cancelled">Cancelled</TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="mt-4 rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Number</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead>Due Date</TableHead>
                    <TableHead>Created</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                        Loading…
                      </TableCell>
                    </TableRow>
                  ) : invoices.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                        No invoices yet
                      </TableCell>
                    </TableRow>
                  ) : (
                    invoices.map((inv) => {
                      const name = getInvoiceCustomerName(inv);
                      const email = getInvoiceCustomerEmail(inv);
                      const company = getInvoiceCompanyName(inv);
                      return (
                        <TableRow
                          key={inv.id}
                          className="cursor-pointer"
                          onClick={() => navigate(`/admin/invoices/${inv.id}`)}
                        >
                          <TableCell className="font-mono text-sm">{inv.invoice_number}</TableCell>
                          <TableCell>
                            <div>{name}</div>
                            {company && <div className="text-xs text-muted-foreground">{company}</div>}
                            <div className="text-xs text-muted-foreground">{email}</div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary" className={STATUS_COLORS[inv.status]}>
                              {inv.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right font-mono">
                            {formatCurrency(inv.total_cents, inv.currency)}
                          </TableCell>
                          <TableCell>
                            {formatDate(inv.due_date)}
                          </TableCell>
                          <TableCell className="text-muted-foreground text-sm">
                            {formatDateTime(inv.created_at)}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </>
        )}

        <CreateInvoiceDialog open={createOpen} onOpenChange={setCreateOpen} />
        <InvoiceFromTimesheetsDialog open={timesheetOpen} onOpenChange={setTimesheetOpen} />
        <InvoiceBasisExportDialog open={basisOpen} onOpenChange={setBasisOpen} />
      </AdminPageContainer>
    </AdminLayout>
  );
}
