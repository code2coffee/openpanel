import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { formatDistanceToNow } from 'date-fns';
import { CheckCircleIcon, Loader2Icon, XCircleIcon } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Skeleton } from '@/components/skeleton';
import { Badge } from '@/components/ui/badge';
import { Button, LinkButton } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAppParams } from '@/hooks/use-app-params';
import { useTranslation } from '@/i18n';
import { useTRPC } from '@/integrations/trpc/react';

export const Route = createFileRoute(
  '/_app/$organizationId/$projectId/settings/_tabs/gsc'
)({
  component: GscSettings,
});

const GSC_SELF_HOSTING_DOCS_URL =
  'https://openpanel.dev/docs/self-hosting/google-search-console';

function GscSettings() {
  const { projectId } = useAppParams();
  const { locale, localeMeta, t } = useTranslation();
  const isZh = locale === 'zh-CN';
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const [selectedSite, setSelectedSite] = useState('');

  const statusLabels: Record<string, string> = isZh
    ? {
        pending: '待处理',
        running: '运行中',
        completed: '已完成',
        failed: '失败',
        success: '成功',
        error: '错误',
        token_expired: '授权已过期',
      }
    : {};

  const providersQuery = useQuery(trpc.auth.providers.queryOptions());

  const connectionQuery = useQuery(
    trpc.gsc.getConnection.queryOptions(
      { projectId },
      { refetchInterval: 5000 }
    )
  );

  const sitesQuery = useQuery(
    trpc.gsc.getSites.queryOptions(
      { projectId },
      { enabled: !!connectionQuery.data && !connectionQuery.data.siteUrl }
    )
  );

  const initiateOAuth = useMutation(
    trpc.gsc.initiateOAuth.mutationOptions({
      onSuccess: (data) => {
        window.location.href = data.url;
      },
      onError: () => {
        toast.error(
          isZh
            ? '发起 Google Search Console 连接失败'
            : 'Failed to initiate Google Search Console connection'
        );
      },
    })
  );

  const selectSite = useMutation(
    trpc.gsc.selectSite.mutationOptions({
      onSuccess: () => {
        toast.success(isZh ? '站点已连接' : 'Site connected', {
          description: isZh
            ? '已开始回填近 6 个月的数据。'
            : 'Backfill of 6 months of data has started.',
        });
        queryClient.invalidateQueries(trpc.gsc.getConnection.pathFilter());
      },
      onError: () => {
        toast.error(isZh ? '选择站点失败' : 'Failed to select site');
      },
    })
  );

  const disconnect = useMutation(
    trpc.gsc.disconnect.mutationOptions({
      onSuccess: () => {
        toast.success(
          isZh
            ? '已断开 Google Search Console 连接'
            : 'Disconnected from Google Search Console'
        );
        queryClient.invalidateQueries(trpc.gsc.getConnection.pathFilter());
      },
      onError: () => {
        toast.error(isZh ? '断开连接失败' : 'Failed to disconnect');
      },
    })
  );

  const connection = connectionQuery.data;
  const isGscConfigured = providersQuery.data?.gsc ?? false;

  if (connectionQuery.isLoading || providersQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  // The API has no Google OAuth client / GSC redirect URI configured.
  // Existing connections are still shown below so data keeps working even if
  // an operator removes the env vars later.
  if (!(connection || isGscConfigured)) {
    return (
      <div className="space-y-6">
        <div>
          <h3 className="font-medium text-lg">Google Search Console</h3>
          <p className="mt-1 text-muted-foreground text-sm">
            {isZh
              ? '连接你的 Google Search Console 站点以导入搜索表现数据。'
              : 'Connect your Google Search Console property to import search performance data.'}
          </p>
        </div>
        <div className="flex flex-col gap-4 rounded-lg border p-6">
          <p className="text-muted-foreground text-sm">
            {isZh
              ? '当前实例尚未配置 Google Search Console。请由实例运维人员创建 Google OAuth 客户端并添加到 API 和 worker 环境变量中，详情请参阅配置指南。'
              : 'Google Search Console is not configured on this instance. Whoever operates it needs to create a Google OAuth client and add it to the API and worker environment. The setup guide has the details.'}
          </p>
          <LinkButton
            className="w-fit"
            href={GSC_SELF_HOSTING_DOCS_URL}
            rel="noopener"
            target="_blank"
            variant="outline"
          >
            {isZh ? '阅读配置指南' : 'Read the setup guide'}
          </LinkButton>
        </div>
      </div>
    );
  }

  // Not connected at all
  if (!connection) {
    return (
      <div className="space-y-6">
        <div>
          <h3 className="font-medium text-lg">Google Search Console</h3>
          <p className="mt-1 text-muted-foreground text-sm">
            {isZh
              ? '连接你的 Google Search Console 站点以导入搜索表现数据。'
              : 'Connect your Google Search Console property to import search performance data.'}
          </p>
        </div>
        <div className="flex flex-col gap-4 rounded-lg border p-6">
          <p className="text-muted-foreground text-sm">
            {isZh
              ? '你将被重定向至 Google 进行授权，仅请求 Search Console 数据的只读权限。'
              : 'You will be redirected to Google to authorize access. Only read-only access to Search Console data is requested.'}
          </p>
          <Button
            className="w-fit"
            disabled={initiateOAuth.isPending}
            onClick={() => initiateOAuth.mutate({ projectId })}
          >
            {initiateOAuth.isPending && (
              <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
            )}
            {t('seo.connectGsc')}
          </Button>
        </div>
      </div>
    );
  }

  // Connected but no site selected yet
  if (!connection.siteUrl) {
    const sites = sitesQuery.data ?? [];
    return (
      <div className="space-y-6">
        <div>
          <h3 className="font-medium text-lg">
            {isZh ? '选择站点资源' : 'Select a property'}
          </h3>
          <p className="mt-1 text-muted-foreground text-sm">
            {isZh
              ? '选择要连接到当前项目的 Google Search Console 站点资源。'
              : 'Choose which Google Search Console property to connect to this project.'}
          </p>
        </div>
        <div className="space-y-4 rounded-lg border p-6">
          {sitesQuery.isLoading ? (
            <Skeleton className="h-10 w-full" />
          ) : sites.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              {isZh
                ? '此 Google 账号下未找到 Search Console 站点资源。'
                : 'No Search Console properties found for this Google account.'}
            </p>
          ) : (
            <>
              <Select onValueChange={setSelectedSite} value={selectedSite}>
                <SelectTrigger>
                  <SelectValue
                    placeholder={
                      isZh ? '请选择站点资源...' : 'Select a property...'
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  {sites.map((site) => (
                    <SelectItem key={site.siteUrl} value={site.siteUrl}>
                      {site.siteUrl}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                disabled={!selectedSite || selectSite.isPending}
                onClick={() =>
                  selectSite.mutate({ projectId, siteUrl: selectedSite })
                }
              >
                {selectSite.isPending && (
                  <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
                )}
                {isZh ? '连接站点' : 'Connect property'}
              </Button>
            </>
          )}
        </div>
        <Button
          onClick={() => disconnect.mutate({ projectId })}
          size="sm"
          variant="ghost"
        >
          {t('common.cancel')}
        </Button>
      </div>
    );
  }

  // Token expired — show reconnect prompt
  if (connection.lastSyncStatus === 'token_expired') {
    return (
      <div className="space-y-6">
        <div>
          <h3 className="font-medium text-lg">Google Search Console</h3>
          <p className="mt-1 text-muted-foreground text-sm">
            {isZh
              ? '已连接到 Google Search Console。'
              : 'Connected to Google Search Console.'}
          </p>
        </div>
        <div className="flex flex-col gap-4 rounded-lg border border-destructive/50 bg-destructive/5 p-6">
          <div className="flex items-center gap-2 text-destructive">
            <XCircleIcon className="h-4 w-4" />
            <span className="font-medium text-sm">
              {isZh ? '授权已过期' : 'Authorization expired'}
            </span>
          </div>
          <p className="text-muted-foreground text-sm">
            {isZh
              ? '你的 Google Search Console 授权已过期或被撤销，请重新连接以继续同步数据。'
              : 'Your Google Search Console authorization has expired or been revoked. Please reconnect to continue syncing data.'}
          </p>
          {connection.lastSyncError && (
            <p className="break-words text-muted-foreground text-xs tabular-nums">
              {connection.lastSyncError}
            </p>
          )}
          <Button
            className="w-fit"
            disabled={initiateOAuth.isPending}
            onClick={() => initiateOAuth.mutate({ projectId })}
          >
            {initiateOAuth.isPending && (
              <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
            )}
            {isZh
              ? '重新连接 Google Search Console'
              : 'Reconnect Google Search Console'}
          </Button>
        </div>
        <Button
          disabled={disconnect.isPending}
          onClick={() => disconnect.mutate({ projectId })}
          size="sm"
          variant="ghost"
        >
          {disconnect.isPending && (
            <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
          )}
          {t('integrations.disconnect')}
        </Button>
      </div>
    );
  }

  // Fully connected
  const syncStatusIcon =
    connection.lastSyncStatus === 'success' ? (
      <CheckCircleIcon className="h-4 w-4" />
    ) : connection.lastSyncStatus === 'error' ? (
      <XCircleIcon className="h-4 w-4" />
    ) : null;

  const syncStatusVariant =
    connection.lastSyncStatus === 'success'
      ? 'success'
      : connection.lastSyncStatus === 'error'
        ? 'destructive'
        : 'secondary';

  return (
    <div className="space-y-6">
      <div>
        <h3 className="font-medium text-lg">Google Search Console</h3>
        <p className="mt-1 text-muted-foreground text-sm">
          {isZh
            ? '已连接到 Google Search Console。'
            : 'Connected to Google Search Console.'}
        </p>
      </div>

      <div className="divide-y rounded-lg border">
        <div className="flex items-center justify-between p-4">
          <div className="font-medium text-sm">
            {isZh ? '站点资源' : 'Property'}
          </div>
          <div className="text-muted-foreground text-sm tabular-nums">
            {connection.siteUrl}
          </div>
        </div>

        {connection.backfillStatus && (
          <div className="flex items-center justify-between p-4">
            <div className="font-medium text-sm">
              {isZh ? '历史回填' : 'Backfill'}
            </div>
            <Badge
              className="capitalize"
              variant={
                connection.backfillStatus === 'completed'
                  ? 'success'
                  : connection.backfillStatus === 'failed'
                    ? 'destructive'
                    : connection.backfillStatus === 'running'
                      ? 'default'
                      : 'secondary'
              }
            >
              {connection.backfillStatus === 'running' && (
                <Loader2Icon className="mr-1 h-3 w-3 animate-spin" />
              )}
              {statusLabels[connection.backfillStatus] ??
                connection.backfillStatus}
            </Badge>
          </div>
        )}

        {connection.lastSyncedAt && (
          <div className="flex items-center justify-between p-4">
            <div className="font-medium text-sm">
              {isZh ? '上次同步' : 'Last synced'}
            </div>
            <div className="flex items-center gap-2">
              {connection.lastSyncStatus && (
                <Badge
                  className="capitalize"
                  variant={syncStatusVariant as any}
                >
                  {syncStatusIcon}
                  {statusLabels[connection.lastSyncStatus] ??
                    connection.lastSyncStatus}
                </Badge>
              )}
              <span className="text-muted-foreground text-sm">
                {formatDistanceToNow(new Date(connection.lastSyncedAt), {
                  addSuffix: true,
                  locale: localeMeta.dateFnsLocale,
                })}
              </span>
            </div>
          </div>
        )}

        {connection.lastSyncError && (
          <div className="p-4">
            <div className="font-medium text-destructive text-sm">
              {isZh ? '最近错误' : 'Last error'}
            </div>
            <div className="mt-1 break-words text-muted-foreground text-sm tabular-nums">
              {connection.lastSyncError}
            </div>
          </div>
        )}
      </div>

      <Button
        disabled={disconnect.isPending}
        onClick={() => disconnect.mutate({ projectId })}
        size="sm"
        variant="destructive"
      >
        {disconnect.isPending && (
          <Loader2Icon className="mr-2 h-4 w-4 animate-spin" />
        )}
        {t('integrations.disconnect')}
      </Button>
    </div>
  );
}
