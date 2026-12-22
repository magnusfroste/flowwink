import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { ReadingColumn } from '@/components/admin/side-panel/ReadingColumn';
import { ReportBody } from '@/components/admin/reports/ReportBody';
import { useReports, useReportVersions } from '@/hooks/useReports';
import { usePlatformFormat } from '@/hooks/usePlatformFormat';

/**
 * A report opened as a page of its own (/admin/reports/:slug/page): the
 * whole window, no sidebar or panels — what an agent published as a page,
 * read as one. Behind every admin gate (AdminLayout bare: sign-in, second
 * factor, staff, role matrix, module), and the reports themselves are read
 * through RLS as on the reports page. An HTML report stays in its sandboxed
 * frame (ReportBody): its scripts never run as the reader.
 */
export default function ReportFullPage() {
  return (
    <AdminLayout bare>
      <ReportPageBody />
    </AdminLayout>
  );
}

function ReportPageBody() {
  const { slug } = useParams<{ slug: string }>();
  const { formatDateTime } = usePlatformFormat();
  const { data: reports = [], isLoading } = useReports(true);
  const report = reports.find((r) => r.slug === slug) ?? null;
  const { data: versions = [], isLoading: versionsLoading } = useReportVersions(report?.id);
  const version = report ? versions.find((v) => v.version === report.current_version) ?? versions[0] : undefined;
  const back = `/admin/reports/${slug ?? ''}`;

  return (
    <>
      {/* One quiet line: the way back, what it is, when. */}
      <header className="flex h-10 shrink-0 items-center gap-3 border-b border-border/60 px-4 text-[13px] text-muted-foreground">
        <Link to={back} className="inline-flex items-center gap-1 hover:text-foreground">
          <ArrowLeft className="h-3.5 w-3.5" /> Reports
        </Link>
        {report && <span className="truncate font-medium text-foreground">{report.title}</span>}
        {version && <span className="hidden sm:inline">{version.published_by} · {formatDateTime(version.created_at)} · Version {version.version}</span>}
      </header>
      <div className="min-h-0 flex-1">
        {isLoading || versionsLoading ? (
          <div className="flex h-full items-center justify-center"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
        ) : !report || !version ? (
          <p className="p-8 text-sm text-muted-foreground">No report <code>{slug}</code> that your role may read.</p>
        ) : version.format === 'html' ? (
          // The platform's document width, centred, the full height of the window.
          <ReadingColumn width="document" className="h-full">
            <ReportBody format="html" content={version.content} layout="fill" />
          </ReadingColumn>
        ) : (
          <div className="h-full overflow-auto px-6 py-10">
            {/* The reader's text size (chosen in the reports page's ··· menu) applies here too. */}
            <ReadingColumn width="document">
              <article>
                <h1 className="mb-8 font-serif text-3xl leading-tight">{report.title}</h1>
                <ReportBody format="markdown" content={version.content} />
              </article>
            </ReadingColumn>
          </div>
        )}
      </div>
    </>
  );
}
