import { useActiveModules, moduleShown } from '@/lib/module-visibility';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Check, CircleCheck } from 'lucide-react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useLeadPipelineChain } from '@/hooks/useLeadPipelineChain';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { cn } from '@/lib/utils';

interface Props {
  leadId: string;
  email: string | null | undefined;
}

/**
 * Process flow for one contact: Contact → Opportunity → Quote → Contract → Invoice.
 *
 * Purpose is onboarding, not reporting: a new colleague should be able to see
 * at a glance which step this record has reached and what the next action is,
 * without knowing which module owns which object.
 */
/** The module each step of the lead's process belongs to. */
const STEP_MODULE: Partial<Record<string, string>> = { deal: 'deals', quote: 'quotes', contract: 'contracts', invoice: 'invoicing' };

export function LeadProcessFlow({ leadId, email }: Props) {
  const { data } = useLeadPipelineChain(leadId, email ?? undefined);
  const { formatCurrency } = usePlatformFormat();

  const active = useActiveModules();
  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const allSteps = [
    {
      key: 'contact',
      label: 'Contact',
      help: 'The person or company. Created from a form, an email or manually.',
      done: true,
      meta: null as string | null,
    },
    {
      key: 'deal',
      // "Deal" — the module's own word. The contact-funnel STATUS 'opportunity'
      // is the consequence (auto-set when the first deal is created); labelling
      // this step with the status word made two funnels read as one.
      label: 'Deal',
      help: 'A concrete sales opportunity with value and stage. Everything downstream hangs off the deal. Creating the first deal moves the contact to status Opportunity.',
      done: !!data?.deal.done,
      meta: data?.deal.count ? `${data.deal.count} · ${formatCurrency(data.deal.amountCents, undefined, { minimumFractionDigits: 0 })}` : null,
    },
    {
      key: 'quote',
      label: 'Quote',
      help: 'A formal proposal sent to the customer. Created from the deal.',
      done: !!data?.quote.done,
      meta: data?.quote.count ? `${data.quote.count} · ${formatCurrency(data.quote.amountCents, undefined, { minimumFractionDigits: 0 })}` : null,
    },
    {
      key: 'contract',
      label: 'Contract',
      help: 'The signed agreement. Drafted from an accepted quote, signed digitally.',
      done: !!data?.contract.done,
      meta: data?.contract.count ? `${data.contract.count}` : null,
    },
    {
      key: 'invoice',
      label: 'Invoice',
      help: 'Billing — either one-off from the quote or recurring from the contract.',
      done: !!data?.invoice.done,
      meta: data?.invoice.count ? `${data.invoice.count}` : null,
    },
  ];

  // A step of a module that is off is not part of this instance's process.
  const steps = allSteps.filter((st) => !STEP_MODULE[st.key] || moduleShown(STEP_MODULE[st.key]!, active));
  const nextStep = steps.find((s) => !s.done);

  const nextAction = (() => {
    if (!nextStep) return null;
    switch (nextStep.key) {
      case 'deal':
        // Create must CREATE: scroll to the section AND open its dialog — a
        // bare scroll reads as a dead button when the section is already in view.
        return {
          label: 'Create deal',
          onClick: () => {
            scrollTo('lead-deals');
            window.dispatchEvent(new CustomEvent('flowwink:open-create-deal'));
          },
          to: null,
        };
      case 'quote':
        return { label: 'Open the deal to quote', onClick: () => scrollTo('lead-deals'), to: null };
      case 'contract':
        return { label: 'Go to quotes', onClick: null, to: '/admin/quotes' };
      case 'invoice':
        return { label: 'Go to invoices', onClick: null, to: '/admin/invoices' };
      default:
        return null;
    }
  })();

  // Drawn as a vertical list, one step per line, the next one carrying its
  // action under it: as a row of chips it wrapped onto three lines and its
  // arrows pointed nowhere (2026-12-13). Since 2026-12-14 it is a part of the
  // contact's middle again, and the list reads as well there.
  return (
    <div>
      <TooltipProvider>
        <ol className="relative">
          {steps.map((step, i) => {
            const isNext = nextStep?.key === step.key;
            const last = i === steps.length - 1;
            return (
              <li key={step.key} className="relative flex gap-3 pb-4 last:pb-0">
                {!last && (
                  <span
                    aria-hidden="true"
                    className={cn('absolute left-[9.5px] top-5 bottom-0 w-px', step.done ? 'bg-primary/40' : 'bg-border')}
                  />
                )}
                <span
                  className={cn(
                    'relative z-10 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-medium',
                    step.done
                      ? 'bg-primary text-primary-foreground'
                      : isNext
                        ? 'border border-dashed border-primary/60 bg-background text-foreground'
                        : 'border border-border bg-background text-muted-foreground',
                  )}
                >
                  {step.done ? <Check className="h-3 w-3" /> : i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span
                          className={cn(
                            'cursor-default text-sm',
                            step.done || isNext ? 'font-medium text-foreground' : 'text-muted-foreground',
                          )}
                        >
                          {step.label}
                        </span>
                      </TooltipTrigger>
                      <TooltipContent side="left" className="max-w-xs">{step.help}</TooltipContent>
                    </Tooltip>
                    {step.meta && (
                      <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{step.meta}</span>
                    )}
                  </div>
                  {isNext && (
                    <div className="mt-1.5 space-y-2">
                      <p className="text-xs text-muted-foreground">Next step. {step.help}</p>
                      {nextAction &&
                        (nextAction.to ? (
                          <Button size="sm" variant="outline" asChild>
                            <Link to={nextAction.to}>{nextAction.label}</Link>
                          </Button>
                        ) : (
                          <Button size="sm" variant="outline" onClick={nextAction.onClick ?? undefined}>
                            {nextAction.label}
                          </Button>
                        ))}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </TooltipProvider>
      {!nextStep && (
        <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
          <CircleCheck className="h-3.5 w-3.5" />
          Full cycle complete
        </p>
      )}
    </div>
  );
}
