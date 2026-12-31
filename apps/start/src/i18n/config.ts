import type { Locale as DateFnsLocale } from 'date-fns';
import { enUS, zhCN } from 'date-fns/locale';
import { z } from 'zod';

export const SUPPORTED_LOCALES = ['en', 'zh-CN'] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];

/** Personal preference stored per account: follow inherited default or override it. */
export const LOCALE_PREFERENCES = ['default', ...SUPPORTED_LOCALES] as const;
export type LocalePreference = (typeof LOCALE_PREFERENCES)[number];

export type InheritedLocaleSource = 'project' | 'workspace' | 'system';

export const DEFAULT_LOCALE: Locale = 'en';
export const DEFAULT_LOCALE_PREFERENCE: LocalePreference = 'default';
export const LOCALE_COOKIE_KEY = 'ui-locale' as const;
export const LOCALE_MAP_COOKIE_KEY = 'ui-locale-map' as const;
const MAX_STORED_USER_PREFERENCES = 20;

export const LocaleSchema = z.enum(SUPPORTED_LOCALES).catch(DEFAULT_LOCALE);
export const LocalePreferenceSchema = z
  .enum(LOCALE_PREFERENCES)
  .catch(DEFAULT_LOCALE_PREFERENCE);

export interface LocaleMeta {
  /** Native display name shown in the language menu. */
  label: string;
  /** Compact tag shown next to the language label. */
  shortLabel: string;
  /** Value for `Intl.NumberFormat` and `Intl.DateTimeFormat`. */
  intlLocale: string;
  /** Value for `Intl.DateTimeFormat` when 24-hour compact dates are used. */
  dateLocale: string;
  /** Value for `javascript-time-ago`. */
  timeAgoLocale: string;
  /** Locale object for `date-fns` and `react-day-picker`. */
  dateFnsLocale: DateFnsLocale;
  /** HTML `lang` attribute. */
  htmlLang: string;
}

export const LOCALE_CONFIG: Record<Locale, LocaleMeta> = {
  en: {
    label: 'English',
    shortLabel: 'EN',
    intlLocale: 'en-US',
    dateLocale: 'en-GB',
    timeAgoLocale: 'en-US',
    dateFnsLocale: enUS,
    htmlLang: 'en',
  },
  'zh-CN': {
    label: '简体中文',
    shortLabel: '中',
    intlLocale: 'zh-CN',
    dateLocale: 'zh-CN',
    timeAgoLocale: 'zh',
    dateFnsLocale: zhCN,
    htmlLang: 'zh-CN',
  },
};

export function isSupportedLocale(value: unknown): value is Locale {
  return (
    typeof value === 'string' &&
    (SUPPORTED_LOCALES as readonly string[]).includes(value)
  );
}

export function resolveLocale(value: unknown): Locale {
  return LocaleSchema.parse(value);
}

export function resolveLocalePreference(value: unknown): LocalePreference {
  // Backwards compatibility with earlier `workspace` cookie value.
  if (value === 'workspace') {
    return 'default';
  }
  return LocalePreferenceSchema.parse(value);
}

export function resolveOptionalLocale(value: unknown): Locale | null {
  return isSupportedLocale(value) ? value : null;
}

export function parseLocalePreferenceMap(
  raw: unknown
): Record<string, LocalePreference> {
  if (typeof raw !== 'string' || !raw.trim()) {
    return {};
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const result: Record<string, LocalePreference> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (key && isSupportedLocale(value)) {
        result[key] = value;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function serializeLocalePreferenceMap(
  map: Record<string, LocalePreference>,
  maxEntries = MAX_STORED_USER_PREFERENCES
): string {
  const entries = Object.entries(map).filter(
    ([key, value]) => key && value !== 'default'
  );
  const trimmed =
    entries.length > maxEntries
      ? entries.slice(entries.length - maxEntries)
      : entries;
  return JSON.stringify(Object.fromEntries(trimmed));
}

export function getUserLocalePreference({
  userId,
  localeMapRaw,
  legacyPreference,
}: {
  userId?: string | null;
  localeMapRaw?: unknown;
  legacyPreference?: unknown;
}): LocalePreference {
  // Signed-in accounts read strictly from their own keyed entry so one user's
  // explicit override never bleeds into another user on the same browser.
  if (userId) {
    const map = parseLocalePreferenceMap(localeMapRaw);
    return map[userId] ?? DEFAULT_LOCALE_PREFERENCE;
  }
  return resolveLocalePreference(legacyPreference);
}

export function resolveInheritedLocale({
  projectDefaultLocale,
  workspaceDefaultLocale,
}: {
  projectDefaultLocale?: unknown;
  workspaceDefaultLocale?: unknown;
}): { locale: Locale; source: InheritedLocaleSource } {
  const resolvedProject = resolveOptionalLocale(projectDefaultLocale);
  if (resolvedProject) {
    return { locale: resolvedProject, source: 'project' };
  }
  const resolvedWorkspace = resolveOptionalLocale(workspaceDefaultLocale);
  if (resolvedWorkspace) {
    return { locale: resolvedWorkspace, source: 'workspace' };
  }
  return { locale: DEFAULT_LOCALE, source: 'system' };
}

/**
 * Precedence:
 * 1. Explicit personal override (`en` / `zh-CN`) scoped to the current user ID
 * 2. Current project default (`Project.defaultLocale`)
 * 3. Current workspace default (`Organization.defaultLocale`)
 * 4. Application fallback (`en`)
 */
export function resolveEffectiveLocale({
  preference,
  projectDefaultLocale,
  workspaceDefaultLocale,
}: {
  preference: unknown;
  projectDefaultLocale?: unknown;
  workspaceDefaultLocale?: unknown;
}): Locale {
  const resolvedPreference = resolveLocalePreference(preference);
  if (resolvedPreference !== 'default') {
    return resolvedPreference;
  }
  return resolveInheritedLocale({
    projectDefaultLocale,
    workspaceDefaultLocale,
  }).locale;
}
