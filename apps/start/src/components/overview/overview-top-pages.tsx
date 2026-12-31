import { useQuery } from '@tanstack/react-query';
import { Globe2Icon } from 'lucide-react';
import { parseAsBoolean, useQueryState } from 'nuqs';
import { useMemo, useState } from 'react';
import { Button } from '../ui/button';
import { Widget, WidgetBody } from '../widget';
import OverviewDetailsButton from './overview-details-button';
import { WidgetFooter, WidgetHeadSearchable } from './overview-widget';
import {
  OverviewWidgetTableEntries,
  OverviewWidgetTableLoading,
  OverviewWidgetTablePages,
} from './overview-widget-table';
import { useOverviewOptions } from './useOverviewOptions';
import { useOverviewWidgetV2 } from './useOverviewWidget';
import { useEventQueryFilters } from '@/hooks/use-event-query-filters';
import { useTranslation } from '@/i18n';
import { useTRPC } from '@/integrations/trpc/react';
import { pushModal } from '@/modals';

interface OverviewTopPagesProps {
  projectId: string;
  shareId?: string;
}

export default function OverviewTopPages({
  projectId,
  shareId,
}: OverviewTopPagesProps) {
  const { interval, range, startDate, endDate } = useOverviewOptions();
  const [filters] = useEventQueryFilters();
  const [domain, setDomain] = useQueryState('d', parseAsBoolean);
  const [searchQuery, setSearchQuery] = useState('');
  const { locale } = useTranslation();
  const isZh = locale === 'zh-CN';
  const [widget, setWidget, widgets] = useOverviewWidgetV2('pages', {
    page: {
      title: isZh ? '热门页面' : 'Top pages',
      btn: isZh ? '页面' : 'Pages',
    },
    entry: {
      title: isZh ? '入口页面' : 'Entry Pages',
      btn: isZh ? '入口' : 'Entries',
      meta: {
        columns: {
          sessions: isZh ? '入口数' : 'Entries',
        },
      },
    },
    exit: {
      title: isZh ? '退出页面' : 'Exit Pages',
      btn: isZh ? '退出' : 'Exits',
      meta: {
        columns: {
          sessions: isZh ? '退出数' : 'Exits',
        },
      },
    },
  });
  const trpc = useTRPC();

  const query = useQuery(
    trpc.overview.topPages.queryOptions({
      projectId,
      shareId,
      filters,
      startDate,
      endDate,
      mode: widget.key,
      range,
    })
  );

  const filteredData = useMemo(() => {
    const data = query.data ?? [];
    if (!searchQuery.trim()) {
      return data;
    }
    const queryLower = searchQuery.toLowerCase();
    return data.filter(
      (item) =>
        item.path.toLowerCase().includes(queryLower) ||
        item.origin.toLowerCase().includes(queryLower)
    );
  }, [query.data, searchQuery]);

  const tabs = widgets.map((w) => ({
    key: w.key,
    label: w.btn,
  }));

  return (
    <>
      <Widget className="col-span-6 md:col-span-3">
        <WidgetHeadSearchable
          activeTab={widget.key}
          className="border-b-0 pb-2"
          onSearchChange={setSearchQuery}
          onTabChange={setWidget}
          searchPlaceholder={
            isZh ? `搜索${widget.btn}` : `Search ${widget.btn.toLowerCase()}`
          }
          searchValue={searchQuery}
          tabs={tabs}
        />
        <WidgetBody className="p-0">
          {query.isLoading ? (
            <OverviewWidgetTableLoading />
          ) : (
            <>
              {widget.meta?.columns.sessions ? (
                <OverviewWidgetTableEntries
                  data={filteredData}
                  lastColumnName={widget.meta.columns.sessions}
                  showDomain={!!domain}
                />
              ) : (
                <OverviewWidgetTablePages
                  data={filteredData}
                  showDomain={!!domain}
                />
              )}
            </>
          )}
        </WidgetBody>
        <WidgetFooter>
          <OverviewDetailsButton
            onClick={() =>
              pushModal('OverviewTopPagesModal', { projectId, shareId })
            }
          />
          <div className="flex-1" />
          <Button
            icon={Globe2Icon}
            onClick={() => {
              setDomain((p) => !p);
            }}
            variant={'ghost'}
          >
            {domain
              ? isZh
                ? '隐藏域名'
                : 'Hide domain'
              : isZh
                ? '显示域名'
                : 'Show domain'}
          </Button>
        </WidgetFooter>
      </Widget>
    </>
  );
}
