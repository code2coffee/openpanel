import { useInfiniteQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { PageContainer } from '@/components/page-container';
import { PageHeader } from '@/components/page-header';
import { SessionsTable } from '@/components/sessions/table';
import { useSearchQueryState } from '@/hooks/use-search-query-state';
import { useTableFilters } from '@/hooks/use-table-filters';
import { useTranslation } from '@/i18n';
import { useTRPC } from '@/integrations/trpc/react';
import { createProjectTitle, PAGE_TITLES } from '@/utils/title';

export const Route = createFileRoute(
  '/_app/$organizationId/$projectId/sessions'
)({
  component: Component,
  head: () => {
    return {
      meta: [
        {
          title: createProjectTitle(PAGE_TITLES.SESSIONS),
        },
      ],
    };
  },
});

function Component() {
  const { projectId } = Route.useParams();
  const { locale, t } = useTranslation();
  const isZh = locale === 'zh-CN';
  const trpc = useTRPC();
  const { debouncedSearch } = useSearchQueryState();
  const [filters, setFilters] = useTableFilters('f');

  const query = useInfiniteQuery(
    trpc.session.list.infiniteQueryOptions(
      {
        projectId,
        take: 50,
        search: debouncedSearch,
        filters,
      },
      {
        getNextPageParam: (lastPage) => lastPage.meta.next,
      }
    )
  );

  return (
    <PageContainer>
      <PageHeader
        className="mb-8"
        description={
          isZh ? '在此查看所有用户会话记录' : 'Access all your sessions here'
        }
        title={t('sessions.title')}
      />
      <SessionsTable query={query} />
    </PageContainer>
  );
}
