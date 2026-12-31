import { ScriptOnce } from '@tanstack/react-router';
import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';
import {
  DEFAULT_LOCALE,
  DEFAULT_LOCALE_PREFERENCE,
  getUserLocalePreference,
  type InheritedLocaleSource,
  LOCALE_CONFIG,
  LOCALE_COOKIE_KEY,
  LOCALE_MAP_COOKIE_KEY,
  LOCALE_PREFERENCES,
  type Locale,
  type LocaleMeta,
  type LocalePreference,
  parseLocalePreferenceMap,
  resolveEffectiveLocale,
  resolveInheritedLocale,
  resolveLocalePreference,
  resolveOptionalLocale,
  SUPPORTED_LOCALES,
  serializeLocalePreferenceMap,
} from './config';
import { createTranslator, type Translator } from './translate';
import { useCookieStore } from '@/hooks/use-cookie-store';

const LOCALE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365 * 10;

interface I18nContextValue {
  /** Resolved UI language after applying personal -> project -> workspace -> system fallback. */
  locale: Locale;
  /** Stored personal preference (`default`, `en`, or `zh-CN`) for the active user. */
  preference: LocalePreference;
  /** All selectable personal preferences in menu order. */
  preferences: readonly LocalePreference[];
  /** Current project default language, if set. */
  projectDefaultLocale: Locale | null;
  /** Current workspace default language, if set. */
  workspaceDefaultLocale: Locale | null;
  /** Effective language for someone whose personal preference is `default`. */
  inheritedLocale: Locale;
  /** Which layer supplies `inheritedLocale`. */
  inheritedSource: InheritedLocaleSource;
  /** Effective language of the workspace (ignoring project override). */
  workspaceEffectiveLocale: Locale;
  localeMeta: LocaleMeta;
  locales: readonly Locale[];
  setPreference: (preference: LocalePreference) => void;
  setLocale: (locale: LocalePreference) => void;
  setProjectDefaultLocale: (locale: Locale | null) => void;
  setWorkspaceDefaultLocale: (locale: Locale | null) => void;
  t: Translator;
}

const I18nContext = createContext<I18nContextValue | undefined>(undefined);

const FALLBACK_CONTEXT: I18nContextValue = {
  locale: DEFAULT_LOCALE,
  preference: DEFAULT_LOCALE_PREFERENCE,
  preferences: LOCALE_PREFERENCES,
  projectDefaultLocale: null,
  workspaceDefaultLocale: null,
  inheritedLocale: DEFAULT_LOCALE,
  inheritedSource: 'system',
  workspaceEffectiveLocale: DEFAULT_LOCALE,
  localeMeta: LOCALE_CONFIG[DEFAULT_LOCALE],
  locales: SUPPORTED_LOCALES,
  setPreference: () => {
    // Fallback outside I18nProvider is a no-op.
  },
  setLocale: () => {
    // Fallback outside I18nProvider is a no-op.
  },
  setProjectDefaultLocale: () => {
    // Fallback outside I18nProvider is a no-op.
  },
  setWorkspaceDefaultLocale: () => {
    // Fallback outside I18nProvider is a no-op.
  },
  t: createTranslator(DEFAULT_LOCALE),
};

const languageScript = (() => {
  function applyLocale() {
    try {
      // Signed-in users receive the exact per-account lang attribute from SSR;
      // only signed-out pages fall back to reading the legacy cookie here.
      if (document.documentElement.dataset.i18nSignedIn === 'true') {
        return;
      }
      const cookies = document.cookie.split('; ');
      const localeCookie = cookies.find((c) => c.startsWith('ui-locale='));
      const raw = localeCookie
        ? decodeURIComponent(localeCookie.split('=')[1] ?? '')
        : '';
      if (raw === 'zh-CN' || raw === 'en') {
        document.documentElement.lang = raw;
      }
    } catch {
      // Leave server-rendered lang attribute intact.
    }
  }
  return `(${applyLocale.toString()})();`;
})();

export function LanguageScriptOnce() {
  return <ScriptOnce>{languageScript}</ScriptOnce>;
}

function writeCookieClient(name: string, value: string) {
  if (typeof document === 'undefined') {
    return;
  }
  // Write immediately on the client so fast reloads preserve the selection
  // before the async server cookie RPC settles.
  // biome-ignore lint/suspicious/noDocumentCookie: synchronous fallback for instant reload persistence
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${LOCALE_COOKIE_MAX_AGE}; SameSite=Lax`;
}

export function I18nProvider({
  children,
  userId,
  initialPreference,
  initialProjectDefaultLocale,
  initialWorkspaceDefaultLocale,
}: {
  children: ReactNode;
  /** Signed-in user ID; personal preferences are isolated per user ID. */
  userId?: string | null;
  initialPreference?: LocalePreference;
  initialProjectDefaultLocale?: string | null;
  initialWorkspaceDefaultLocale?: string | null;
}) {
  const [storedLocaleMap, setStoredLocaleMap] = useCookieStore<string>(
    LOCALE_MAP_COOKIE_KEY,
    '{}'
  );
  const [storedLegacyPreference, setStoredLegacyPreference] =
    useCookieStore<LocalePreference>(
      LOCALE_COOKIE_KEY,
      initialPreference ?? DEFAULT_LOCALE_PREFERENCE
    );
  const [projectOverride, setProjectOverride] = useState<
    Locale | null | undefined
  >(undefined);
  const [workspaceOverride, setWorkspaceOverride] = useState<
    Locale | null | undefined
  >(undefined);

  const initialProject = resolveOptionalLocale(initialProjectDefaultLocale);
  const initialWorkspace = resolveOptionalLocale(initialWorkspaceDefaultLocale);
  const projectDefaultLocale =
    projectOverride !== undefined ? projectOverride : initialProject;
  const workspaceDefaultLocale =
    workspaceOverride !== undefined ? workspaceOverride : initialWorkspace;

  const preference = getUserLocalePreference({
    userId,
    localeMapRaw: storedLocaleMap,
    legacyPreference: storedLegacyPreference,
  });

  const inherited = resolveInheritedLocale({
    projectDefaultLocale,
    workspaceDefaultLocale,
  });
  const locale = resolveEffectiveLocale({
    preference,
    projectDefaultLocale,
    workspaceDefaultLocale,
  });
  const workspaceEffectiveLocale = workspaceDefaultLocale ?? DEFAULT_LOCALE;
  const localeMeta = LOCALE_CONFIG[locale];

  useEffect(() => {
    document.documentElement.lang = localeMeta.htmlLang;
  }, [localeMeta.htmlLang]);

  const setProjectDefaultLocale = useCallback((nextLocale: Locale | null) => {
    setProjectOverride(resolveOptionalLocale(nextLocale));
  }, []);

  const setWorkspaceDefaultLocale = useCallback((nextLocale: Locale | null) => {
    setWorkspaceOverride(resolveOptionalLocale(nextLocale));
  }, []);

  const setPreference = useCallback(
    (nextPreference: LocalePreference) => {
      const validated = resolveLocalePreference(nextPreference);
      if (userId) {
        const nextMap = parseLocalePreferenceMap(storedLocaleMap);
        if (validated === 'default') {
          delete nextMap[userId];
        } else {
          nextMap[userId] = validated;
        }
        const serialized = serializeLocalePreferenceMap(nextMap);
        writeCookieClient(LOCALE_MAP_COOKIE_KEY, serialized);
        setStoredLocaleMap(serialized);
      } else {
        writeCookieClient(LOCALE_COOKIE_KEY, validated);
        setStoredLegacyPreference(validated);
      }
      const nextEffective = resolveEffectiveLocale({
        preference: validated,
        projectDefaultLocale,
        workspaceDefaultLocale,
      });
      document.documentElement.lang = LOCALE_CONFIG[nextEffective].htmlLang;
    },
    [
      projectDefaultLocale,
      setStoredLegacyPreference,
      setStoredLocaleMap,
      storedLocaleMap,
      userId,
      workspaceDefaultLocale,
    ]
  );

  const value = useMemo<I18nContextValue>(() => {
    return {
      locale,
      preference,
      preferences: LOCALE_PREFERENCES,
      projectDefaultLocale,
      workspaceDefaultLocale,
      inheritedLocale: inherited.locale,
      inheritedSource: inherited.source,
      workspaceEffectiveLocale,
      localeMeta,
      locales: SUPPORTED_LOCALES,
      setPreference,
      setLocale: setPreference,
      setProjectDefaultLocale,
      setWorkspaceDefaultLocale,
      t: createTranslator(locale),
    };
  }, [
    inherited.locale,
    inherited.source,
    locale,
    localeMeta,
    preference,
    projectDefaultLocale,
    setPreference,
    setProjectDefaultLocale,
    setWorkspaceDefaultLocale,
    workspaceDefaultLocale,
    workspaceEffectiveLocale,
  ]);

  return <I18nContext value={value}>{children}</I18nContext>;
}

/**
 * Keeps the root I18nProvider synchronized with the active workspace's
 * `defaultLocale` and clears it when leaving the workspace.
 */
export function WorkspaceLocaleSync({
  defaultLocale,
}: {
  defaultLocale?: string | null;
}) {
  const { setWorkspaceDefaultLocale } = useI18n();
  const normalized = resolveOptionalLocale(defaultLocale);

  useLayoutEffect(() => {
    setWorkspaceDefaultLocale(normalized);
  }, [normalized, setWorkspaceDefaultLocale]);

  useEffect(() => {
    return () => {
      setWorkspaceDefaultLocale(null);
    };
  }, [setWorkspaceDefaultLocale]);

  return null;
}

/**
 * Keeps the root I18nProvider synchronized with the active project's
 * `defaultLocale` and clears it when leaving the project.
 */
export function ProjectLocaleSync({
  defaultLocale,
}: {
  defaultLocale?: string | null;
}) {
  const { setProjectDefaultLocale } = useI18n();
  const normalized = resolveOptionalLocale(defaultLocale);

  useLayoutEffect(() => {
    setProjectDefaultLocale(normalized);
  }, [normalized, setProjectDefaultLocale]);

  useEffect(() => {
    return () => {
      setProjectDefaultLocale(null);
    };
  }, [setProjectDefaultLocale]);

  return null;
}

export function useI18n(): I18nContextValue {
  return use(I18nContext) ?? FALLBACK_CONTEXT;
}

export function useTranslation() {
  const {
    locale,
    preference,
    projectDefaultLocale,
    workspaceDefaultLocale,
    inheritedLocale,
    inheritedSource,
    workspaceEffectiveLocale,
    localeMeta,
    setPreference,
    setLocale,
    t,
  } = useI18n();
  return {
    locale,
    preference,
    projectDefaultLocale,
    workspaceDefaultLocale,
    inheritedLocale,
    inheritedSource,
    workspaceEffectiveLocale,
    localeMeta,
    setPreference,
    setLocale,
    t,
  };
}
