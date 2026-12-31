import type { IServiceReference } from '@openpanel/core';
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import type { ColumnDef } from '@tanstack/react-table';
import { PlusIcon } from 'lucide-react';
import { toast } from 'sonner';
import { ColumnCreatedAt } from '@/components/column-created-at';
import { PageContainer } from '@/components/page-container';
import { PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/ui/data-table/data-table';
import {
  createActionColumn,
  createHeaderColumn,
} from '@/components/ui/data-table/data-table-helpers';
import { DataTableToolbar } from '@/components/ui/data-table/data-table-toolbar';
import { useTable } from '@/components/ui/data-table/use-table';
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { useTranslation } from '@/i18n';
import { useTRPC } from '@/integrations/trpc/react';
import { pushModal, showConfirm } from '@/modals';
import { formatDateTime } from '@/utils/date';
import { createProjectTitle, PAGE_TITLES } from '@/utils/title';

export const Route = createFileRoute(
  '/_app/$organizationId/$projectId/references'
)({
  component: Component,
  head: () => {
    return {
      meta: [
        {
          title: createProjectTitle(PAGE_TITLES.REFERENCES),
        },
      ],
    };
  },
});

function useReferenceColumns(): ColumnDef<IServiceReference>[] {
  const { locale, localeMeta, t } = useTranslation();
  const isZh = locale === 'zh-CN';
  return [
    {
      accessorKey: 'title',
      header: createHeaderColumn(isZh ? '标题' : 'Title'),
      cell: ({ row }) => {
        return (
          <div>
            <div className="font-medium">{row.original.title}</div>
            {!!row.original.description && (
              <div className="whitespace-normal break-words text-muted-foreground">
                {row.original.description}
              </div>
            )}
          </div>
        );
      },
      meta: {
        variant: 'text',
        placeholder: t('common.search'),
        label: isZh ? '标题' : 'Title',
      },
    },
    {
      accessorKey: 'date',
      header: createHeaderColumn(isZh ? '发生时间' : 'Occurrence'),
      cell({ row }) {
        const date = row.original.date;
        return formatDateTime(date, localeMeta.intlLocale);
      },
      filterFn: 'isWithinRange',
      sortingFn: 'datetime',
      meta: {
        variant: 'dateRange',
        placeholder: isZh ? '发生时间' : 'Occurrence',
        label: isZh ? '发生时间' : 'Occurrence',
        hidden: true,
      },
    },
    {
      accessorKey: 'createdAt',
      header: createHeaderColumn(t('common.createdAt')),
      size: ColumnCreatedAt.size,
      cell: ({ row }) => {
        const item = row.original;
        return <ColumnCreatedAt>{item.createdAt}</ColumnCreatedAt>;
      },
      filterFn: 'isWithinRange',
      sortingFn: 'datetime',
      meta: {
        variant: 'dateRange',
        placeholder: t('common.createdAt'),
        label: t('common.createdAt'),
      },
    },
    createActionColumn(({ row }) => {
      const trpc = useTRPC();
      const queryClient = useQueryClient();
      const deletion = useMutation(
        trpc.reference.delete.mutationOptions({
          onSuccess() {
            toast.success(isZh ? '参考标记已删除' : 'Reference deleted');
            queryClient.invalidateQueries(trpc.reference.pathFilter());
          },
        })
      );
      const ref = row.original;
      return (
        <>
          <DropdownMenuItem
            onClick={() =>
              pushModal('EditReference', {
                id: ref.id,
                title: ref.title,
                description: ref.description,
                date: ref.date,
              })
            }
          >
            {t('common.edit')}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() =>
              showConfirm({
                title: isZh ? '删除参考标记' : 'Delete reference',
                text: isZh
                  ? '确定要删除此参考标记吗？此操作无法撤销。'
                  : 'Are you sure you want to delete this reference? This action cannot be undone.',
                onConfirm() {
                  deletion.mutate({
                    id: ref.id,
                  });
                },
              })
            }
            variant="destructive"
          >
            {t('common.delete')}
          </DropdownMenuItem>
        </>
      );
    }),
  ];
}

function Component() {
  const { projectId } = Route.useParams();
  const { locale, t } = useTranslation();
  const isZh = locale === 'zh-CN';
  const trpc = useTRPC();
  const query = useQuery(
    trpc.reference.getReferences.queryOptions(
      {
        projectId,
      },
      {
        placeholderData: keepPreviousData,
      }
    )
  );
  const data = query.data ?? [];

  const columns = useReferenceColumns();
  const { table, loading } = useTable({
    name: 'references',
    columns,
    data,
    pageSize: 30,
    loading: query.isLoading,
  });

  return (
    <PageContainer>
      <PageHeader
        className="mb-8"
        description={
          isZh
            ? '参考标记用于记录重要事件，并会显示在你的报表中。'
            : 'References is a good way to keep track of important events. They will show up in your reports.'
        }
        title={t('references.title')}
      />
      <DataTableToolbar table={table}>
        <Button icon={PlusIcon} onClick={() => pushModal('AddReference')}>
          <span className="max-sm:hidden">
            {isZh ? '创建参考标记' : 'Create reference'}
          </span>
          <span className="sm:hidden">{isZh ? '参考' : 'Reference'}</span>
        </Button>
      </DataTableToolbar>
      <DataTable error={query.isError} loading={loading} table={table} />
    </PageContainer>
  );
}
