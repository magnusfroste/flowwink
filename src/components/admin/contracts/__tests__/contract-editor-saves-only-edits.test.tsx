import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import type { Editor } from '@tiptap/core';

const save = vi.fn();
vi.mock('@/hooks/useContractWorkflow', () => ({ useSaveContractBody: () => ({ mutate: save, isPending: false }) }));
vi.mock('@/components/admin/AITiptapToolbar', () => ({ AITiptapToolbar: () => null }));

import { ContractMarkdownEditor } from '@/components/admin/contracts/ContractMarkdownEditor';

// Ends with the table: the editor adds an empty line under it at the first click.
const body = '# Order\n\n| Post | Summa |\n|---|---|\n| Internet | 12 500,00 |';

const mount = async () => {
  const { container } = render(<ContractMarkdownEditor contractId="c1" initialMarkdown={body} />);
  const dom = await waitFor(() => { const el = container.querySelector('.ProseMirror'); if (!el) throw new Error('no editor'); return el as HTMLElement & { editor: Editor }; });
  await waitFor(() => expect(dom.editor).toBeTruthy());
  return dom;
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('the agreement is saved when somebody edits it', () => {
  beforeEach(() => save.mockClear());
  afterEach(() => vi.clearAllMocks());

  it('a click is not an edit', async () => {
    const dom = await mount();
    expect(dom.querySelectorAll('tr')).toHaveLength(2);
    dom.editor.commands.setTextSelection(2);
    dom.editor.view.dispatch(dom.editor.state.tr.setMeta('touch', true));
    await wait(1400);
    expect(save).not.toHaveBeenCalled();
  });

  it('a changed word is saved, with the price list', async () => {
    const dom = await mount();
    dom.editor.commands.insertContentAt(1, 'Ny ');
    await waitFor(() => expect(save).toHaveBeenCalled(), { timeout: 3000 });
    const { body_markdown } = save.mock.calls[0][0];
    expect(body_markdown).toContain('# Ny Order');
    expect(body_markdown).toContain('| Internet | 12 500,00 |');
  });
});
