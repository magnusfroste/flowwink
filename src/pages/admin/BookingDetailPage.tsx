import { Fragment, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, CalendarDays, PanelRight, Share } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
import { SidePanel, type SidePanelSection } from '@/components/admin/side-panel/SidePanel';
import { RecordTitleMenu } from '@/components/admin/side-panel/RecordTitleMenu';
import { ReadingColumn } from '@/components/admin/side-panel/ReadingColumn';
import { AskTab } from '@/components/admin/side-panel/AskTab';
import { AgentWorkList } from '@/components/admin/crm/RecordAgentWork';
import { EntityActivityTimeline } from '@/components/admin/EntityActivityTimeline';
import { useSidePanelState } from '@/hooks/useSidePanelState';
import { useAuth } from '@/hooks/useAuth';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { useEmployees } from '@/hooks/useEmployees';
import { useDeleteBooking, useUpdateBooking, type Booking } from '@/hooks/useBookings';
import { BOOKING_STATUS_LABELS, bookingHistory, canMarkNoShow } from '@/lib/booking-record';
import { cn } from '@/lib/utils';
import { valueInWords } from '@/lib/value-in-words';

/*
 * A booking is a record, like a contact (docs/contributing/admin-surfaces.md):
 * the middle is the appointment — when, what, with whom, the meeting link,
 * what the customer answered and wrote; Activity — what happened with it
 * (booked, confirmed, reminded, moved, cancelled), notes and tasks, what the
 * agents did — open by default; the side panel — status, staff, the
 * customer, internal notes — with Ask in its head. Below BOTH_FIT one at a
 * time. Until 2026-12-15 a booking was a dialog over the calendar with no
 * address of its own.
 */
const BOTH_FIT = 1600;

export default function BookingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { formatDateTime, formatTime } = usePlatformFormat();
  const { isWriter } = useAuth();
  const { data: employees = [] } = useEmployees();
  const updateBooking = useUpdateBooking();
  const deleteBooking = useDeleteBooking();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const panel = useSidePanelState('booking', 'booking');
  const activity = useSidePanelState('booking-activity', 'history', true);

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

  const { data: booking, isLoading } = useQuery({
    queryKey: ['bookings', 'one', id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bookings')
        .select('*, service:booking_services(*)')
        .eq('id', id!)
        .maybeSingle();
      if (error) throw error;
      return data as unknown as Booking | null;
    },
  });

  if (isLoading) {
    return (
      <AdminLayout>
        <div className="space-y-6">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-64 w-full" />
        </div>
      </AdminLayout>
    );
  }

  if (!booking) {
    return (
      <AdminLayout>
        <div className="py-12 text-center">
          <CalendarDays className="mx-auto mb-4 h-12 w-12 text-muted-foreground opacity-50" />
          <p className="text-muted-foreground">Booking not found</p>
          <Button variant="outline" className="mt-4" asChild>
            <Link to="/admin/bookings">Back to bookings</Link>
          </Button>
        </div>
      </AdminLayout>
    );
  }

  const service = booking.service;
  const staff = employees.find((e) => e.id === booking.assigned_employee_id);
  const longDay = formatDateTime(booking.start_time, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric', hour: undefined, minute: undefined });
  const when = `${formatTime(booking.start_time)}–${formatTime(booking.end_time)}`;
  const iconBtn = 'h-8 w-8 p-0 text-muted-foreground hover:text-foreground';
  const ahead = new Date(booking.start_time) > new Date();
  const open = booking.status === 'pending' || booking.status === 'confirmed';
  const customer360 = `/admin/customer/${encodeURIComponent(booking.customer_email)}`;
  const intake = booking.intake_answers && Object.keys(booking.intake_answers).length > 0 ? booking.intake_answers : null;
  const label = (k: string) => service?.intake_fields?.find((f) => f.id === k)?.label ?? k;

  const setStatus = (status: Booking['status']) =>
    updateBooking.mutate({
      id: booking.id,
      status,
      ...(status === 'cancelled' ? { cancelled_at: new Date().toISOString() } : {}),
    });
  const copyLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    toast.success('Link copied — colleagues with access open this booking');
  };
  const remove = async () => {
    await deleteBooking.mutateAsync(booking.id);
    queryClient.removeQueries({ queryKey: ['bookings', 'one', id] });
    navigate('/admin/bookings');
  };

  /* The Activity panel: what happened with the booking. */
  const history = bookingHistory(booking);
  const activitySections: SidePanelSection[] = [
    {
      id: 'history',
      label: 'History',
      count: history.length,
      content: (
        <ol className="space-y-2.5 text-[13px]">
          {history.map((e) => (
            <li key={`${e.kind}-${e.at}`}>
              <p className="leading-snug">{e.label}</p>
              <p className="text-xs text-muted-foreground">{formatDateTime(e.at)}</p>
            </li>
          ))}
        </ol>
      ),
    },
    {
      id: 'timeline',
      label: 'Notes & tasks',
      content: <EntityActivityTimeline entityType="booking" entityId={booking.id} compact bare />,
    },
    {
      id: 'agents',
      label: 'Agents',
      content: <AgentWorkList scope={{ bookingId: booking.id }} empty="No agent has changed anything on this booking yet." />,
    },
  ];

  /* The side panel: what we know about the booking, closed until asked for. */
  const sections: SidePanelSection[] = [
    {
      id: 'booking',
      label: 'Booking',
      content: (
        <div className="space-y-6 text-[13px]">
          <section className="space-y-3">
            <div className="space-y-1">
              <p className="font-sans text-xs font-medium text-muted-foreground">Status</p>
              <Select value={booking.status} onValueChange={(v) => setStatus(v as Booking['status'])}>
                <SelectTrigger className="h-8 w-full text-xs" aria-label="Status"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {(['pending', 'confirmed', 'completed', 'cancelled'] as const).map((s) => (
                    <SelectItem key={s} value={s}>{BOOKING_STATUS_LABELS[s]}</SelectItem>
                  ))}
                  {(canMarkNoShow(booking) || booking.status === 'no_show') && (
                    <SelectItem value="no_show">{BOOKING_STATUS_LABELS.no_show}</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>
            {employees.length > 0 && (
              <div className="space-y-1">
                <p className="font-sans text-xs font-medium text-muted-foreground">Staff</p>
                <Select
                  value={booking.assigned_employee_id || 'none'}
                  onValueChange={(v) => updateBooking.mutate({ id: booking.id, assigned_employee_id: v === 'none' ? null : v })}
                >
                  <SelectTrigger className="h-8 w-full text-xs" aria-label="Staff"><SelectValue placeholder="Unassigned" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Unassigned</SelectItem>
                    {employees.filter((e) => e.status === 'active').map((e) => (
                      <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          </section>

          <section className="space-y-1.5">
            <p className="font-sans text-xs font-medium text-muted-foreground">Customer</p>
            <p>{booking.customer_name}</p>
            <a href={`mailto:${booking.customer_email}`} className="block truncate text-muted-foreground hover:underline">{booking.customer_email}</a>
            {booking.customer_phone && <p className="text-muted-foreground">{booking.customer_phone}</p>}
            <Link to={customer360} className="block text-muted-foreground hover:text-foreground hover:underline">Open Customer 360°</Link>
          </section>

          <section className="space-y-1.5">
            <p className="font-sans text-xs font-medium text-muted-foreground">Internal notes</p>
            <Textarea
              key={booking.id}
              placeholder="Only your team sees this…"
              defaultValue={booking.internal_notes || ''}
              rows={4}
              className="text-[13px]"
              onBlur={(e) => {
                if (e.target.value !== (booking.internal_notes || '')) {
                  updateBooking.mutate({ id: booking.id, internal_notes: e.target.value });
                }
              }}
            />
          </section>
        </div>
      ),
    },
  ];
  const ask = isWriter ? (
    <AskTab
      subject={`the booking ${booking.id} — ${service?.name ?? 'an appointment'} with ${booking.customer_name} on ${longDay} ${when}`}
      intro="Ask FlowPilot about this booking. Your question opens in FlowChat, where it reads the booking, the customer and the calendar."
      suggestions={[
        'What should I know before this meeting?',
        'Find another time that suits the customer',
        'Draft a follow-up after the meeting',
      ]}
    />
  ) : undefined;

  return (
    <AdminLayout>
      {/* The top bar: where you are on the left, what you can do on the right. */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px] text-muted-foreground">
          <Link to="/admin/bookings" className="shrink-0 hover:text-foreground">Bookings</Link>
          <span aria-hidden="true">/</span>
          {/* The customer's name is the booking's menu (RecordTitleMenu), as a contact's is. */}
          <RecordTitleMenu name={booking.customer_name} label={`Booking with ${booking.customer_name} — actions`}>
            <DropdownMenuItem onSelect={copyLink}>Copy link</DropdownMenuItem>
            {booking.status === 'pending' && <DropdownMenuItem onSelect={() => setStatus('confirmed')}>Confirm</DropdownMenuItem>}
            {open && !ahead && <DropdownMenuItem onSelect={() => setStatus('completed')}>Mark completed</DropdownMenuItem>}
            {canMarkNoShow(booking) && <DropdownMenuItem onSelect={() => setStatus('no_show')}>Mark no-show</DropdownMenuItem>}
            {open && <DropdownMenuItem onSelect={() => setStatus('cancelled')}>Cancel booking</DropdownMenuItem>}
            <DropdownMenuItem onSelect={() => navigate(customer360)}>Open Customer 360°</DropdownMenuItem>
            <DropdownMenuItem onSelect={() => showPanel('activity', 'history')}>History</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setConfirmDelete(true)} className="text-destructive focus:text-destructive">
              Delete booking
            </DropdownMenuItem>
          </RecordTitleMenu>
        </nav>
        <div className="flex items-center gap-1">
          {booking.status === 'pending' && (
            <Button variant="ghost" size="sm" onClick={() => setStatus('confirmed')} disabled={updateBooking.isPending}>Confirm</Button>
          )}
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
            title="Activity — history, notes and tasks, agents"
          >
            <Activity className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className={cn(iconBtn, panel.open && 'bg-muted text-foreground')}
            onClick={() => togglePanel('details')}
            aria-label={panel.open ? 'Hide booking details' : 'Show booking details'}
            aria-pressed={panel.open}
            title="Details — status, staff, customer, internal notes, Ask"
          >
            <PanelRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="flex items-start gap-6">
        <main className="min-w-0 flex-1">
          <ReadingColumn width="record" className="space-y-10 pb-24">
            <header>
              <h1 className="text-3xl font-semibold leading-tight tracking-tight">{booking.customer_name}</h1>
              {/* ONE line: what, where it stands, with whom. */}
              <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[13px] text-muted-foreground">
                {service && (
                  <>
                    <span>{service.name}</span>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                <button type="button" onClick={() => showPanel('details', 'booking')} className="hover:text-foreground hover:underline">
                  {BOOKING_STATUS_LABELS[booking.status] ?? booking.status}
                </button>
                <span aria-hidden="true">·</span>
                {staff ? (
                  <span>with {staff.name}</span>
                ) : (
                  <button type="button" onClick={() => showPanel('details', 'booking')} className={cn('hover:underline', open && 'text-amber-600 dark:text-amber-500')}>
                    No staff assigned
                  </button>
                )}
                <span aria-hidden="true">·</span>
                <span>Booked {formatDateTime(booking.created_at, { year: 'numeric', month: 'short', day: 'numeric', hour: undefined, minute: undefined })}</span>
              </p>
            </header>

            {/* When — the appointment itself. */}
            <section>
              <p className="text-xl font-medium first-letter:uppercase">{longDay}</p>
              <p className="mt-1 text-[15px] tabular-nums text-muted-foreground">{when}</p>
              {booking.status === 'cancelled' && booking.cancelled_reason && (
                <p className="mt-3 text-[13px] text-muted-foreground">Cancelled: {booking.cancelled_reason}</p>
              )}
            </section>

            {booking.meeting_url && (
              <section data-booking-meeting-url>
                <p className="mb-2 font-sans text-xs font-medium text-muted-foreground">Meeting</p>
                <a href={booking.meeting_url} target="_blank" rel="noreferrer" className="break-all text-[15px] underline">
                  {booking.meeting_url}
                </a>
              </section>
            )}

            {intake && (
              <section data-booking-intake>
                <p className="mb-3 font-sans text-xs font-medium text-muted-foreground">Answers before booking</p>
                <dl className="grid grid-cols-[minmax(0,auto)_1fr] gap-x-6 gap-y-2 text-[15px]">
                  {Object.entries(intake).map(([k, v]) => (
                    <Fragment key={k}>
                      <dt className="text-muted-foreground">{label(k)}</dt>
                      <dd className="whitespace-pre-wrap">{valueInWords(v ?? '')}</dd>
                    </Fragment>
                  ))}
                </dl>
              </section>
            )}

            {booking.notes && (
              <section>
                <p className="mb-2 font-sans text-xs font-medium text-muted-foreground">From the customer</p>
                <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{booking.notes}</p>
              </section>
            )}
          </ReadingColumn>
        </main>

        <SidePanel
          label="Booking activity"
          title="Activity"
          sections={activitySections}
          active={activity.tab}
          onActiveChange={activity.setTab}
          open={activity.open}
          onOpenChange={activity.setOpen}
        />
        <SidePanel
          label="Booking details"
          title="Details"
          sections={sections}
          ask={ask}
          active={panel.tab}
          onActiveChange={panel.setTab}
          open={panel.open}
          onOpenChange={panel.setOpen}
        />
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete booking?</AlertDialogTitle>
            <AlertDialogDescription>
              The booking and its history are removed for good, and the time becomes free. To keep a record that it was called off, cancel the booking instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={remove} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
