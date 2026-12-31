import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { Building2Icon } from 'lucide-react';
import { EmptyState } from '@/components/empty-state';
import FullPageLoadingState from '@/components/full-page-loading-state';
import EditOrganization from '@/components/organization/edit-organization';
import { PageHeader } from '@/components/page-header';
import DeleteOrganization from '@/components/settings/delete-organization';
import { useTranslation } from '@/i18n';
import { useTRPC } from '@/integrations/trpc/react';
import { createOrganizationTitle, PAGE_TITLES } from '@/utils/title';

export const Route = createFileRoute('/_app/$organizationId/settings')({
  component: Component,
  head: () => {
    return {
      meta: [
        {
          title: createOrganizationTitle(PAGE_TITLES.SETTINGS),
        },
      ],
    };
  },
});

function Component() {
  const { organizationId } = Route.useParams();
  const trpc = useTRPC();
  const { t } = useTranslation();
  const { data: organization, isLoading } = useQuery(
    trpc.organization.get.queryOptions({
      organizationId,
    })
  );

  if (isLoading) {
    return <FullPageLoadingState />;
  }

  if (!organization) {
    return (
      <EmptyState
        description={t('language.workspaceNotFoundDescription')}
        icon={Building2Icon}
        title={t('language.workspaceNotFoundTitle')}
        variant="page"
      />
    );
  }

  return (
    <div className="container p-8">
      <PageHeader
        className="mb-8"
        description={t('language.workspaceSettingsDescription')}
        title={t('language.workspaceSettingsTitle')}
      />

      <EditOrganization organization={organization} />

      <div className="mt-8">
        <DeleteOrganization organization={organization} />
      </div>
    </div>
  );
}
