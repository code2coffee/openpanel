import { NOT_SET_VALUE } from '@openpanel/core/modules/report/report.constants';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { SerieIcon } from '../report-chart/common/serie-icon';
import { Widget, WidgetBody } from '../widget';
import OverviewDetailsButton from './overview-details-button';
import {
  OverviewLineChart,
  OverviewLineChartLoading,
} from './overview-line-chart';
import { OverviewViewToggle, useOverviewView } from './overview-view-toggle';
import { WidgetFooter, WidgetHeadSearchable } from './overview-widget';
import {
  OverviewWidgetTableGeneric,
  OverviewWidgetTableLoading,
} from './overview-widget-table';
import { useOverviewOptions } from './useOverviewOptions';
import { useOverviewWidgetV2 } from './useOverviewWidget';
import { useEventQueryFilters } from '@/hooks/use-event-query-filters';
import { useTranslation } from '@/i18n';
import { useTRPC } from '@/integrations/trpc/react';
import { pushModal } from '@/modals';

interface OverviewTopSourcesProps {
  projectId: string;
  shareId?: string;
}
export default function OverviewTopSources({
  projectId,
  shareId,
}: OverviewTopSourcesProps) {
  const { interval, range, startDate, endDate } = useOverviewOptions();
  const [filters, setFilter] = useEventQueryFilters();
  const [searchQuery, setSearchQuery] = useState('');
  const [view] = useOverviewView();
  const { locale, t } = useTranslation();
  const isZh = locale === 'zh-CN';
  const [widget, setWidget, widgets] = useOverviewWidgetV2('sources', {
    referrer_name: {
      title: isZh ? '主要来源' : 'Top sources',
      btn: isZh ? '来源' : 'Refs',
    },
    referrer: {
      title: isZh ? '来源 URL' : 'Top urls',
      btn: 'URL',
    },
    referrer_type: {
      title: isZh ? '来源类型' : 'Top types',
      btn: isZh ? '类型' : 'Types',
    },
    utm_source: {
      title: 'UTM Source',
      btn: isZh ? 'UTM 来源' : 'Source',
    },
    utm_medium: {
      title: 'UTM Medium',
      btn: isZh ? 'UTM 媒介' : 'Medium',
    },
    utm_campaign: {
      title: 'UTM Campaign',
      btn: isZh ? 'UTM 活动' : 'Campaign',
    },
    utm_term: {
      title: 'UTM Term',
      btn: isZh ? 'UTM 关键词' : 'Term',
    },
    utm_content: {
      title: 'UTM Content',
      btn: isZh ? 'UTM 内容' : 'Content',
    },
  });
  const trpc = useTRPC();

  const query = useQuery(
    trpc.overview.topGeneric.queryOptions({
      projectId,
      shareId,
      range,
      filters,
      column: widget.key,
      startDate,
      endDate,
    })
  );

  const seriesQuery = useQuery(
    trpc.overview.topGenericSeries.queryOptions(
      {
        projectId,
        shareId,
        range,
        filters,
        column: widget.key,
        startDate,
        endDate,
        interval,
      },
      {
        enabled: view === 'chart',
      }
    )
  );

  const filteredData = useMemo(() => {
    const data = query.data ?? [];
    if (!searchQuery.trim()) {
      return data;
    }
    const queryLower = searchQuery.toLowerCase();
    return data.filter((item) => item.name?.toLowerCase().includes(queryLower));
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
          {view === 'chart' ? (
            seriesQuery.isLoading ? (
              <OverviewLineChartLoading />
            ) : seriesQuery.data ? (
              <OverviewLineChart
                data={seriesQuery.data}
                interval={interval}
                range={range}
                searchQuery={searchQuery}
              />
            ) : (
              <OverviewLineChartLoading />
            )
          ) : query.isLoading ? (
            <OverviewWidgetTableLoading />
          ) : (
            <OverviewWidgetTableGeneric
              column={{
                name: t(`overview.columns.${widget.key}`),
                render(item) {
                  return (
                    <div className="row relative min-w-0 items-center gap-2">
                      <SerieIcon name={item.name || NOT_SET_VALUE} />
                      <button
                        className="truncate"
                        onClick={() => {
                          if (widget.key.startsWith('utm_')) {
                            setFilter(
                              `properties.__query.${widget.key}`,
                              item.name
                            );
                          } else {
                            setFilter(widget.key, item.name);
                          }
                        }}
                        type="button"
                      >
                        {(
                          item.name ||
                          (isZh ? '直接访问 / 未设置' : 'Direct / Not set')
                        )
                          .replace(/https?:\/\//, '')
                          .replace('www.', '')}
                      </button>
                    </div>
                  );
                },
              }}
              data={filteredData}
            />
          )}
        </WidgetBody>
        <WidgetFooter>
          <OverviewDetailsButton
            onClick={() =>
              pushModal('OverviewTopGenericModal', {
                projectId,
                shareId,
                column: widget.key,
              })
            }
          />
          <div className="flex-1" />
          <OverviewViewToggle />
        </WidgetFooter>
      </Widget>
    </>
  );
}
