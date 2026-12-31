import { createFileRoute, Outlet, useRouter } from '@tanstack/react-router';
import FullPageLoadingState from '@/components/full-page-loading-state';
import { PageContainer } from '@/components/page-container';
import { PageHeader } from '@/components/page-header';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { usePageTabs } from '@/hooks/use-page-tabs';
import { useTranslation } from '@/i18n';

export const Route = createFileRoute('/_app/$organizationId/account/_tabs')({
  component: Component,
  pendingComponent: FullPageLoadingState,
});

function Component() {
  const router = useRouter();
  const { organizationId } = Route.useParams();
  const { locale, t } = useTranslation();
  const isZh = locale === 'zh-CN';
  const { activeTab, tabs } = usePageTabs([
    { id: 'account', label: t('account.profile') },
    {
      id: 'email-preferences',
      label: isZh ? '邮件偏好' : 'Email preferences',
    },
    { id: 'two-factor', label: isZh ? '双重验证' : 'Two-factor auth' },
  ]);

  const handleTabChange = (tabId: string) => {
    if (tabId === 'account') {
      router.navigate({
        to: '/$organizationId/account',
        params: { organizationId },
      });
      return;
    }
    router.navigate({
      from: Route.fullPath,
      to: tabId,
    });
  };

  return (
    <PageContainer>
      <PageHeader title={isZh ? '你的账号' : 'Your account'} />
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
    </PageContainer>
  );
}
