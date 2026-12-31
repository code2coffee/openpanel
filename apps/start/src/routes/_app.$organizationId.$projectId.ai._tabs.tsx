import { createFileRoute, Outlet, useRouter } from '@tanstack/react-router';
import { AiBetaBanner } from '@/components/ai/ai-beta-banner';
import { AiFilters } from '@/components/ai/ai-filters';
import { OverviewInterval } from '@/components/overview/overview-interval';
import { OverviewRange } from '@/components/overview/overview-range';
import { PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { zAiSearch } from '@/hooks/use-ai-filters';
import { usePageTabs } from '@/hooks/use-page-tabs';
import { useTranslation } from '@/i18n';
import { createProjectTitle, PAGE_TITLES } from '@/utils/title';

export const Route = createFileRoute(
  '/_app/$organizationId/$projectId/ai/_tabs'
)({
  component: Component,
  validateSearch: zAiSearch,
  head: () => ({
    meta: [{ title: createProjectTitle(PAGE_TITLES.AI) }],
  }),
});

function Component() {
  const router = useRouter();
  const { projectId } = Route.useParams();
  const { locale, t } = useTranslation();
  const isZh = locale === 'zh-CN';
  const { activeTab, tabs } = usePageTabs([
    { id: 'ai', label: t('ai.tabOverview') },
    { id: 'traces', label: t('ai.tabTraces') },
    { id: 'generations', label: isZh ? '调用记录' : 'Calls' },
  ]);

  const handleTabChange = (tabId: string) => {
    router.navigate({
      from: Route.fullPath,
      to: tabId === 'ai' ? '.' : tabId,
      search: (previous) => previous,
    });
  };

  return (
    <div className="container p-8">
      <PageHeader
        description={
          isZh
            ? '追踪产品的每一次模型调用：成本、Token、延迟与错误，关联背后的用户画像与会话'
            : 'Every model call your product makes: cost, tokens, latency and errors, tied to the profiles and sessions behind them'
        }
        title={
          <span className="row items-center gap-2">
            AI
            <Badge variant="outline">Beta</Badge>
          </span>
        }
      />
      <AiBetaBanner className="mt-4" />
      <div className="col mt-4 gap-3">
        <div className="row flex-wrap items-center gap-2">
          <OverviewRange />
          <OverviewInterval />
        </div>
        <AiFilters projectId={projectId} />
      </div>
      <Tabs
        className="mt-4 mb-6"
        onValueChange={handleTabChange}
        value={activeTab}
      >
        <TabsList>
          {tabs.map((tab) => (
            <TabsTrigger key={tab.id} value={tab.id}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <Outlet />
    </div>
  );
}
