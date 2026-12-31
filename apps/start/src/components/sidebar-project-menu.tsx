import type { IServiceDashboards } from '@openpanel/core';
import { useNavigate } from '@tanstack/react-router';
import {
  BellIcon,
  BotIcon,
  Building2Icon,
  ChartLineIcon,
  CogIcon,
  GanttChartIcon,
  Globe2Icon,
  GridIcon,
  LayersIcon,
  LayoutPanelTopIcon,
  SearchIcon,
  SparklesIcon,
  TargetIcon,
  TrendingUpDownIcon,
  UndoDotIcon,
  UserCircleIcon,
  UsersIcon,
  WallpaperIcon,
  WorkflowIcon,
} from 'lucide-react';
import { useEffect } from 'react';
import {
  SidebarIcon,
  SidebarLink,
  SidebarSectionLabel,
  sidebarItemClassName,
} from './sidebar-link';
import { useChatLaunch } from '@/components/chat/chat-launch';
import { ProjectLink } from '@/components/links';
import { useAppParams } from '@/hooks/use-app-params';
import { useTranslation } from '@/i18n';
import { cn } from '@/utils/cn';

interface SidebarProjectMenuProps {
  dashboards: IServiceDashboards;
}

export default function SidebarProjectMenu({
  dashboards,
}: SidebarProjectMenuProps) {
  const { t } = useTranslation();

  return (
    <>
      <SidebarReportLink />
      <SidebarChatButton />
      <SidebarSectionLabel>{t('sidebar.analytics')}</SidebarSectionLabel>
      <SidebarLink
        href={'/'}
        icon={WallpaperIcon}
        label={t('sidebar.overview')}
      />
      <SidebarLink
        href={'/dashboards'}
        icon={LayoutPanelTopIcon}
        label={t('sidebar.dashboards')}
      />
      <SidebarLink
        href={'/insights'}
        icon={TrendingUpDownIcon}
        label={t('sidebar.insights')}
      />
      <SidebarLink
        exact={false}
        href={'/ai'}
        icon={BotIcon}
        label={t('sidebar.ai')}
      />
      <SidebarLink
        href={'/pages'}
        icon={LayersIcon}
        label={t('sidebar.pages')}
      />
      <SidebarLink href={'/seo'} icon={SearchIcon} label={t('sidebar.seo')} />
      <SidebarLink
        href={'/realtime'}
        icon={Globe2Icon}
        label={t('sidebar.realtime')}
      />
      <SidebarLink
        href={'/events'}
        icon={GanttChartIcon}
        label={t('sidebar.events')}
      />
      <SidebarLink
        href={'/sessions'}
        icon={UsersIcon}
        label={t('sidebar.sessions')}
      />
      <SidebarLink
        href={'/profiles'}
        icon={UserCircleIcon}
        label={t('sidebar.profiles')}
      />
      <SidebarLink
        href={'/groups'}
        icon={Building2Icon}
        label={t('sidebar.groups')}
      />
      <SidebarLink
        href={'/cohorts'}
        icon={TargetIcon}
        label={t('sidebar.cohorts')}
      />
      <SidebarSectionLabel>{t('sidebar.manage')}</SidebarSectionLabel>
      <SidebarLink
        exact={false}
        href={'/settings'}
        icon={CogIcon}
        label={t('sidebar.settings')}
      />
      <SidebarLink
        href={'/references'}
        icon={GridIcon}
        label={t('sidebar.references')}
      />
      <SidebarLink
        exact={false}
        href={'/notifications'}
        icon={BellIcon}
        label={t('sidebar.notifications')}
      />
      <SidebarLink
        exact={false}
        href={'/integrations'}
        icon={WorkflowIcon}
        label={t('sidebar.integrations')}
      />
      <SidebarLink
        href={'..'}
        icon={UndoDotIcon}
        label={t('sidebar.backToWorkspace')}
      />
    </>
  );
}

const REPORT_SHORTCUT_KEY = 'i';

function isShortcut(event: KeyboardEvent, key: string) {
  return (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === key;
}

function SidebarKbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="font-mono text-2xs text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
      {children}
    </kbd>
  );
}

function SidebarReportLink() {
  const navigate = useNavigate();
  const { organizationId, projectId } = useAppParams();
  const { t } = useTranslation();

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (!isShortcut(event, REPORT_SHORTCUT_KEY)) {
        return;
      }
      event.preventDefault();
      navigate({
        to: '/$organizationId/$projectId/reports',
        params: { organizationId, projectId },
      });
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [navigate, organizationId, projectId]);

  return (
    <ProjectLink className={sidebarItemClassName} href="/reports">
      <SidebarIcon icon={ChartLineIcon} />
      <div className="flex-1 truncate">{t('sidebar.report')}</div>
      <SidebarKbd>⌘I</SidebarKbd>
    </ProjectLink>
  );
}

function SidebarChatButton() {
  const launchChat = useChatLaunch();
  const { t } = useTranslation();
  return (
    <button
      className={cn(sidebarItemClassName, 'w-full text-left')}
      onClick={() => launchChat()}
      type="button"
    >
      <SidebarIcon icon={SparklesIcon} />
      <div className="flex-1 truncate">{t('sidebar.chat')}</div>
      <SidebarKbd>⌘J</SidebarKbd>
    </button>
  );
}
