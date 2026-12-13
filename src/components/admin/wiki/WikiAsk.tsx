import { AskTab } from '@/components/admin/side-panel/AskTab';

/** The wiki page's Ask tab — FlowPilot reads the page in FlowChat (see AskTab). */
export function WikiAsk({ slug, title }: { slug: string; title: string }) {
  return (
    <AskTab
      subject={`the wiki page "${title}" (slug ${slug})`}
      intro="Ask FlowPilot about this page. Your question opens in FlowChat, where it reads the page alongside the rest of the wiki."
      suggestions={[
        'Summarise this page in three points',
        'What is missing or out of date here?',
        'Which other pages say something different?',
      ]}
    />
  );
}
