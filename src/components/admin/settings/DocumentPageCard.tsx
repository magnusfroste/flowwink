import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useDocumentPage, useUpdateDocumentPage } from '@/hooks/useSiteSettings';
import { MARGIN_MM, PAPER_MM, readDocumentPage, type DocumentPage, type Paper } from '@/lib/document-page';

/**
 * Page setup — the paper every printed document is on: the sheet an agreement
 * and a template are written on in the admin, the customer's printout of an
 * agreement, a quote or an invoice, and the invoice PDF (src/lib/document-page.ts).
 */
export function DocumentPageCard() {
  const { page, isLoading } = useDocumentPage();
  const update = useUpdateDocumentPage();
  const [draft, setDraft] = useState<DocumentPage>(page);
  const { paper: savedPaper, margin_mm: savedMargin } = page;
  useEffect(() => { if (!isLoading) setDraft({ paper: savedPaper, margin_mm: savedMargin }); }, [isLoading, savedPaper, savedMargin]);

  const clean = readDocumentPage(draft);
  const changed = clean.paper !== page.paper || clean.margin_mm !== page.margin_mm;
  const paper = PAPER_MM[clean.paper];
  const textMm = Math.round(paper.width - 2 * clean.margin_mm);

  return (
    <Card data-testid="document-page-card">
      <CardHeader>
        <CardTitle className="font-serif">Documents: page setup</CardTitle>
        <CardDescription>
          The paper agreements, quotes and invoices are printed on. Agreements and contract templates are shown on this
          sheet in the admin, the customer's printout uses these margins, and so does the invoice PDF.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="document-paper">Paper</Label>
            <Select value={clean.paper} onValueChange={(v) => setDraft({ ...draft, paper: v as Paper })}>
              <SelectTrigger id="document-paper" className="w-40"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="A4">A4 (210 × 297 mm)</SelectItem>
                <SelectItem value="Letter">Letter (216 × 279 mm)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="document-margin">Margins (mm)</Label>
            <Input
              id="document-margin"
              type="number"
              min={MARGIN_MM.min}
              max={MARGIN_MM.max}
              className="w-28"
              value={draft.margin_mm}
              onChange={(e) => setDraft({ ...draft, margin_mm: Number(e.target.value) })}
            />
          </div>
          <Button onClick={() => update.mutate(clean)} disabled={!changed || update.isPending}>
            Save page setup
          </Button>
        </div>
        <p className="text-[13px] text-muted-foreground">
          {clean.margin_mm} mm on every side leaves a text line of {textMm} mm. Margins are {MARGIN_MM.min}–{MARGIN_MM.max} mm.
        </p>
      </CardContent>
    </Card>
  );
}
