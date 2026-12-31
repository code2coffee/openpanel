import { differenceInHours, isSameDay } from 'date-fns';
import type { FormatStyleName } from 'javascript-time-ago';
import TimeAgo from 'javascript-time-ago';
import en from 'javascript-time-ago/locale/en';
import zh from 'javascript-time-ago/locale/zh';

export function dateDifferanceInDays(date1: Date, date2: Date) {
  const diffTime = Math.abs(date2.getTime() - date1.getTime());
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

/**
 * Pinned, deliberately. `navigator.language` differs between the server (the
 * MACHINE locale, since node defines `navigator` too) and the browser, so the
 * two renders disagreed and React discarded the tree: `21:35:55` against
 * `9:35:55 PM`, and Swedish month names in an English UI.
 *
 * Callers that want the active dashboard language pass the locale from
 * `useI18n()` / `useDateFormat()`.
 */
export function getLocale() {
  return 'en-US';
}

export function formatDate(date: Date, locale = getLocale()) {
  if (locale.startsWith('zh')) {
    return new Intl.DateTimeFormat(locale, {
      month: 'numeric',
      day: 'numeric',
    }).format(date);
  }
  const day = date.getDate();
  const month = new Intl.DateTimeFormat(locale, { month: 'short' })
    .format(date)
    .replace('.', '')
    .toLowerCase();

  return `${day} ${month}`;
}

export function formatDateTime(date: Date, locale = getLocale()) {
  const datePart = formatDate(date, locale);
  const timePart = new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    year:
      date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric',
  }).format(date);

  return locale.startsWith('zh')
    ? `${datePart} ${timePart}`
    : `${datePart}, ${timePart}`;
}

export function formatTime(date: Date, locale = getLocale()) {
  return new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hour12: locale.startsWith('zh') ? false : undefined,
  }).format(date);
}

TimeAgo.addDefaultLocale(en);
TimeAgo.addLocale(zh);
const timeAgoByLocale = new Map<string, TimeAgo>([
  ['en-US', new TimeAgo('en-US')],
  ['zh', new TimeAgo('zh')],
  ['zh-CN', new TimeAgo('zh')],
]);

function getTimeAgo(locale: string) {
  const normalized = locale.startsWith('zh') ? 'zh' : 'en-US';
  return timeAgoByLocale.get(normalized) ?? timeAgoByLocale.get('en-US')!;
}

export function timeAgo(
  date: Date,
  style?: FormatStyleName,
  locale = getLocale()
) {
  return getTimeAgo(locale).format(new Date(date), style);
}

export function formatTimeAgoOrDateTime(date: Date, locale = getLocale()) {
  if (Math.abs(differenceInHours(date, new Date())) < 3) {
    return timeAgo(date, undefined, locale);
  }

  return isSameDay(date, new Date())
    ? formatTime(date, locale)
    : formatDateTime(date, locale);
}

export function utc(date: string) {
  if (date.match(/^\d{4}-\d{2}-\d{2}\s\d{2}:\d{2}:\d{2}.\d{3}$/)) {
    return new Date(`${date}Z`);
  }
  return new Date(date).toISOString();
}
