import {
  createFileRoute,
  Outlet,
  useLocation,
  useRouter,
} from '@tanstack/react-router';
import FullPageLoadingState from '@/components/full-page-loading-state';
import { PageHeader } from '@/components/page-header';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTranslation } from '@/i18n';
import { createProjectTitle, PAGE_TITLES } from '@/utils/title';

export const Route = createFileRoute(
  '/_app/$organizationId/$projectId/settings/_tabs'
)({
  component: ProjectDashboard,
  head: () => {
    return {
      meta: [
        {
          title: createProjectTitle(PAGE_TITLES.SETTINGS),
        },
      ],
    };
  },
  loader: async ({ context, params }) => {
    const { trpc, queryClient } = context;
    await queryClient.prefetchQuery(
      trpc.project.getProjectWithClients.queryOptions({
        projectId: params.projectId,
      })
    );
  },
  pendingComponent: FullPageLoadingState,
});

function ProjectDashboard() {
  const router = useRouter();
  const location = useLocation();
  const { t } = useTranslation();
  const tab = location.pathname.split('/').pop();

  const settingsTabs = [
    { id: 'details', label: t('language.projectTabs.details') },
    { id: 'events', label: t('language.projectTabs.events') },
    { id: 'clients', label: t('language.projectTabs.clients') },
    { id: 'tracking', label: t('language.projectTabs.tracking') },
    { id: 'mcp', label: t('language.projectTabs.mcp') },
    { id: 'widgets', label: t('language.projectTabs.widgets') },
    { id: 'imports', label: t('language.projectTabs.imports') },
    { id: 'gsc', label: t('language.projectTabs.gsc') },
    { id: 'ai', label: t('language.projectTabs.ai') },
  ];

  const handleTabChange = (tabId: string) => {
    router.navigate({
      from: Route.fullPath,
      to: `/$organizationId/$projectId/settings/${tabId}`,
    });
  };

  return (
    <div className="container p-8">
      <PageHeader
        description={t('language.projectSettingsDescription')}
        title={t('language.projectSettingsTitle')}
      />

      <Tabs className="mt-2 mb-8" onValueChange={handleTabChange} value={tab}>
        <TabsList>
          {settingsTabs.map((tab) => (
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
