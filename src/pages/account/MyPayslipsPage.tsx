import { useState } from 'react';
import { Helmet } from 'react-helmet-async';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Skeleton } from '@/components/ui/skeleton';
import { Loader2, Printer, ArrowLeft, Receipt } from 'lucide-react';
import { useMyPayslips, usePayslip } from '@/hooks/usePayslip';
import { PayslipView, printPayslip } from '@/components/payroll/PayslipView';
import { useCustomerFormat } from '@/hooks/useCustomerFormat';
import { useUiText } from '@/lib/ui-text';
import { payslipStatusWord } from '@/lib/staff-words';
import { errorInWords } from '@/lib/error-in-words';

export default function MyPayslipsPage() {
  const { data: list, isLoading, error } = useMyPayslips();
  const { formatCurrency } = useCustomerFormat();
  const t = useUiText();
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);

  const { data: payslip, isLoading: loadingOne, error: oneErr } = usePayslip(
    selectedRunId,
    null,
    !!selectedRunId,
  );

  // No employment linked: get_payslip answers employee_id null with an empty list
  // (the error text is what older instances still say).
  const isNoEmployee =
    (!!list && list.employee_id === null) ||
    (!!error && /no employee record/i.test((error as Error).message));

  if (selectedRunId) {
    return (
      <>
        <Helmet><title>{t('staff.payslips.pageTitleOne', 'Payslip · My Account')}</title></Helmet>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div className="flex items-center gap-3">
              <Button variant="ghost" size="sm" onClick={() => setSelectedRunId(null)}>
                <ArrowLeft className="h-4 w-4 mr-1" />
                {t('staff.common.back', 'Back')}
              </Button>
              <CardTitle>{t('staff.payslips.payslip', 'Payslip')}</CardTitle>
            </div>
            <Button onClick={printPayslip} disabled={!payslip}>
              <Printer className="h-4 w-4 mr-2" />
              {t('staff.payslips.print', 'Print / Save PDF')}
            </Button>
          </CardHeader>
          <CardContent>
            {loadingOne && (
              <div className="flex items-center justify-center py-16">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            )}
            {oneErr && (
              <div className="text-sm text-destructive py-6">{errorInWords((oneErr as Error).message)}</div>
            )}
            {payslip && <PayslipView payslip={payslip} />}
          </CardContent>
        </Card>
      </>
    );
  }

  return (
    <>
      <Helmet><title>{t('staff.payslips.pageTitle', 'My payslips · My Account')}</title></Helmet>
      <Card>
        <CardHeader>
          <CardTitle>{t('staff.payslips.title', 'My payslips')}</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading && (
            <div className="space-y-2">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          )}

          {isNoEmployee && (
            <div className="flex flex-col items-center text-center py-12 gap-3">
              <div className="rounded-full bg-muted p-4">
                <Receipt className="h-8 w-8 text-muted-foreground" />
              </div>
              <h3 className="font-semibold">{t('staff.payslips.none', 'No payslips yet')}</h3>
              <p className="text-sm text-muted-foreground max-w-md">
                {t('staff.payslips.noEmployeeHint', 'Your payslips will appear here once HR links your employee record to your account.')}
              </p>
            </div>
          )}

          {error && !isNoEmployee && (
            <div className="text-sm text-destructive py-6">{errorInWords((error as Error).message)}</div>
          )}

          {list && !isNoEmployee && list.payslips.length === 0 && (
            <div className="flex flex-col items-center text-center py-12 gap-3">
              <div className="rounded-full bg-muted p-4">
                <Receipt className="h-8 w-8 text-muted-foreground" />
              </div>
              <h3 className="font-semibold">{t('staff.payslips.none', 'No payslips yet')}</h3>
              <p className="text-sm text-muted-foreground">
                {t('staff.payslips.noneHint', 'Approved payroll runs will show up here.')}
              </p>
            </div>
          )}

          {list && list.payslips.length > 0 && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('staff.common.period', 'Period')}</TableHead>
                  <TableHead>{t('staff.common.status', 'Status')}</TableHead>
                  <TableHead className="text-right">{t('staff.payslips.gross', 'Gross')}</TableHead>
                  <TableHead className="text-right">{t('staff.payslips.net', 'Net')}</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.payslips.map((p) => (
                  <TableRow key={p.run_id}>
                    <TableCell className="font-medium">{p.period}</TableCell>
                    <TableCell>
                      <Badge
                        variant={p.status === 'paid' ? 'default' : 'secondary'}
                      >
                        {payslipStatusWord(p.status, t)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono">{formatCurrency(p.gross_cents)}</TableCell>
                    <TableCell className="text-right font-mono">{formatCurrency(p.net_cents)}</TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" onClick={() => setSelectedRunId(p.run_id)}>
                        {t('staff.payslips.view', 'View')}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  );
}
