import { createFileRoute, Outlet, useRouter } from '@tanstack/react-router';
import { PageHeader } from '@/components/page-header';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { usePageTabs } from '@/hooks/use-page-tabs';
import { useTranslation } from '@/i18n';
import { createProjectTitle, PAGE_TITLES } from '@/utils/title';

export const Route = createFileRoute(
  '/_app/$organizationId/$projectId/notifications/_tabs'
)({
  component: Component,
  head: () => {
    return {
      meta: [
        {
          title: createProjectTitle(PAGE_TITLES.NOTIFICATIONS),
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
    { id: 'notifications', label: t('notifications.tabNotifications') },
    { id: 'rules', label: t('notifications.tabRules') },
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
            ? '查看通知记录并管理通知触发规则'
            : 'See notifications and manage your rules when to get notifications'
        }
        title={t('notifications.title')}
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
