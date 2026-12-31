import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOCALE,
  DEFAULT_LOCALE_PREFERENCE,
  getUserLocalePreference,
  LOCALE_CONFIG,
  MESSAGES,
  parseLocalePreferenceMap,
  resolveEffectiveLocale,
  resolveInheritedLocale,
  resolveLocalePreference,
  SUPPORTED_LOCALES,
  serializeLocalePreferenceMap,
  translate,
} from './index';
import { getCookieExpires } from '@/hooks/use-cookie-store';
import { formatDateInterval } from '@/hooks/use-format-date-interval';
import {
  fancyMinutes,
  formatCurrency,
  formatNumber,
  shortNumber,
} from '@/hooks/use-numer-formatter';
import { getPropertyLabel } from '@/translations/properties';
import { formatDate, formatDateTime, formatTime, timeAgo } from '@/utils/date';

function flattenKeys(
  obj: Record<string, unknown>,
  prefix = ''
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(obj)) {
    const nextKey = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') {
      result[nextKey] = value;
    } else if (value && typeof value === 'object') {
      Object.assign(
        result,
        flattenKeys(value as Record<string, unknown>, nextKey)
      );
    }
  }
  return result;
}

describe('i18n dictionaries', () => {
  it('keeps identical key sets between en and zh-CN with no empty values', () => {
    const enFlat = flattenKeys(
      MESSAGES.en as unknown as Record<string, unknown>
    );
    const zhFlat = flattenKeys(
      MESSAGES['zh-CN'] as unknown as Record<string, unknown>
    );

    expect(Object.keys(zhFlat).sort()).toEqual(Object.keys(enFlat).sort());
    for (const [key, value] of Object.entries(enFlat)) {
      expect(value.trim().length, `empty en key: ${key}`).toBeGreaterThan(0);
    }
    for (const [key, value] of Object.entries(zhFlat)) {
      expect(value.trim().length, `empty zh-CN key: ${key}`).toBeGreaterThan(0);
    }
  });

  it('preserves placeholders identically across locales', () => {
    const enFlat = flattenKeys(
      MESSAGES.en as unknown as Record<string, unknown>
    );
    const zhFlat = flattenKeys(
      MESSAGES['zh-CN'] as unknown as Record<string, unknown>
    );
    const placeholderRegex = /\{(\w+)\}/g;

    for (const key of Object.keys(enFlat)) {
      const enTokens = [...enFlat[key]!.matchAll(placeholderRegex)]
        .map((m) => m[1])
        .sort();
      const zhTokens = [...zhFlat[key]!.matchAll(placeholderRegex)]
        .map((m) => m[1])
        .sort();
      expect(zhTokens, `mismatched placeholders for ${key}`).toEqual(enTokens);
    }
  });

  it('preserves technical terms and canonical casing in zh-CN', () => {
    expect(translate('zh-CN', 'sidebar.ai')).toBe('AI');
    expect(translate('zh-CN', 'sidebar.seo')).toBe('SEO');
    expect(translate('zh-CN', 'settings.tabs.mcp')).toBe('MCP');
    expect(translate('zh-CN', 'language.projectTabs.mcp')).toBe('MCP');
    expect(translate('zh-CN', 'language.projectTabs.ai')).toBe('AI');
    expect(translate('zh-CN', 'language.projectTabs.clients')).toContain('API');
    expect(translate('zh-CN', 'language.projectTabs.gsc')).toBe(
      'Google Search'
    );
    expect(translate('zh-CN', 'settings.mcpDescription')).toContain('MCP');
    expect(translate('zh-CN', 'settings.mcpDescription')).toContain('AI Agent');
    expect(translate('zh-CN', 'seo.description')).toContain(
      'Google Search Console'
    );
    expect(translate('zh-CN', 'ai.description')).toContain('LLM');
    expect(translate('zh-CN', 'ai.description')).toContain('Token');
    expect(translate('zh-CN', 'common.exportCsv')).toContain('CSV');
    expect(translate('zh-CN', 'events.rawJson')).toContain('JSON');
    expect(translate('zh-CN', 'overview.columns.utm_source')).toContain('UTM');
    expect(translate('zh-CN', 'overview.columns.os')).toBe('OS');
    expect(translate('zh-CN', 'integrations.emptyDescription')).toContain(
      'Webhook'
    );
    expect(translate('zh-CN', 'integrations.emptyDescription')).toContain('S3');
    expect(translate('zh-CN', 'integrations.emptyDescription')).toContain(
      'GCS'
    );
    expect(translate('zh-CN', 'language.en')).toBe('English');
    expect(translate('zh-CN', 'language.zh-CN')).toBe('简体中文');
  });

  it('interpolates parameters cleanly', () => {
    expect(translate('en', 'overview.onlineNow', { count: 42 })).toBe(
      '42 online'
    );
    expect(translate('zh-CN', 'overview.onlineNow', { count: 42 })).toBe(
      '42 人在线'
    );
    expect(
      translate('zh-CN', 'language.projectDefaultDescription', {
        language: 'English',
      })
    ).toContain('English');
  });

  it('preserves unknown event property names verbatim', () => {
    expect(getPropertyLabel('custom_checkout_step', 'zh-CN')).toBe(
      'custom_checkout_step'
    );
    expect(getPropertyLabel('country', 'zh-CN')).toBe('国家/地区');
    expect(getPropertyLabel('os', 'zh-CN')).toBe('OS');
  });

  it('uses 工作区 consistently instead of mixing 组织 in zh-CN', () => {
    const zhFlat = flattenKeys(
      MESSAGES['zh-CN'] as unknown as Record<string, unknown>
    );
    for (const [key, value] of Object.entries(zhFlat)) {
      expect(value, `unexpected 组织 in ${key}`).not.toContain('组织');
    }
    expect(translate('zh-CN', 'language.deleteOrganizationTitle')).toBe(
      '删除工作区'
    );
    expect(translate('zh-CN', 'sidebar.organization')).toBe('工作区');
  });

  it('localizes IMPORT_PROVIDERS descriptions while preserving brand and API terms', () => {
    expect(translate('zh-CN', 'imports.providerDescriptions.umami')).toBe(
      '从 Umami 导入你的分析数据'
    );
    expect(translate('zh-CN', 'imports.providerDescriptions.mixpanel')).toBe(
      '通过 Mixpanel API 导入你的分析数据'
    );
    expect(translate('zh-CN', 'imports.providerDescriptions.amplitude')).toBe(
      '通过 Amplitude Export API 导入你的分析数据'
    );
    expect(translate('en', 'imports.providerDescriptions.mixpanel')).toBe(
      'Import your analytics data from Mixpanel API'
    );
  });
});

describe('language cookie expiry conversion', () => {
  it('converts maxAge seconds to milliseconds for language cookies only', () => {
    const now = Date.UTC(2026, 0, 1);
    const tenYearsSeconds = 60 * 60 * 24 * 365 * 10;

    expect(getCookieExpires('ui-locale', tenYearsSeconds, now).getTime()).toBe(
      now + tenYearsSeconds * 1000
    );
    expect(
      getCookieExpires('ui-locale-map', tenYearsSeconds, now).getTime()
    ).toBe(now + tenYearsSeconds * 1000);

    // Unrelated cookies keep existing behavior unchanged.
    expect(getCookieExpires('ui-theme', tenYearsSeconds, now).getTime()).toBe(
      now + tenYearsSeconds
    );
    expect(getCookieExpires('range', tenYearsSeconds, now).getTime()).toBe(
      now + tenYearsSeconds
    );
  });
});

describe('4-tier locale precedence', () => {
  it('defaults unselected users to default preference and en fallback', () => {
    expect(DEFAULT_LOCALE).toBe('en');
    expect(DEFAULT_LOCALE_PREFERENCE).toBe('default');
    expect(SUPPORTED_LOCALES).toEqual(['en', 'zh-CN']);
    expect(resolveLocalePreference(undefined)).toBe('default');
    expect(resolveLocalePreference('workspace')).toBe('default');
    expect(resolveLocalePreference('invalid')).toBe('default');
    expect(
      resolveEffectiveLocale({
        preference: undefined,
        projectDefaultLocale: null,
        workspaceDefaultLocale: null,
      })
    ).toBe('en');
  });

  it('applies personal > project > workspace > system fallback', () => {
    expect(
      resolveEffectiveLocale({
        preference: 'en',
        projectDefaultLocale: 'zh-CN',
        workspaceDefaultLocale: 'zh-CN',
      })
    ).toBe('en');

    expect(
      resolveEffectiveLocale({
        preference: 'zh-CN',
        projectDefaultLocale: 'en',
        workspaceDefaultLocale: 'en',
      })
    ).toBe('zh-CN');

    expect(
      resolveEffectiveLocale({
        preference: 'default',
        projectDefaultLocale: 'zh-CN',
        workspaceDefaultLocale: 'en',
      })
    ).toBe('zh-CN');

    expect(
      resolveEffectiveLocale({
        preference: 'default',
        projectDefaultLocale: 'en',
        workspaceDefaultLocale: 'zh-CN',
      })
    ).toBe('en');

    expect(
      resolveEffectiveLocale({
        preference: 'default',
        projectDefaultLocale: null,
        workspaceDefaultLocale: 'zh-CN',
      })
    ).toBe('zh-CN');

    expect(
      resolveEffectiveLocale({
        preference: 'default',
        projectDefaultLocale: null,
        workspaceDefaultLocale: null,
      })
    ).toBe('en');
  });

  it('reports the inherited source accurately', () => {
    expect(
      resolveInheritedLocale({
        projectDefaultLocale: 'zh-CN',
        workspaceDefaultLocale: 'en',
      })
    ).toEqual({ locale: 'zh-CN', source: 'project' });

    expect(
      resolveInheritedLocale({
        projectDefaultLocale: null,
        workspaceDefaultLocale: 'zh-CN',
      })
    ).toEqual({ locale: 'zh-CN', source: 'workspace' });

    expect(
      resolveInheritedLocale({
        projectDefaultLocale: null,
        workspaceDefaultLocale: null,
      })
    ).toEqual({ locale: 'en', source: 'system' });
  });
});

describe('per-account locale map isolation', () => {
  it('parses valid entries and drops invalid values', () => {
    expect(parseLocalePreferenceMap(undefined)).toEqual({});
    expect(parseLocalePreferenceMap('not-json')).toEqual({});
    expect(parseLocalePreferenceMap('[]')).toEqual({});
    const raw = JSON.stringify({
      user_a: 'en',
      user_b: 'zh-CN',
      user_c: 'default',
      user_d: 'fr',
      user_e: 123,
    });
    expect(parseLocalePreferenceMap(raw)).toEqual({
      user_a: 'en',
      user_b: 'zh-CN',
    });
  });

  it('serializes updates, removes default entries, and caps stored accounts', () => {
    const updated = serializeLocalePreferenceMap({
      user_a: 'default',
      user_b: 'zh-CN',
    });
    expect(parseLocalePreferenceMap(updated)).toEqual({ user_b: 'zh-CN' });

    const many: Record<string, 'en' | 'zh-CN'> = {};
    for (let i = 1; i <= 25; i++) {
      many[`user_${i}`] = i % 2 === 0 ? 'zh-CN' : 'en';
    }
    const capped = parseLocalePreferenceMap(serializeLocalePreferenceMap(many));
    expect(Object.keys(capped).length).toBeLessThanOrEqual(20);
    expect(capped.user_25).toBe('en');
    expect(capped.user_1).toBeUndefined();
  });

  it('isolates signed-in users from each other and from legacy global cookie', () => {
    const localeMapRaw = JSON.stringify({ user_a: 'en' });

    expect(
      getUserLocalePreference({
        userId: 'user_a',
        localeMapRaw,
        legacyPreference: 'zh-CN',
      })
    ).toBe('en');

    // user_b has no override and must NOT inherit user_a or legacy global cookie
    expect(
      getUserLocalePreference({
        userId: 'user_b',
        localeMapRaw,
        legacyPreference: 'en',
      })
    ).toBe('default');

    // Signed-out context still honors legacy global cookie
    expect(
      getUserLocalePreference({
        userId: null,
        localeMapRaw,
        legacyPreference: 'zh-CN',
      })
    ).toBe('zh-CN');
  });
});

describe('locale-aware formatters', () => {
  const sampleDate = new Date('2026-10-15T14:30:05.000Z');

  it('formats numbers, compact numbers, and currency per locale', () => {
    expect(formatNumber('en-US')(12_345)).toBe('12,345');
    expect(formatNumber('zh-CN')(12_345)).toBe('12,345');
    expect(formatNumber('zh-CN')(null)).toBe('暂无');
    expect(formatNumber('en-US')(null)).toBe('N/A');
    expect(shortNumber('en-US')(12_000)).toBe('12K');
    expect(shortNumber('zh-CN')(12_000)).toBe('1.2万');
    expect(formatCurrency('en-US')(1234.5)).toContain('1,234.5');
    expect(formatCurrency('zh-CN')(1234.5)).toContain('1,234.5');
  });

  it('formats durations per locale', () => {
    expect(fancyMinutes(76, 'en')).toBe('1m 16s');
    expect(fancyMinutes(76, 'zh-CN')).toBe('1分 16秒');
    expect(fancyMinutes(3660, 'zh-CN')).toBe('1小时 1分');
  });

  it('formats dates, times, intervals, and relative times per locale', () => {
    expect(formatDate(sampleDate, LOCALE_CONFIG.en.intlLocale)).toMatch(/oct/i);
    expect(formatDate(sampleDate, LOCALE_CONFIG['zh-CN'].intlLocale)).toContain(
      '10'
    );
    expect(
      formatDateTime(sampleDate, LOCALE_CONFIG['zh-CN'].intlLocale)
    ).toContain('/');
    expect(formatTime(sampleDate, LOCALE_CONFIG['zh-CN'].intlLocale)).toMatch(
      /\d{2}:\d{2}:\d{2}/
    );
    expect(
      formatDateInterval({
        interval: 'week',
        date: sampleDate,
        short: true,
        locale: LOCALE_CONFIG['zh-CN'].dateLocale,
      })
    ).toMatch(/^第\d+周$/);
    expect(
      formatDateInterval({
        interval: 'week',
        date: sampleDate,
        short: true,
        locale: LOCALE_CONFIG.en.dateLocale,
      })
    ).toMatch(/^W\d+$/);
    expect(
      timeAgo(new Date(Date.now() - 120_000), undefined, 'zh-CN')
    ).toContain('前');
  });
});
