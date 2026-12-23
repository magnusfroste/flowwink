import { describe, it, expect, vi } from 'vitest';
import { useState } from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react';

let resolveUpload: (md: string) => void = () => {};
vi.mock('@/lib/wiki-images', () => ({
  uploadWikiImage: vi.fn(() => new Promise<string>((r) => { resolveUpload = r; })),
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));

import { WikiSourceEditor } from '../WikiSourceEditor';

function Harness({ onValue }: { onValue: (v: string) => void }) {
  const [v, setV] = useState('First paragraph.\n\nSecond paragraph.');
  return <WikiSourceEditor value={v} onChange={(n) => { setV(n); onValue(n); }} />;
}

describe('a picture pasted into the wiki source', () => {
  it('writes a placeholder at the cursor, then the markdown — and keeps what was typed meanwhile', async () => {
    let last = '';
    const { container } = render(<Harness onValue={(v) => { last = v; }} />);
    const ta = container.querySelector('textarea')!;
    ta.setSelectionRange(16, 16); // after "First paragraph."
    const file = new File(['x'], 'Ritning.png', { type: 'image/png' });
    fireEvent.paste(ta, { clipboardData: { files: [file], getData: () => '' } });
    expect(last).toMatch(/^First paragraph\.\n\n!\[Uploading Ritning\.png…\]\(#[\w-]+\)\n\nSecond paragraph\.$/);

    // The person types on while the upload runs.
    fireEvent.change(ta, { target: { value: `${last}\n\nThird.` } });
    resolveUpload('![Ritning](/admin/wiki-files/abc.webp)');
    await waitFor(() => expect(last).toBe('First paragraph.\n\n![Ritning](/admin/wiki-files/abc.webp)\n\nSecond paragraph.\n\nThird.'));
  });

  it('leaves a paste with no picture to the textarea', () => {
    let last = '';
    const { container } = render(<Harness onValue={(v) => { last = v; }} />);
    const ta = container.querySelector('textarea')!;
    fireEvent.paste(ta, { clipboardData: { files: [], getData: () => '' } });
    expect(last).toBe('');
  });

  it('text copied with a picture of itself (Word, Docs) pastes as text', () => {
    let last = '';
    const { container } = render(<Harness onValue={(v) => { last = v; }} />);
    const ta = container.querySelector('textarea')!;
    const file = new File(['x'], 'image.png', { type: 'image/png' });
    fireEvent.paste(ta, { clipboardData: { files: [file], getData: (t: string) => (t === 'text/plain' ? 'Copied text' : '') } });
    expect(last).toBe('');
  });
});
