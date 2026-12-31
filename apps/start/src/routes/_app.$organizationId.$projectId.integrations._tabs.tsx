import { createFileRoute, Outlet, useRouter } from '@tanstack/react-router';
import { PageHeader } from '@/components/page-header';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { usePageTabs } from '@/hooks/use-page-tabs';
import { useTranslation } from '@/i18n';
import { createProjectTitle, PAGE_TITLES } from '@/utils/title';

export const Route = createFileRoute(
  '/_app/$organizationId/$projectId/integrations/_tabs'
)({
  component: Component,
  head: () => {
    return {
      meta: [
        {
          title: createProjectTitle(PAGE_TITLES.INTEGRATIONS),
        },
      ],
    };
  },
});

function Component() {
  const router = useRouter();
  const { locale, t } = useTranslation();
  const isZh = locale === 'zh-CN';

  const { activeTab, tabs } = usePageTabs([
    { id: 'installed', label: t('integrations.tabInstalled') },
    { id: 'available', label: t('integrations.tabAvailable') },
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
          isZh ? '在此管理项目的外部集成' : 'Manage your integrations here'
        }
        title={t('integrations.title')}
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
