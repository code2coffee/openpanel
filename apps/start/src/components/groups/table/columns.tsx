import type { IServiceGroup } from '@openpanel/core';
import { Link } from '@tanstack/react-router';
import type { ColumnDef } from '@tanstack/react-table';
import { ColumnCreatedAt } from '@/components/column-created-at';
import { Badge } from '@/components/ui/badge';
import { useAppParams } from '@/hooks/use-app-params';
import { useTranslation } from '@/i18n';

export type IServiceGroupWithStats = IServiceGroup & {
  memberCount: number;
  lastActiveAt: Date | null;
};

export function useGroupColumns(): ColumnDef<IServiceGroupWithStats>[] {
  const { organizationId, projectId } = useAppParams();
  const { locale, t } = useTranslation();
  const isZh = locale === 'zh-CN';

  return [
    {
      accessorKey: 'name',
      header: t('common.name'),
      cell: ({ row }) => {
        const group = row.original;
        return (
          <Link
            className="font-medium hover:underline"
            params={{ organizationId, projectId, groupId: group.id }}
            to="/$organizationId/$projectId/groups/$groupId"
          >
            {group.name}
          </Link>
        );
      },
    },
    {
      accessorKey: 'id',
      header: 'ID',
      cell: ({ row }) => (
        <span className="text-muted-foreground text-xs tabular-nums">
          {row.original.id}
        </span>
      ),
    },
    {
      accessorKey: 'type',
      header: t('common.type'),
      cell: ({ row }) => <Badge variant="outline">{row.original.type}</Badge>,
    },
    {
      accessorKey: 'memberCount',
      header: t('groups.members'),
      cell: ({ row }) => (
        <span className="tabular-nums">{row.original.memberCount}</span>
      ),
    },
    {
      accessorKey: 'lastActiveAt',
      header: isZh ? '最近活跃' : 'Last active',
      size: ColumnCreatedAt.size,
      cell: ({ row }) =>
        row.original.lastActiveAt ? (
          <ColumnCreatedAt>{row.original.lastActiveAt}</ColumnCreatedAt>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      accessorKey: 'createdAt',
      header: t('common.createdAt'),
      size: ColumnCreatedAt.size,
      cell: ({ row }) => (
        <ColumnCreatedAt>{row.original.createdAt}</ColumnCreatedAt>
      ),
    },
  ];
}
