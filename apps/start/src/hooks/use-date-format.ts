import type { FormatStyleName } from 'javascript-time-ago';
import { useI18n } from '@/i18n';
import {
  formatDate,
  formatDateTime,
  formatTime,
  formatTimeAgoOrDateTime,
  timeAgo,
} from '@/utils/date';

export function useDateFormat() {
  const { localeMeta } = useI18n();
  const intlLocale = localeMeta.intlLocale;

  return {
    intlLocale,
    dateFnsLocale: localeMeta.dateFnsLocale,
    formatDate: (date: Date) => formatDate(date, intlLocale),
    formatDateTime: (date: Date) => formatDateTime(date, intlLocale),
    formatTime: (date: Date) => formatTime(date, intlLocale),
    timeAgo: (date: Date, style?: FormatStyleName) =>
      timeAgo(date, style, intlLocale),
    formatTimeAgoOrDateTime: (date: Date) =>
      formatTimeAgoOrDateTime(date, intlLocale),
  };
}
