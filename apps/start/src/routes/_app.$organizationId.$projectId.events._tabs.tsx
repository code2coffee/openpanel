import { createFileRoute, Outlet, useRouter } from '@tanstack/react-router';
import { PageHeader } from '@/components/page-header';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useRangePageContext } from '@/hooks/use-page-context-helpers';
import { usePageTabs } from '@/hooks/use-page-tabs';
import { useTranslation } from '@/i18n';
import { createProjectTitle, PAGE_TITLES } from '@/utils/title';

export const Route = createFileRoute(
  '/_app/$organizationId/$projectId/events/_tabs'
)({
  component: Component,
  head: () => {
    return {
      meta: [
        {
          title: createProjectTitle(PAGE_TITLES.EVENTS),
        },
      ],
    };
  },
});

function Component() {
  const router = useRouter();
  const { locale, t } = useTranslation();
  const isZh = locale === 'zh-CN';
  useRangePageContext('events');

  const { activeTab, tabs } = usePageTabs([
    { id: 'events', label: t('events.tabEvents') },
    { id: 'conversions', label: t('events.tabConversions') },
    { id: 'stats', label: t('events.tabStats') },
  ]);

  const handleTabChange = (tabId: string) => {
    router.navigate({
      from: Route.fullPath,
      to: tabId,
    });
  };

  return (
    <div className="container p-8">
      <PageHeader
        description={
          isZh
            ? '分页浏览事件明细、转化指标与整体统计'
            : 'Paginate through your events, conversions and overall stats'
        }
        title={t('events.title')}
      />

      <Tabs
        className="mt-2 mb-8"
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
