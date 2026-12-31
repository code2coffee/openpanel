import type { Locale } from './config';
import { en, type Messages } from './messages/en';
import { zhCN } from './messages/zh-CN';

export const MESSAGES: Record<Locale, Messages> = {
  en,
  'zh-CN': zhCN,
};

type LeafPaths<T, Prefix extends string = ''> = T extends string
  ? Prefix
  : {
      [K in keyof T & string]: LeafPaths<
        T[K],
        Prefix extends '' ? K : `${Prefix}.${K}`
      >;
    }[keyof T & string];

export type TranslationKey = LeafPaths<typeof en>;

export type TranslationParams = Record<string, string | number>;

function getNestedValue(
  tree: Record<string, unknown>,
  key: string
): string | undefined {
  const parts = key.split('.');
  let current: unknown = tree;
  for (const part of parts) {
    if (
      current === null ||
      typeof current !== 'object' ||
      !(part in (current as Record<string, unknown>))
    ) {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return typeof current === 'string' ? current : undefined;
}

export function interpolate(
  template: string,
  params?: TranslationParams
): string {
  if (!params) {
    return template;
  }
  return template.replace(/\{(\w+)\}/g, (match, token: string) => {
    if (Object.hasOwn(params, token)) {
      return String(params[token]);
    }
    return match;
  });
}

export function translate(
  locale: Locale,
  key: TranslationKey,
  params?: TranslationParams
): string {
  const dictionary = MESSAGES[locale] ?? en;
  const template =
    getNestedValue(dictionary as unknown as Record<string, unknown>, key) ??
    getNestedValue(en as unknown as Record<string, unknown>, key) ??
    key;
  return interpolate(template, params);
}

export function createTranslator(locale: Locale) {
  return (key: TranslationKey, params?: TranslationParams) =>
    translate(locale, key, params);
}

export type Translator = ReturnType<typeof createTranslator>;
