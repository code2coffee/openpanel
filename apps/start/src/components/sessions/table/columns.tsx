import type { IServiceSession } from '@openpanel/core';
import type { ColumnDef } from '@tanstack/react-table';
import { Video } from 'lucide-react';
import { ColumnCreatedAt } from '@/components/column-created-at';
import { ProjectLink } from '@/components/links';
import { ProfileAvatar } from '@/components/profiles/profile-avatar';
import { SerieIcon } from '@/components/report-chart/common/serie-icon';
import { fancyMinutes, useNumber } from '@/hooks/use-numer-formatter';
import { useTranslation } from '@/i18n';
import { getProfileName } from '@/utils/getters';

const MS_PER_SECOND = 1000;

export function useColumns() {
  const number = useNumber();
  const { locale, t } = useTranslation();
  const isZh = locale === 'zh-CN';
  const columns: ColumnDef<IServiceSession>[] = [
    {
      accessorKey: 'createdAt',
      header: isZh ? '开始时间' : 'Started',
      size: ColumnCreatedAt.size,
      cell: ({ row }) => {
        const item = row.original;
        return <ColumnCreatedAt>{item.createdAt}</ColumnCreatedAt>;
      },
    },
    {
      accessorKey: 'id',
      header: isZh ? '会话 ID' : 'Session ID',
      size: 120,
      cell: ({ row }) => {
        const session = row.original;
        return (
          <div className="row items-center gap-2">
            <ProjectLink
              className="font-medium"
              params={{ sessionId: session.id }}
              title={session.id}
              to="/sessions/$sessionId"
            >
              {session.id.slice(0, 8)}...
            </ProjectLink>
            {session.hasReplay && (
              <ProjectLink
                aria-label={isZh ? '查看回放' : 'View replay'}
                className="text-muted-foreground hover:text-foreground"
                hash="replay"
                params={{ sessionId: session.id }}
                title={isZh ? '查看回放' : 'View replay'}
                to="/sessions/$sessionId"
              >
                <Video className="size-4" />
              </ProjectLink>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: 'profileId',
      header: t('events.profile'),
      size: 150,
      cell: ({ row }) => {
        const session = row.original;
        if (session.profile) {
          return (
            <ProjectLink
              className="row items-center gap-2 font-medium hover:underline"
              params={{ profileId: session.profile.id }}
              to="/profiles/$profileId"
            >
              <ProfileAvatar size="sm" {...session.profile} />
              {getProfileName(session.profile)}
            </ProjectLink>
          );
        }
        return (
          <ProjectLink
            className="font-medium tabular-nums"
            params={{ profileId: session.profileId }}
            to="/profiles/$profileId"
          >
            {session.profileId}
          </ProjectLink>
        );
      },
    },
    {
      accessorKey: 'entryPath',
      header: t('sessions.entryPage'),
      size: 200,
      cell: ({ row }) => {
        const session = row.original;
        return (
          <div className="min-w-0">
            <span className="tabular-nums">{session.entryPath || '/'}</span>
          </div>
        );
      },
    },
    {
      accessorKey: 'exitPath',
      header: t('sessions.exitPage'),
      size: 200,
      cell: ({ row }) => {
        const session = row.original;
        return (
          <div className="min-w-0">
            <span className="tabular-nums">
              {session.exitPath || session.entryPath || '/'}
            </span>
          </div>
        );
      },
    },
    {
      accessorKey: 'duration',
      header: t('sessions.duration'),
      size: 100,
      cell: ({ row }) => {
        const session = row.original;
        return (
          <div className="font-medium">
            {fancyMinutes(session.duration / MS_PER_SECOND, locale)}
          </div>
        );
      },
    },
    {
      accessorKey: 'isBounce',
      header: isZh ? '跳出' : 'Bounce',
      size: 80,
      cell: ({ row }) => {
        const session = row.original;
        return (
          <div className="text-center">
            {session.isBounce ? (
              <span className="text-orange-600">{t('common.yes')}</span>
            ) : (
              <span className="text-green-600">{t('common.no')}</span>
            )}
          </div>
        );
      },
    },
    {
      accessorKey: 'referrerName',
      header: t('events.referrer'),
      size: 150,
      cell: ({ row }) => {
        const session = row.original;
        const ref =
          session.referrerName ||
          session.referrer ||
          (isZh ? '直接访问' : 'Direct');
        return (
          <div className="flex min-w-0 items-center gap-2">
            <SerieIcon name={ref} />
            <span className="truncate">{ref}</span>
          </div>
        );
      },
    },
    {
      accessorKey: 'country',
      header: t('events.location'),
      size: 150,
      cell: ({ row }) => {
        const session = row.original;
        return (
          <div className="flex min-w-0 items-center gap-2">
            <SerieIcon name={session.country} />
            <span className="truncate">{session.city || session.country}</span>
          </div>
        );
      },
    },
    {
      accessorKey: 'os',
      header: 'OS',
      size: 120,
      cell: ({ row }) => {
        const session = row.original;
        return (
          <div className="flex min-w-0 items-center gap-2">
            <SerieIcon name={session.os} />
            <span className="truncate">{session.os}</span>
          </div>
        );
      },
    },
    {
      accessorKey: 'browser',
      header: t('events.browser'),
      size: 120,
      cell: ({ row }) => {
        const session = row.original;
        return (
          <div className="flex min-w-0 items-center gap-2">
            <SerieIcon name={session.browser} />
            <span className="truncate">{session.browser}</span>
          </div>
        );
      },
    },
    {
      accessorKey: 'device',
      header: t('events.device'),
      size: 150,
      cell: ({ row }) => {
        const session = row.original;
        let deviceInfo =
          session.brand || session.model
            ? [session.brand, session.model].filter(Boolean).join(' / ')
            : session.device;
        if (deviceInfo === 'K') {
          deviceInfo = session.device;
        }
        return (
          <div className="flex min-w-0 items-center gap-2">
            <SerieIcon name={session.device} />
            <span className="truncate">{deviceInfo}</span>
          </div>
        );
      },
    },
    {
      accessorKey: 'screenViewCount',
      header: isZh ? '浏览量' : 'Page views',
      size: 100,
      cell: ({ row }) => {
        const session = row.original;
        return (
          <div className="text-center font-medium">
            {session.screenViewCount}
          </div>
        );
      },
    },
    {
      accessorKey: 'eventCount',
      header: t('sessions.events'),
      size: 90,
      cell: ({ row }) => {
        const session = row.original;
        return (
          <div className="text-center font-medium">{session.eventCount}</div>
        );
      },
    },
    {
      accessorKey: 'revenue',
      header: isZh ? '收入' : 'Revenue',
      size: 100,
      cell: ({ row }) => {
        const session = row.original;
        return session.revenue > 0 ? (
          <div className="font-medium text-green-600">
            {number.currency(session.revenue / 100)}
          </div>
        ) : (
          <div className="text-muted-foreground">-</div>
        );
      },
    },
    {
      accessorKey: 'deviceId',
      header: isZh ? '设备 ID' : 'Device ID',
      size: 120,
    },
    {
      accessorKey: 'groups',
      header: t('groups.title'),
      size: 200,
      cell: ({ row }) => {
        const { groups } = row.original;
        if (!groups?.length) {
          return null;
        }
        return (
          <div className="flex flex-wrap gap-1">
            {groups.map((g) => (
              <span
                className="rounded bg-muted px-1.5 py-0.5 text-xs tabular-nums"
                key={g}
              >
                {g}
              </span>
            ))}
          </div>
        );
      },
    },
  ];

  return columns;
}
