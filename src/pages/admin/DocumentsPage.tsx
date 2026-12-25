import { useMemo, useState } from "react";
import { useEntityNames, nameOf } from "@/hooks/useEntityNames";
import { Link, useNavigate } from "react-router-dom";
import { AdminLayout } from "@/components/admin/AdminLayout";
import { AdminPageContainer } from "@/components/admin/AdminPageContainer";
import { AdminPageHeader } from "@/components/admin/AdminPageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useDocuments, useDeleteDocument, getDocumentSignedUrl, isDownloadableDocument } from "@/hooks/useDocuments";
import { FileText, Trash2, ExternalLink, FolderOpen, Plus, DoorOpen } from "lucide-react";
import { usePlatformFormat } from '@/hooks/usePlatformFormat';
import { AddDocumentDialog } from "@/components/admin/documents/AddDocumentDialog";
import { DocumentTagsCell } from "@/components/admin/documents/DocumentTagsCell";
import { confirmAction } from "@/lib/confirm-action";

const CATEGORIES = ["all", "general", "contract", "hr", "finance", "project"];

function formatSize(bytes: number | null) {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function DocumentsPage() {
  const navigate = useNavigate();
  const { formatDateTime } = usePlatformFormat();
  const [category, setCategory] = useState("all");
  const [tagFilter, setTagFilter] = useState<string>("all");
  const [addOpen, setAddOpen] = useState(false);
  const { data: documents, isLoading } = useDocuments(category);
  const deleteDoc = useDeleteDocument();

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const d of documents ?? []) for (const t of d.tags ?? []) set.add(t);
    return Array.from(set).sort();
  }, [documents]);

  const filteredDocs = useMemo(() => {
    if (tagFilter === "all") return documents ?? [];
    return (documents ?? []).filter((d) => (d.tags ?? []).includes(tagFilter));
  }, [documents, tagFilter]);
  const { data: linked } = useEntityNames((documents ?? []).map((d) => ({ type: d.related_entity_type, id: d.related_entity_id })));

  const openFile = async (filePath: string) => {
    const url = await getDocumentSignedUrl(filePath, 120);
    if (url) window.open(url, "_blank", "noopener,noreferrer");
  };

  return (
    <AdminLayout>
      <AdminPageContainer>
        <AdminPageHeader title="Documents">
          {/* A room: a named set of documents and who may see it — the
              external half of "who can read this" (visibility is the
              internal half). */}
          <Button variant="outline" asChild>
            <Link to="/admin/documents/rooms"><DoorOpen className="h-4 w-4 mr-2" /> Rooms</Link>
          </Button>
          <Button onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4 mr-2" /> Add document
          </Button>
        </AdminPageHeader>

        <Tabs value={category} onValueChange={setCategory}>
          <TabsList>
            {CATEGORIES.map((c) => (
              <TabsTrigger key={c} value={c} className="capitalize">{c}</TabsTrigger>
            ))}
          </TabsList>
          <TabsContent value={category}>
            <Card>
              <CardContent className="pt-6 space-y-4">
                {allTags.length > 0 && (
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-muted-foreground">Tag:</span>
                    <Select value={tagFilter} onValueChange={setTagFilter}>
                      <SelectTrigger className="h-8 w-48">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All tags</SelectItem>
                        {allTags.map((t) => (
                          <SelectItem key={t} value={t}>{t}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {tagFilter !== "all" && (
                      <Button variant="ghost" size="sm" onClick={() => setTagFilter("all")}>Clear</Button>
                    )}
                  </div>
                )}
                {isLoading ? (
                  <div className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
                ) : !filteredDocs.length ? (
                  <div className="text-center py-12 text-muted-foreground">
                    <FolderOpen className="h-12 w-12 mx-auto mb-3 opacity-50" />
                    <p>{documents?.length ? "No documents match this tag." : "No documents in this category."}</p>
                    <Button variant="outline" className="mt-4" onClick={() => setAddOpen(true)}>
                      <Plus className="h-4 w-4 mr-2" /> Add your first document
                    </Button>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Document</TableHead>
                        <TableHead>Category</TableHead>
                        <TableHead>Size</TableHead>
                        <TableHead>Folder</TableHead>
                        <TableHead>Tags</TableHead>
                        <TableHead>Added</TableHead>
                        <TableHead />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredDocs.map((doc) => (
                        <TableRow key={doc.id} className="cursor-pointer" onClick={() => navigate(`/admin/documents/${doc.id}`)}>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <FileText className="h-4 w-4 text-muted-foreground" />
                              <div>
                                <p className="font-medium">{doc.title}</p>
                                <p className="text-xs text-muted-foreground">{doc.file_name}</p>
                                {doc.related_entity_type && doc.related_entity_id && (
                                  <p className="text-xs text-muted-foreground mt-0.5">
                                    Linked to:{' '}
                                    {(() => {
                                      const ref = nameOf(linked, doc.related_entity_type, doc.related_entity_id);
                                      return ref.href
                                        ? <Link to={ref.href} className="font-medium hover:underline">{ref.label}</Link>
                                        : <span className="font-medium">{ref.label}</span>;
                                    })()}
                                  </p>
                                )}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="capitalize">{doc.category}</Badge>
                          </TableCell>
                          <TableCell className="text-sm">{formatSize(doc.file_size_bytes)}</TableCell>
                          <TableCell className="text-sm">{doc.folder || "—"}</TableCell>
                          <TableCell>
                            <DocumentTagsCell documentId={doc.id} tags={doc.tags} />
                          </TableCell>
                          <TableCell className="text-sm">{formatDateTime(doc.created_at, { year: 'numeric', month: 'short', day: 'numeric', hour: undefined, minute: undefined })}</TableCell>
                          <TableCell onClick={(e) => e.stopPropagation()}>
                            <div className="flex gap-1">
                              {isDownloadableDocument(doc.file_url) && (
                                <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => openFile(doc.file_url)} aria-label="Open in new tab" title="Open in new tab">
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={async () => { if (await confirmAction('Delete this document? This cannot be undone.')) deleteDoc.mutate(doc.id); }} aria-label="Delete" title="Delete">
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        <AddDocumentDialog open={addOpen} onOpenChange={setAddOpen} />
      </AdminPageContainer>
    </AdminLayout>
  );
}
