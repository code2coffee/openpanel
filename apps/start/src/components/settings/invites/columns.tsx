import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef, Row } from '@tanstack/react-table';
import { toast } from 'sonner';
import { ColumnCreatedAt } from '@/components/column-created-at';
import { Badge } from '@/components/ui/badge';
import { createActionColumn } from '@/components/ui/data-table/data-table-helpers';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { useTranslation } from '@/i18n';
import { useTRPC } from '@/integrations/trpc/react';
import type { RouterOutputs } from '@/trpc/client';
import { clipboard } from '@/utils/clipboard';

export function useColumns(): ColumnDef<
  RouterOutputs['organization']['invitations'][number]
>[] {
  const { locale, t } = useTranslation();
  const isZh = locale === 'zh-CN';
  return [
    {
      accessorKey: 'id',
    },
    {
      accessorKey: 'email',
      header: t('account.email'),
      cell: ({ row }) => (
        <div className="font-medium">{row.original.email}</div>
      ),
      meta: {
        label: t('account.email'),
        placeholder: isZh ? '搜索邮箱' : 'Search email',
        variant: 'text',
      },
    },
    {
      accessorKey: 'role',
      header: isZh ? '角色' : 'Role',
      meta: {
        label: isZh ? '角色' : 'Role',
      },
    },
    {
      accessorKey: 'createdAt',
      header: t('common.createdAt'),
      size: ColumnCreatedAt.size,
      cell: ({ row }) => {
        const item = row.original;
        return <ColumnCreatedAt>{item.createdAt}</ColumnCreatedAt>;
      },
      meta: {
        label: t('common.createdAt'),
      },
    },
    {
      accessorKey: 'projectAccess',
      header: t('settings.tabs.access'),
      cell: ({ row }) => {
        return <AccessCell row={row} />;
      },
      meta: {
        label: t('settings.tabs.access'),
      },
    },
    createActionColumn(({ row }) => {
      const trpc = useTRPC();
      const queryClient = useQueryClient();
      const revoke = useMutation(
        trpc.organization.revokeInvite.mutationOptions({
          onSuccess() {
            toast.success(
              isZh
                ? `已撤销发送给 ${row.original.email} 的邀请`
                : `Invite for ${row.original.email} revoked`
            );
            queryClient.invalidateQueries(
              trpc.organization.invitations.queryFilter({
                organizationId: row.original.organizationId,
              })
            );
          },
          onError() {
            toast.error(
              isZh
                ? `撤销发送给 ${row.original.email} 的邀请失败`
                : `Failed to revoke invite for ${row.original.email}`
            );
          },
        })
      );

      return (
        <>
          <DropdownMenuItem
            onClick={() => {
              clipboard(
                `${window.location.origin}/onboarding?inviteId=${row.original.id}`
              );
            }}
          >
            {isZh ? '复制邀请链接' : 'Copy invite link'}
          </DropdownMenuItem>
          <DropdownMenuItem
            className="text-destructive"
            onClick={() => {
              revoke.mutate({ inviteId: row.original.id });
            }}
          >
            {isZh ? '撤销邀请' : 'Revoke invite'}
          </DropdownMenuItem>
        </>
      );
    }),
  ];
}

function AccessCell({
  row,
}: {
  row: Row<RouterOutputs['organization']['invitations'][number]>;
}) {
  const trpc = useTRPC();
  const { locale, t } = useTranslation();
  const isZh = locale === 'zh-CN';
  const projectsQuery = useQuery(
    trpc.project.list.queryOptions({
      organizationId: row.original.organizationId,
    })
  );
  const projects = projectsQuery.data ?? [];
  const access = row.original.projectAccess ?? [];

  if (row.original.projectScope === 'all') {
    return (
      <Badge variant={'secondary'}>{t('projectSelector.allProjects')}</Badge>
    );
  }
  if (access.length === 0) {
    return (
      <Badge variant={'secondary'}>{isZh ? '无项目' : 'No projects'}</Badge>
    );
  }

  return (
    <>
      {access.map((grant) => {
        const project = projects.find((p) => p.id === grant.projectId);
        if (!project) {
          return (
            <Badge className="mr-1" key={grant.projectId}>
              {t('common.unknown')}
            </Badge>
          );
        }
        return (
          <Badge className="mr-1" color="blue" key={grant.projectId}>
            {project.name}
            {grant.level === 'read' ? (isZh ? '（只读）' : ' (read-only)') : ''}
          </Badge>
        );
      })}
    </>
  );
}
