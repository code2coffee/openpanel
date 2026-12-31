import { round } from '@openpanel/shared';
import { isNil } from 'ramda';
import { LOCALE_CONFIG, type Locale, useI18n } from '@/i18n';

export function fancyMinutes(time: number, locale: Locale = 'en') {
  // Round before splitting, or 239.9s reads as "3m 60s".
  const totalSeconds = Math.round(time);
  const minutes = Math.floor(totalSeconds / 60);
  const isZh = locale === 'zh-CN';
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    return isZh
      ? `${hours}小时 ${remainingMinutes}分`
      : `${hours}h ${remainingMinutes}m`;
  }
  const seconds = totalSeconds - minutes * 60;
  if (minutes === 0) {
    return isZh ? `${seconds}秒` : `${seconds}s`;
  }
  return isZh ? `${minutes}分 ${seconds}秒` : `${minutes}m ${seconds}s`;
}

export const formatNumber =
  (locale: string) => (value: number | null | undefined) => {
    if (isNil(value)) {
      return locale.startsWith('zh') ? '暂无' : 'N/A';
    }
    return new Intl.NumberFormat(locale).format(value);
  };

export const shortNumber =
  (locale: string) => (value: number | null | undefined) => {
    if (isNil(value)) {
      return locale.startsWith('zh') ? '暂无' : 'N/A';
    }
    return new Intl.NumberFormat(locale, {
      notation: 'compact',
    }).format(value);
  };

export const formatCurrency =
  (locale: string) =>
  (
    amount: number,
    options?: {
      currency?: string;
      short?: boolean;
    }
  ) => {
    const short = options?.short ?? false;
    const currency = options?.currency ?? 'USD';
    if (short) {
      // Use compact notation for short format (e.g., "73K $")
      const formatter = new Intl.NumberFormat(locale, {
        notation: 'compact',
        minimumFractionDigits: 0,
        maximumFractionDigits: 1,
      });
      const formatted = formatter.format(amount);
      // Get currency symbol
      const currencyFormatter = new Intl.NumberFormat(locale, {
        style: 'currency',
        currency,
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      });
      const parts = currencyFormatter.formatToParts(0);
      const symbol =
        parts.find((part) => part.type === 'currency')?.value || '$';
      return `${formatted} ${symbol}`;
    }
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 1,
    }).format(amount);
  };

export function useNumber() {
  const { locale, localeMeta, t } = useI18n();
  const intlLocale = localeMeta.intlLocale ?? LOCALE_CONFIG.en.intlLocale;
  const format = formatNumber(intlLocale);
  const short = shortNumber(intlLocale);
  const currency = formatCurrency(intlLocale);
  const na = t('common.na');

  return {
    currency,
    format,
    short,
    shortWithUnit: (value: number | null | undefined, unit?: string | null) => {
      if (isNil(value)) {
        return na;
      }
      if (unit === 'min') {
        return fancyMinutes(value, locale);
      }
      return `${short(value)}${unit ? ` ${unit}` : ''}`;
    },
    formatWithUnit: (
      value: number | null | undefined,
      unit?: string | null
    ) => {
      if (isNil(value)) {
        return na;
      }
      if (unit === 'min') {
        return fancyMinutes(value, locale);
      }
      if (unit === '%') {
        return `${format(round(value * 100, 1))}${unit ? ` ${unit}` : ''}`;
      }
      return `${format(value)}${unit ? ` ${unit}` : ''}`;
    },
  };
}
