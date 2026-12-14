import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { 
  Plus, CheckCircle2, Clock, AlertTriangle, Trash2, Calendar
} from 'lucide-react';
import { formatDistanceToNow, isPast, isToday } from 'date-fns';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { cn } from '@/lib/utils';
import { 
  useCrmTasks, useCreateCrmTask, useCompleteCrmTask, useDeleteCrmTask,
  ACTIVITY_KINDS, type ActivityKind, type CrmTask 
} from '@/hooks/useCrmTasks';
import { ACTIVITY_KIND_ICON, ACTIVITY_KIND_LABEL } from './activity-kinds';
import { useTeamProfiles } from '@/hooks/useFlowtable';
import { useAuth } from '@/hooks/useAuth';
import { useBusinessClock } from '@/hooks/useBusinessClock';

interface CrmTasksCardProps {
  leadId?: string;
  dealId?: string;
  /**
   * A section of a side panel: no card and no heading of its own (the
   * section says "Tasks" and the count), the form's fields stacked to fit
   * 320 px, a quiet "Add task" under the list.
   */
  bare?: boolean;
}

const PRIORITY_CONFIG = {
  low: { label: 'Low', color: 'bg-muted text-muted-foreground' },
  medium: { label: 'Medium', color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400' },
  high: { label: 'High', color: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400' },
  urgent: { label: 'Urgent', color: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400' },
};

export function CrmTasksCard({ leadId, dealId, bare = false }: CrmTasksCardProps) {
  // datetime-local is the business's wall clock; the column is an instant.
  const clock = useBusinessClock();
  const { data: tasks = [], isLoading } = useCrmTasks({ leadId, dealId });
  const createTask = useCreateCrmTask();
  const completeTask = useCompleteCrmTask();
  const deleteTask = useDeleteCrmTask();

  const [isAdding, setIsAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [priority, setPriority] = useState('medium');
  // Odoo's "Schedule activity" asks what kind, when and who. Type gives the
  // card its icon; the assignee defaults to the person scheduling it.
  const [kind, setKind] = useState<ActivityKind>('todo');
  const { user } = useAuth();
  const { data: team = [] } = useTeamProfiles();
  const [assignee, setAssignee] = useState<string>('me');

  const handleCreate = () => {
    if (!title.trim()) return;
    createTask.mutate({
      title: title.trim(),
      description: description.trim() || undefined,
      due_date: clock.toInstant(dueDate) ?? undefined,
      priority,
      activity_type: kind,
      assigned_to: assignee === 'me' ? user?.id ?? null : assignee === 'none' ? null : assignee,
      lead_id: leadId,
      deal_id: dealId,
    }, {
      onSuccess: () => {
        setTitle('');
        setDescription('');
        setDueDate('');
        setPriority('medium');
        setKind('todo');
        setAssignee('me');
        setIsAdding(false);
      },
    });
  };

  const overdueTasks = tasks.filter(t => t.due_date && isPast(new Date(t.due_date)) && !isToday(new Date(t.due_date)));
  const todayTasks = tasks.filter(t => t.due_date && isToday(new Date(t.due_date)));
  const upcomingTasks = tasks.filter(t => !overdueTasks.includes(t) && !todayTasks.includes(t));

  const body = (
    <>
        {/* Add form */}
        {isAdding && (
          <div className={cn('space-y-3 rounded-lg border bg-muted/30', bare ? 'p-3' : 'p-4')}>
            <div className={cn('flex gap-2', bare && 'flex-col')}>
              <Select value={kind} onValueChange={(v) => setKind(v as ActivityKind)}>
                <SelectTrigger className={bare ? 'w-full' : 'w-32'} aria-label="Activity type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ACTIVITY_KINDS.map((k) => {
                    const Icon = ACTIVITY_KIND_ICON[k];
                    return (
                      <SelectItem key={k} value={k}>
                        <span className="inline-flex items-center gap-1.5"><Icon className="h-3.5 w-3.5" />{ACTIVITY_KIND_LABEL[k]}</span>
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
              <Input
                placeholder="What needs doing…"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                autoFocus
                className="flex-1"
              />
            </div>
            <Textarea
              placeholder="Description (optional)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
            />
            <div className={cn('flex gap-2', bare && 'flex-col')}>
              <Input
                type="datetime-local"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="flex-1"
              />
              <Select value={priority} onValueChange={setPriority}>
                <SelectTrigger className={bare ? 'w-full' : 'w-28'}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="urgent">Urgent</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Select value={assignee} onValueChange={setAssignee}>
              <SelectTrigger className="w-full" aria-label="Assigned to">
                <SelectValue placeholder="Assigned to" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="me">Assigned to me</SelectItem>
                <SelectItem value="none">Unassigned</SelectItem>
                {team.filter((t) => t.id !== user?.id).map((t) => (
                  <SelectItem key={t.id} value={t.id}>{t.full_name || t.email}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex gap-2 justify-end">
              <Button variant="ghost" size="sm" onClick={() => setIsAdding(false)}>
                Cancel
              </Button>
              <Button size="sm" onClick={handleCreate} disabled={!title.trim() || createTask.isPending}>
                {createTask.isPending ? 'Creating...' : 'Create Task'}
              </Button>
            </div>
          </div>
        )}

        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading...</p>
        ) : tasks.length === 0 && !isAdding ? (
          <p className="text-sm text-muted-foreground">No tasks yet</p>
        ) : (
          <>
            {overdueTasks.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-red-500 flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3" />
                  Overdue
                </p>
                {overdueTasks.map(task => (
                  <TaskItem
                    key={task.id}
                    task={task}
                    onComplete={(note) => completeTask.mutate({ id: task.id, note })}
                    onDelete={() => deleteTask.mutate(task.id)}
                    isOverdue
                    compact={bare}
                  />
                ))}
              </div>
            )}
            {todayTasks.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-amber-500">Today</p>
                {todayTasks.map(task => (
                  <TaskItem
                    key={task.id}
                    task={task}
                    onComplete={(note) => completeTask.mutate({ id: task.id, note })}
                    onDelete={() => deleteTask.mutate(task.id)}
                    compact={bare}
                  />
                ))}
              </div>
            )}
            {upcomingTasks.length > 0 && (
              <div className="space-y-2">
                {(overdueTasks.length > 0 || todayTasks.length > 0) && (
                  <p className="text-xs font-medium text-muted-foreground">Upcoming</p>
                )}
                {upcomingTasks.map(task => (
                  <TaskItem
                    key={task.id}
                    task={task}
                    onComplete={(note) => completeTask.mutate({ id: task.id, note })}
                    onDelete={() => deleteTask.mutate(task.id)}
                    compact={bare}
                  />
                ))}
              </div>
            )}
          </>
        )}
    </>
  );

  if (bare) {
    return (
      <div className="space-y-3">
        {body}
        {!isAdding && (
          <Button variant="ghost" size="sm" className="-ml-2 h-7 px-2 text-xs" onClick={() => setIsAdding(true)}>
            <Plus className="mr-1 h-3.5 w-3.5" /> Add task
          </Button>
        )}
      </div>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
        <CardTitle className="text-base flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" />
          Tasks
          {tasks.length > 0 && (
            <Badge variant="secondary" className="text-xs">{tasks.length}</Badge>
          )}
        </CardTitle>
        {!isAdding && (
          <Button variant="outline" size="sm" onClick={() => setIsAdding(true)}>
            <Plus className="h-4 w-4 mr-1" />
            Add
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {body}
      </CardContent>
    </Card>
  );
}

function TaskItem({
  task,
  onComplete,
  onDelete,
  isOverdue = false,
  compact = false,
}: {
  task: CrmTask;
  onComplete: (note?: string) => void;
  onDelete: () => void;
  isOverdue?: boolean;
  /** In a side panel: no box, the title may take two lines, delete on hover. */
  compact?: boolean;
}) {
  const { formatDateTime } = usePlatformFormat();
  const priorityConfig = PRIORITY_CONFIG[task.priority as keyof typeof PRIORITY_CONFIG] || PRIORITY_CONFIG.medium;
  const KindIcon = ACTIVITY_KIND_ICON[task.activity_type] ?? ACTIVITY_KIND_ICON.todo;
  const { data: team = [] } = useTeamProfiles();
  const assignee = task.assigned_to ? team.find((t) => t.id === task.assigned_to) : null;
  // Done-with-feedback (Odoo pattern): checking the box opens a small popover
  // for an optional note; the note lands on the record's timeline.
  const [completing, setCompleting] = useState(false);
  const [note, setNote] = useState('');

  const confirmComplete = () => {
    onComplete(note.trim() || undefined);
    setCompleting(false);
    setNote('');
  };

  return (
    <div className={cn(
      "group flex items-start transition-colors hover:bg-muted/50",
      compact ? "-mx-2 gap-2.5 rounded-md px-2 py-1.5" : "gap-3 p-3 rounded-lg border",
      !compact && isOverdue && "border-red-500/30 bg-red-500/5"
    )}>
      <Popover open={completing} onOpenChange={setCompleting}>
        <PopoverTrigger asChild>
          <Checkbox
            className="mt-0.5"
            checked={completing}
            onCheckedChange={(checked) => setCompleting(checked === true)}
          />
        </PopoverTrigger>
        <PopoverContent className="w-72 space-y-2" align="start">
          <p className="text-sm font-medium">Mark task done</p>
          <Textarea
            placeholder="What happened? (optional — posted to the timeline)"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            autoFocus
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => { setCompleting(false); setNote(''); }}>
              Cancel
            </Button>
            <Button size="sm" onClick={confirmComplete}>
              <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
              Done
            </Button>
          </div>
        </PopoverContent>
      </Popover>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium flex items-center gap-1.5">
          <KindIcon className={cn('h-3.5 w-3.5 text-muted-foreground shrink-0', compact && 'mt-0.5')} aria-label={ACTIVITY_KIND_LABEL[task.activity_type] ?? 'To-do'} />
          <span className={compact ? 'line-clamp-2' : 'truncate'}>{task.title}</span>
        </p>
        {task.description && (
          <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">{task.description}</p>
        )}
        <div className="flex items-center gap-2 mt-1.5 flex-wrap">
          <Badge variant="secondary" className={cn("text-xs", priorityConfig.color)}>
            {priorityConfig.label}
          </Badge>
          {assignee && (
            <span className="text-xs text-muted-foreground truncate max-w-[140px]" title={`Assigned to ${assignee.full_name || assignee.email}`}>
              {assignee.full_name || assignee.email}
            </span>
          )}
          {task.due_date && (
            <span className={cn(
              "text-xs flex items-center gap-1",
              isOverdue ? "text-red-500 font-medium" : "text-muted-foreground"
            )}>
              <Clock className="h-3 w-3" />
              {formatDateTime(task.due_date, { year: undefined, month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
        </div>
      </div>
      <Button
        variant="ghost"
        size="icon"
        className={cn('h-7 w-7 text-muted-foreground hover:text-destructive', compact && 'opacity-0 focus-visible:opacity-100 group-hover:opacity-100')}
        onClick={onDelete}
        aria-label="Delete task"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}
