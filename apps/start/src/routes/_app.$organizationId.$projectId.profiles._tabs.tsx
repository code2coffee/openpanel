import { createFileRoute, Outlet, useRouter } from '@tanstack/react-router';
import { PageHeader } from '@/components/page-header';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { usePageTabs } from '@/hooks/use-page-tabs';
import { useTranslation } from '@/i18n';
import { createProjectTitle, PAGE_TITLES } from '@/utils/title';

export const Route = createFileRoute(
  '/_app/$organizationId/$projectId/profiles/_tabs'
)({
  component: Component,
  head: () => {
    return {
      meta: [
        {
          title: createProjectTitle(PAGE_TITLES.PROFILES),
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
    { id: 'identified', label: t('profiles.tabIdentified') },
    { id: 'anonymous', label: t('profiles.tabAnonymous') },
    { id: 'power-users', label: t('profiles.tabPowerUsers') },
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
            ? '未调用 identify 的用户将归类为匿名用户'
            : "If you haven't called identify your profiles will be anonymous"
        }
        title={t('profiles.title')}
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
