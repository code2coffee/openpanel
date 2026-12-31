import { type Locale, translate } from '@/i18n';

const PROPERTY_KEYS = new Set([
  'has_profile',
  'name',
  'path',
  'origin',
  'referrer',
  'referrer_name',
  'duration',
  'created_at',
  'country',
  'city',
  'region',
  'os',
  'os_version',
  'browser',
  'browser_version',
  'device',
  'brand',
  'model',
]);

type PropertyKey =
  | 'has_profile'
  | 'name'
  | 'path'
  | 'origin'
  | 'referrer'
  | 'referrer_name'
  | 'duration'
  | 'created_at'
  | 'country'
  | 'city'
  | 'region'
  | 'os'
  | 'os_version'
  | 'browser'
  | 'browser_version'
  | 'device'
  | 'brand'
  | 'model';

export function getPropertyLabel(property: string, locale: Locale = 'en') {
  if (PROPERTY_KEYS.has(property)) {
    return translate(locale, `properties.${property as PropertyKey}`);
  }
  return property;
}
