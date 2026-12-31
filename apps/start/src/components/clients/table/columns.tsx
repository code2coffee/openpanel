import { DropdownMenuSeparator } from '@radix-ui/react-dropdown-menu';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { toast } from 'sonner';
import { ColumnCreatedAt } from '@/components/column-created-at';
import CopyInput from '@/components/forms/copy-input';
import { createActionColumn } from '@/components/ui/data-table/data-table-helpers';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { useTranslation } from '@/i18n';
import { handleError, useTRPC } from '@/integrations/trpc/react';
import { pushModal, showConfirm } from '@/modals';
import type { RouterOutputs } from '@/trpc/client';
import { clipboard } from '@/utils/clipboard';

export function useColumns() {
  const { locale, t } = useTranslation();
  const isZh = locale === 'zh-CN';
  const columns: ColumnDef<RouterOutputs['client']['list'][number]>[] = [
    {
      accessorKey: 'name',
      header: t('common.name'),
      cell: ({ row }) => {
        return <div className="font-medium">{row.original.name}</div>;
      },
    },
    {
      accessorKey: 'id',
      header: 'Client ID',
      cell: ({ row }) => <CopyInput label={null} value={row.original.id} />,
    },
    {
      accessorKey: 'createdAt',
      header: t('common.createdAt'),
      size: ColumnCreatedAt.size,
      cell: ({ row }) => {
        const item = row.original;
        return <ColumnCreatedAt>{item.createdAt}</ColumnCreatedAt>;
      },
    },
    createActionColumn(({ row }) => {
      const client = row.original;
      const trpc = useTRPC();
      const queryClient = useQueryClient();
      const deletion = useMutation(
        trpc.client.remove.mutationOptions({
          onSuccess() {
            toast(isZh ? '操作成功' : 'Success', {
              description: isZh
                ? '客户端已吊销，后续请求将被拒绝。'
                : 'Client revoked, incoming requests will be rejected.',
            });
            queryClient.invalidateQueries(trpc.client.list.pathFilter());
          },
          onError: handleError,
        })
      );
      return (
        <>
          <DropdownMenuItem onClick={() => clipboard(client.id)}>
            {isZh ? '复制 Client ID' : 'Copy client ID'}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              pushModal('EditClient', client);
            }}
          >
            {t('common.edit')}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => {
              showConfirm({
                title: isZh ? '吊销客户端' : 'Revoke client',
                text: isZh
                  ? '确定要吊销此客户端吗？此操作无法撤销。'
                  : 'Are you sure you want to revoke this client? This action cannot be undone.',
                onConfirm() {
                  deletion.mutate({
                    id: client.id,
                  });
                },
              });
            }}
            variant="destructive"
          >
            {isZh ? '吊销' : 'Revoke'}
          </DropdownMenuItem>
        </>
      );
    }),
  ];

  return columns;
}
