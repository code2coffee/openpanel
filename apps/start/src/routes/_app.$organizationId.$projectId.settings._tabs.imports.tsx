import {
  IMPORT_PROVIDERS,
  type ImportProviderId,
} from '@openpanel/core/modules/import/import.constants';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { formatDistanceToNow } from 'date-fns';
import {
  CheckCircleIcon,
  Download,
  ImportIcon,
  InfoIcon,
  Loader2Icon,
  XCircleIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/empty-state';
import {
  IntegrationCard,
  IntegrationCardFooter,
  IntegrationCardLogoImage,
} from '@/components/integrations/integration-card';
import { Skeleton } from '@/components/skeleton';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tooltiper } from '@/components/ui/tooltip';
import { useAppParams } from '@/hooks/use-app-params';
import { type TranslationKey, useTranslation } from '@/i18n';
import { useTRPC } from '@/integrations/trpc/react';
import { pushModal } from '@/modals';

export const Route = createFileRoute(
  '/_app/$organizationId/$projectId/settings/_tabs/imports'
)({
  component: ImportsSettings,
});

const IMPORT_PROVIDER_DESCRIPTION_KEYS = {
  umami: 'imports.providerDescriptions.umami',
  mixpanel: 'imports.providerDescriptions.mixpanel',
  amplitude: 'imports.providerDescriptions.amplitude',
} as const satisfies Record<ImportProviderId, TranslationKey>;

function getImportProviderDescription(
  provider: (typeof IMPORT_PROVIDERS)[number],
  t: (key: TranslationKey) => string
) {
  const key = (
    IMPORT_PROVIDER_DESCRIPTION_KEYS as Record<
      string,
      TranslationKey | undefined
    >
  )[provider.id];
  return key ? t(key) : provider.description;
}

function ImportsSettings() {
  const { projectId } = useAppParams();
  const { locale, localeMeta, t } = useTranslation();
  const isZh = locale === 'zh-CN';
  const trpc = useTRPC();
  const queryClient = useQueryClient();

  const statusLabels: Record<string, string> = isZh
    ? {
        pending: '待处理',
        processing: '处理中',
        completed: '已完成',
        failed: '失败',
      }
    : {};

  const importsQuery = useQuery(
    trpc.import.list.queryOptions(
      { projectId },
      {
        refetchInterval: 5000,
      }
    )
  );
  const imports = importsQuery.data ?? [];

  const deleteImport = useMutation(
    trpc.import.delete.mutationOptions({
      onSuccess: () => {
        toast.success(isZh ? '导入任务已删除' : 'Import deleted', {
          description: isZh
            ? '该导入任务已成功删除。'
            : 'The import has been successfully deleted.',
        });
        queryClient.invalidateQueries(trpc.import.list.pathFilter());
      },
    })
  );

  const retryImport = useMutation(
    trpc.import.retry.mutationOptions({
      onSuccess: () => {
        toast.success(isZh ? '已重新加入队列' : 'Import retried', {
          description: isZh
            ? '该导入任务已重新排队等待处理。'
            : 'The import has been queued for processing again.',
        });
        queryClient.invalidateQueries(trpc.import.list.pathFilter());
      },
    })
  );

  const handleProviderSelect = (
    provider: (typeof IMPORT_PROVIDERS)[number]
  ) => {
    pushModal('AddImport', {
      provider: provider.id,
      name: provider.name,
      types: provider.types,
    });
  };

  const getStatusBadge = (status: string, errorMessage: string | null) => {
    const variants: Record<string, any> = {
      pending: 'secondary',
      processing: 'default',
      completed: 'success',
      failed: 'destructive',
    };
    const icons: Record<string, React.ReactNode> = {
      pending: <Loader2Icon className="h-4 w-4 animate-spin" />,
      processing: <Loader2Icon className="h-4 w-4 animate-spin" />,
      completed: <CheckCircleIcon className="h-4 w-4" />,
      failed: <XCircleIcon className="h-4 w-4" />,
    };

    if (status === 'failed') {
      return (
        <Tooltiper
          content={errorMessage}
          tooltipClassName="max-w-xs break-words"
        >
          <Badge className="capitalize" variant={variants[status] || 'default'}>
            {icons[status] || null}
            {statusLabels[status] ?? status}
          </Badge>
        </Tooltiper>
      );
    }

    return (
      <Badge className="capitalize" variant={variants[status] || 'default'}>
        {icons[status] || null}
        {statusLabels[status] ?? status}
      </Badge>
    );
  };

  return (
    <div className="space-y-8">
      <div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {IMPORT_PROVIDERS.map((provider) => (
            <IntegrationCard
              description={getImportProviderDescription(provider, t)}
              icon={
                <IntegrationCardLogoImage
                  backgroundColor={provider.backgroundColor}
                  className="p-4"
                  src={provider.logo}
                />
              }
              key={provider.id}
              name={provider.name}
            >
              <IntegrationCardFooter className="row justify-end">
                <Button
                  onClick={() => handleProviderSelect(provider)}
                  variant="ghost"
                >
                  <Download className="mr-2 h-4 w-4" />
                  {isZh ? '导入数据' : 'Import Data'}
                </Button>
              </IntegrationCardFooter>
            </IntegrationCard>
          ))}
        </div>
      </div>

      <div>
        <h3 className="mb-4 font-medium text-lg">
          {isZh ? '导入记录' : 'Import History'}
        </h3>

        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{isZh ? '数据源' : 'Provider'}</TableHead>
                <TableHead>{t('common.createdAt')}</TableHead>
                <TableHead>{t('common.status')}</TableHead>
                <TableHead>{isZh ? '进度' : 'Progress'}</TableHead>
                <TableHead>{isZh ? '配置' : 'Config'}</TableHead>
                <TableHead className="text-right">
                  {t('common.actions')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {!importsQuery.isLoading && imports.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6}>
                    <EmptyState
                      description={
                        isZh
                          ? '从其他分析工具导入的数据任务及进度会显示在此处。'
                          : 'Imports from other analytics tools show up here with their progress.'
                      }
                      icon={ImportIcon}
                      title={isZh ? '暂无导入记录' : 'No imports yet'}
                      variant="inline"
                    />
                  </TableCell>
                </TableRow>
              )}
              {importsQuery.isLoading &&
                [1, 2, 3, 4].map((index) => (
                  <TableRow key={index}>
                    <TableCell>
                      <Skeleton className="h-4 w-3/5" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-3/5" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-3/5" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-3/5" />
                    </TableCell>
                    <TableCell>
                      <Skeleton className="h-4 w-3/5" />
                    </TableCell>
                    <TableCell className="row justify-end text-right">
                      <Skeleton className="h-4 w-3/5" />
                    </TableCell>
                  </TableRow>
                ))}
              {imports.map((imp) => (
                <TableRow key={imp.id}>
                  <TableCell className="font-medium capitalize">
                    <div className="row items-center gap-2">
                      <div>{imp.config.provider}</div>
                      <Badge className="uppercase" variant="outline">
                        {imp.config.type}
                      </Badge>
                    </div>
                  </TableCell>
                  <TableCell>
                    {formatDistanceToNow(new Date(imp.createdAt), {
                      addSuffix: true,
                      locale: localeMeta.dateFnsLocale,
                    })}
                  </TableCell>
                  <TableCell>
                    <div className="space-y-1">
                      {getStatusBadge(imp.status, imp.errorMessage)}
                      {imp.statusMessage && (
                        <div className="truncate text-muted-foreground text-xs">
                          {imp.statusMessage}
                        </div>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    {imp.totalEvents > 0 ? (
                      <div className="space-y-1 tabular-nums">
                        <div className="text-sm">
                          {imp.processedEvents.toLocaleString(
                            localeMeta.intlLocale
                          )}
                          {' / '}
                          <Tooltiper
                            content={
                              isZh
                                ? '预估事件总数，具体数值可能因数据源不同而存在偏差。'
                                : 'Estimated number of events. Can be inaccurate depending on the provider.'
                            }
                            tooltipClassName="max-w-xs"
                          >
                            {imp.totalEvents.toLocaleString(
                              localeMeta.intlLocale
                            )}{' '}
                            <InfoIcon className="relative -top-px inline-block h-4 w-4" />
                          </Tooltiper>
                        </div>
                        {imp.status === 'processing' && (
                          <div className="h-1.5 w-full rounded-full bg-secondary">
                            <div
                              className="h-1.5 rounded-full bg-primary transition-all"
                              style={{
                                width: `${Math.min(Math.round((imp.processedEvents / imp.totalEvents) * 100), 100)}%`,
                              }}
                            />
                          </div>
                        )}
                      </div>
                    ) : imp.totalEvents === -1 ? (
                      <div className="text-sm tabular-nums">
                        {imp.processedEvents.toLocaleString(
                          localeMeta.intlLocale
                        )}
                        {' / '}
                        {t('common.na')}
                      </div>
                    ) : (
                      '-'
                    )}
                  </TableCell>

                  <TableCell>
                    <Tooltiper
                      content={
                        <pre className="whitespace-pre-wrap break-words text-xs tabular-nums">
                          {JSON.stringify(imp.config, null, 2)}
                        </pre>
                      }
                      tooltipClassName="max-w-xs"
                    >
                      <Badge>{isZh ? '配置' : 'Config'}</Badge>
                    </Tooltiper>
                  </TableCell>
                  <TableCell className="space-x-2 text-right">
                    {imp.status === 'failed' && (
                      <Button
                        onClick={() => retryImport.mutate({ id: imp.id })}
                        size="sm"
                        variant="outline"
                      >
                        {t('common.retry')}
                      </Button>
                    )}
                    <Button
                      onClick={() => deleteImport.mutate({ id: imp.id })}
                      size="sm"
                      variant="ghost"
                    >
                      {t('common.delete')}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
