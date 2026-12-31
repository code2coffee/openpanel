import type {
  IChartRange,
  IChartType,
  IInterval,
} from '@openpanel/core/modules/report/report.constants';
import {
  isHourIntervalEnabledByRange,
  isMinuteIntervalEnabledByRange,
} from '@openpanel/core/modules/report/report.constants';
import { differenceInDays } from 'date-fns';
import { ClockIcon } from 'lucide-react';
import { Button, type ButtonProps } from '../ui/button';
import { CommandShortcut } from '../ui/command';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import { useTranslation } from '@/i18n';
import { cn } from '@/utils/cn';

interface ReportIntervalProps {
  className?: string;
  variant?: ButtonProps['variant'];
  size?: ButtonProps['size'];
  interval: IInterval;
  onChange: (range: IInterval) => void;
  chartType: IChartType;
  range: IChartRange;
  startDate?: string | null;
  endDate?: string | null;
}
export function ReportInterval({
  className,
  variant = 'outline',
  size,
  interval,
  onChange,
  chartType,
  range,
  startDate,
  endDate,
}: ReportIntervalProps) {
  const { locale, t } = useTranslation();
  if (
    chartType !== 'linear' &&
    chartType !== 'histogram' &&
    chartType !== 'area' &&
    chartType !== 'metric' &&
    chartType !== 'retention' &&
    chartType !== 'conversion'
  ) {
    return null;
  }

  let isHourIntervalEnabled = isHourIntervalEnabledByRange(range);
  if (startDate && endDate && range === 'custom') {
    isHourIntervalEnabled = differenceInDays(endDate, startDate) <= 4;
  }

  const items = [
    {
      value: 'minute',
      label: t('intervals.minute'),
      disabled: !isMinuteIntervalEnabledByRange(range),
    },
    {
      value: 'hour',
      label: t('intervals.hour'),
      disabled: !isHourIntervalEnabled,
    },
    {
      value: 'day',
      label: t('intervals.day'),
    },
    {
      value: 'week',
      label: t('intervals.week'),
      disabled:
        range === 'today' ||
        range === 'lastHour' ||
        range === 'last24h' ||
        range === '30min' ||
        range === '7d',
    },
    {
      value: 'month',
      label: t('intervals.month'),
      disabled:
        range === 'today' ||
        range === 'lastHour' ||
        range === 'last24h' ||
        range === '30min',
    },
  ];

  const selectedItem = items.find((item) => item.value === interval);
  const intervalLabel = locale === 'zh-CN' ? '粒度' : 'Interval';
  const selectLabel = locale === 'zh-CN' ? '选择时间粒度' : 'Select interval';

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label={`${intervalLabel}: ${selectedItem?.label ?? t('common.none')}`}
          className={cn('justify-start', className)}
          icon={ClockIcon}
          responsive
          size={size}
          variant={variant}
        >
          {selectedItem?.label || intervalLabel}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-56">
        <DropdownMenuLabel className="row items-center justify-between">
          {selectLabel}
          {!!selectedItem && (
            <CommandShortcut>{selectedItem?.label}</CommandShortcut>
          )}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          {items.map((item) => (
            <DropdownMenuItem
              disabled={item.disabled}
              key={item.value}
              onClick={() => onChange(item.value as IInterval)}
            >
              {item.label}
              {item.value === interval && (
                <DropdownMenuShortcut>
                  <ClockIcon className="size-4" />
                </DropdownMenuShortcut>
              )}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
