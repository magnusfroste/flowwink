import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { homeCurrency } from '@/lib/platform-fallbacks';

/**
 * Contract templates — the library, what each one comes with, who drafts from
 * it and its versions (contract_template_versions, written by the row's
 * trigger whoever saves: a person here, an agent through
 * manage_contract_template). One reader per question, shared by the page.
 */

export type ContractType = 'service' | 'nda' | 'employment' | 'lease' | 'other';
export type RenewalType = 'none' | 'auto' | 'manual';

export interface ContractTemplate {
  id: string;
  name: string;
  description: string | null;
  contract_type: ContractType;
  language: string;
  body_markdown: string;
  default_currency: string;
  default_renewal_type: RenewalType;
  default_renewal_notice_days: number | null;
  default_value_cents: number | null;
  is_default: boolean;
  is_active: boolean;
  is_public: boolean;
  attached_template_ids: string[];
  product_ids: string[];
  updated_at: string;
}

export interface TemplateVersion {
  id: string;
  version_no: number;
  name: string;
  body_markdown: string;
  changed_by: string | null;
  changed_by_name: string | null;
  created_at: string;
}

export interface TemplateAgreement {
  id: string;
  title: string;
  counterparty_name: string;
  status: string;
  contract_number: string | null;
  created_at: string;
}

export const TYPE_LABELS: Record<ContractType, string> = {
  service: 'Service',
  nda: 'NDA',
  employment: 'Employment',
  lease: 'Lease',
  other: 'Other',
};

export function emptyTemplate(): Partial<ContractTemplate> {
  return {
    name: '',
    description: '',
    contract_type: 'service',
    language: 'en',
    body_markdown: '',
    // The business's currency when the template is started, not at import.
    default_currency: homeCurrency(),
    default_renewal_type: 'none',
    default_renewal_notice_days: 30,
    default_value_cents: 0,
    is_default: false,
    is_active: true,
    is_public: false,
    attached_template_ids: [],
    product_ids: [],
  };
}

export function useContractTemplates() {
  return useQuery({
    queryKey: ['contract-templates'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('contract_templates')
        .select('*')
        .order('name', { ascending: true });
      if (error) throw error;
      return (data as ContractTemplate[]) || [];
    },
  });
}

/** What a document can come with, and what a section may name. */
export function useTemplateProducts() {
  return useQuery({
    queryKey: ['contract-template-products'],
    queryFn: async () => {
      const { data, error } = await supabase.from('products').select('id, name').order('name');
      if (error) throw error;
      return (data ?? []) as { id: string; name: string }[];
    },
  });
}

/**
 * Usage: a template nobody drafts from is either wrong or dead. The count
 * makes retirement (is_active=false) an informed decision.
 */
export function useTemplateUsage() {
  return useQuery({
    queryKey: ['contract-template-usage'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('contracts')
        .select('template_id')
        .not('template_id', 'is', null);
      if (error) throw error;
      return (data as { template_id: string }[]).reduce<Record<string, number>>((acc, r) => {
        acc[r.template_id] = (acc[r.template_id] ?? 0) + 1;
        return acc;
      }, {});
    },
  });
}

/** The agreements drafted from one template, newest first. */
export function useTemplateAgreements(templateId: string | undefined) {
  return useQuery({
    queryKey: ['contract-template-agreements', templateId],
    enabled: !!templateId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('contracts')
        .select('id, title, counterparty_name, status, contract_number, created_at')
        .eq('template_id', templateId!)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as TemplateAgreement[];
    },
  });
}

/** Every saved wording of a template, newest first, with who saved it. */
export function useTemplateVersions(templateId: string | undefined) {
  return useQuery({
    queryKey: ['contract-template-versions', templateId],
    enabled: !!templateId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('contract_template_versions' as never)
        .select('id, version_no, name, body_markdown, changed_by, created_at')
        .eq('template_id' as never, templateId as never)
        .order('version_no' as never, { ascending: false });
      if (error) throw error;
      const rows = (data ?? []) as unknown as Omit<TemplateVersion, 'changed_by_name'>[];
      const ids = [...new Set(rows.map((r) => r.changed_by).filter(Boolean) as string[])];
      const names = new Map<string, string>();
      if (ids.length) {
        // A name is a courtesy: without one the version says who saved it as "someone".
        const { data: people, error: peopleError } = await supabase.from('profiles').select('id, full_name, email').in('id', ids);
        if (peopleError) throw peopleError;
        for (const p of people ?? []) names.set(p.id, p.full_name || p.email);
      }
      return rows.map((r) => ({ ...r, changed_by_name: r.changed_by ? names.get(r.changed_by) ?? null : null }));
    },
  });
}

export function useSaveTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (tpl: Partial<ContractTemplate>) => {
      const payload = {
        name: tpl.name,
        description: tpl.description || null,
        contract_type: tpl.contract_type,
        language: tpl.language,
        body_markdown: tpl.body_markdown,
        default_currency: tpl.default_currency,
        default_renewal_type: tpl.default_renewal_type,
        default_renewal_notice_days: tpl.default_renewal_notice_days,
        default_value_cents: tpl.default_value_cents,
        is_default: tpl.is_default,
        is_active: tpl.is_active,
        is_public: !!tpl.is_public,
        attached_template_ids: tpl.attached_template_ids ?? [],
        product_ids: tpl.product_ids ?? [],
      };
      if (tpl.id) {
        const { error } = await supabase.from('contract_templates').update(payload).eq('id', tpl.id);
        if (error) throw error;
        return tpl.id;
      }
      const { data, error } = await supabase.from('contract_templates').insert(payload as never).select('id').single();
      if (error) throw error;
      return (data as { id: string }).id;
    },
    onSuccess: (id) => {
      qc.invalidateQueries({ queryKey: ['contract-templates'] });
      qc.invalidateQueries({ queryKey: ['contract-template-versions', id] });
    },
  });
}

export function useDeleteTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('contract_templates').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['contract-templates'] }),
  });
}
