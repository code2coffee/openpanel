import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { format } from 'date-fns';
import {
  CopyIcon,
  DownloadIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  TrashIcon,
  UsersIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardActions, CardActionsItem } from '@/components/card';
import { EmptyState } from '@/components/empty-state';
import FullPageLoadingState from '@/components/full-page-loading-state';
import { ProjectLink } from '@/components/links';
import { PageContainer } from '@/components/page-container';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { handleError, useTRPC } from '@/integrations/trpc/react';
import { pushModal, showConfirm } from '@/modals';
import { cn } from '@/utils/cn';
import { cohortMembersToCSV, downloadCSV } from '@/utils/csv-download';
import { createProjectTitle, PAGE_TITLES } from '@/utils/title';

export const Route = createFileRoute(
  '/_app/$organizationId/$projectId/cohorts'
)({
  component: Component,
  head: () => ({
    meta: [{ title: createProjectTitle(PAGE_TITLES.COHORTS) }],
  }),
  async loader({ context, params }) {
    await context.queryClient.prefetchQuery(
      context.trpc.cohort.list.queryOptions({
        projectId: params.projectId,
        includeCount: true,
      })
    );
  },
  pendingComponent: FullPageLoadingState,
});

function Component() {
  const { projectId } = Route.useParams();
  const { locale, t } = useTranslation();
  const isZh = locale === 'zh-CN';
  const trpc = useTRPC();
  const query = useQuery(
    trpc.cohort.list.queryOptions({
      projectId,
      includeCount: true,
    })
  );
  const cohorts = query.data ?? [];

  const deletion = useMutation(
    trpc.cohort.delete.mutationOptions({
      onError: handleError,
      onSuccess() {
        query.refetch();
        toast('Success', { description: 'Cohort deleted.' });
      },
    })
  );

  const duplication = useMutation(
    trpc.cohort.duplicate.mutationOptions({
      onError: handleError,
      onSuccess(cohort) {
        query.refetch();
        toast('Success', { description: `Created "${cohort.name}".` });
      },
    })
  );

  const refresh = useMutation(
    trpc.cohort.refresh.mutationOptions({
      onError: handleError,
      onSuccess() {
        query.refetch();
        toast('Success', { description: 'Cohort refresh queued.' });
      },
    })
  );

  const queryClient = useQueryClient();

  async function handleDownload(cohortId: string, cohortName: string) {
    try {
      const result = await queryClient.fetchQuery(
        trpc.cohort.exportProfiles.queryOptions({ cohortId })
      );
      const csv = cohortMembersToCSV(result.profileIds);
      downloadCSV(csv, `${cohortName}-members.csv`);
    } catch {
      toast.error('Failed to download cohort members');
    }
  }

  return (
    <PageContainer>
      <PageHeader
        actions={
          <Button icon={PlusIcon} onClick={() => pushModal('AddCohort')}>
            <span className="max-sm:hidden">
              {isZh ? '创建分群' : 'Create cohort'}
            </span>
            <span className="sm:hidden">{isZh ? '分群' : 'Cohort'}</span>
          </Button>
        }
        className="mb-8"
        description={
          isZh
            ? '基于事件与属性创建并管理用户分群'
            : 'Create and manage user segments based on events and properties'
        }
        title={t('cohorts.title')}
      />
      {cohorts.length === 0 ? (
        <EmptyState
          description={
            isZh
              ? '按行为或属性对用户分组，然后在任意报表或漏斗中按该分群筛选。'
              : 'Group people by what they did or who they are, then filter any report or funnel by that group.'
          }
          icon={UsersIcon}
          title={t('cohorts.emptyTitle')}
        >
          <Button icon={PlusIcon} onClick={() => pushModal('AddCohort')}>
            {isZh ? '创建分群' : 'Create cohort'}
          </Button>
        </EmptyState>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
          {cohorts.map((cohort) => {
            const count =
              'currentCount' in cohort
                ? cohort.currentCount
                : cohort.profileCount;
            const displayCount = count ?? 0;
            return (
              <Card hover key={cohort.id}>
                <ProjectLink
                  className="flex flex-col p-4 outline-none"
                  params={{ cohortId: cohort.id }}
                  to="/cohorts/$cohortId"
                >
                  <div className="col gap-2">
                    <div className="font-medium">{cohort.name}</div>
                    {cohort.description && (
                      <div className="line-clamp-2 text-muted-foreground text-sm">
                        {cohort.description}
                      </div>
                    )}
                    <div className="mt-2 flex items-center gap-4 text-muted-foreground text-sm">
                      <div className="flex items-center gap-1">
                        <UsersIcon size={14} />
                        <span>
                          {displayCount.toLocaleString()}{' '}
                          {isZh
                            ? '位成员'
                            : displayCount === 1
                              ? 'member'
                              : 'members'}
                        </span>
                      </div>
                      {cohort.lastComputedAt && (
                        <div className={cn('text-xs')}>
                          {isZh ? '更新于 ' : 'Updated '}
                          {format(cohort.lastComputedAt, 'MMM d, HH:mm')}
                        </div>
                      )}
                    </div>
                    {cohort.isStatic && (
                      <div className="mt-1 inline-flex w-fit rounded bg-blue-100 px-2 py-0.5 text-blue-700 text-xs">
                        {isZh ? '静态' : 'Static'}
                      </div>
                    )}
                  </div>
                </ProjectLink>

                <CardActions>
                  <CardActionsItem asChild className="w-full">
                    <button
                      onClick={() => handleDownload(cohort.id, cohort.name)}
                      type="button"
                    >
                      <DownloadIcon size={16} />
                      {t('common.download')}
                    </button>
                  </CardActionsItem>
                  {!cohort.isStatic && (
                    <CardActionsItem asChild className="w-full">
                      <button
                        onClick={() => {
                          refresh.mutate({ cohortId: cohort.id });
                        }}
                        type="button"
                      >
                        <RefreshCwIcon size={16} />
                        {t('common.refresh')}
                      </button>
                    </CardActionsItem>
                  )}
                  <CardActionsItem asChild className="w-full">
                    <button
                      onClick={() => {
                        pushModal('EditCohort', {
                          id: cohort.id,
                          name: cohort.name,
                          description: cohort.description,
                          definition: cohort.definition as never,
                          isStatic: cohort.isStatic,
                        });
                      }}
                      type="button"
                    >
                      <PencilIcon size={16} />
                      {t('common.edit')}
                    </button>
                  </CardActionsItem>
                  <CardActionsItem asChild className="w-full">
                    <button
                      disabled={duplication.isPending}
                      onClick={() => duplication.mutate({ id: cohort.id })}
                      type="button"
                    >
                      <CopyIcon size={16} />
                      {isZh ? '复制' : 'Duplicate'}
                    </button>
                  </CardActionsItem>
                  <CardActionsItem asChild className="w-full text-destructive">
                    <button
                      onClick={() => {
                        showConfirm({
                          title: isZh ? '删除分群' : 'Delete cohort',
                          text: isZh
                            ? '确定要删除此分群吗？此操作无法撤销。'
                            : 'Are you sure you want to delete this cohort? This action cannot be undone.',
                          onConfirm: () => deletion.mutate({ id: cohort.id }),
                        });
                      }}
                      type="button"
                    >
                      <TrashIcon size={16} />
                      {t('common.delete')}
                    </button>
                  </CardActionsItem>
                </CardActions>
              </Card>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}
