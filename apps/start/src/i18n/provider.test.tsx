// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  I18nProvider,
  ProjectLocaleSync,
  useI18n,
  WorkspaceLocaleSync,
} from './provider';
import { ProfileToggle } from '@/components/profile-toggle';
import { ThemeProvider } from '@/components/theme-provider';

const cookieStore = vi.hoisted(() => ({
  cookies: {} as Record<string, string>,
}));

vi.mock('@tanstack/react-router', () => ({
  ScriptOnce: () => null,
  useRouteContext: () => ({ cookies: cookieStore.cookies }),
  useParams: () => ({ organizationId: 'org_1' }),
  useRouter: () => ({ navigate: vi.fn() }),
}));

vi.mock('@/hooks/use-cookie-store', () => ({
  useCookieStore: <T,>(key: string, defaultValue: T) => {
    const [val, setVal] = useState(
      (cookieStore.cookies[key] ?? defaultValue) as T
    );
    const setter = (next: T) => {
      cookieStore.cookies[key] = String(next);
      setVal(next);
    };
    return [val, setter] as const;
  },
}));

vi.mock('@/hooks/use-logout', () => ({
  useLogout: () => ({ mutate: vi.fn() }),
}));

function I18nProbe() {
  const { locale, preference, inheritedSource, setPreference, t } = useI18n();
  return (
    <div>
      <span data-testid="locale">{locale}</span>
      <span data-testid="preference">{preference}</span>
      <span data-testid="source">{inheritedSource}</span>
      <span data-testid="sidebar-ai">{t('sidebar.ai')}</span>
      <span data-testid="sidebar-overview">{t('sidebar.overview')}</span>
      <button onClick={() => setPreference('en')} type="button">
        force-en
      </button>
      <button onClick={() => setPreference('zh-CN')} type="button">
        force-zh
      </button>
      <button onClick={() => setPreference('default')} type="button">
        follow-default
      </button>
    </div>
  );
}

describe('I18nProvider and ProfileToggle', () => {
  beforeEach(() => {
    cookieStore.cookies = {};
    document.cookie = 'ui-locale=; path=/; max-age=0';
    document.cookie = 'ui-locale-map=; path=/; max-age=0';
    document.documentElement.lang = 'en';
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation(() => ({
        matches: false,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });
  });

  afterEach(cleanup);

  test('applies 4-tier precedence across workspace/project switches, overrides, and reset', async () => {
    function Harness() {
      const [wsLocale, setWsLocale] = useState<string | null>('en');
      const [projLocale, setProjLocale] = useState<string | null>('zh-CN');
      return (
        <ThemeProvider>
          <I18nProvider>
            <WorkspaceLocaleSync defaultLocale={wsLocale} />
            <ProjectLocaleSync defaultLocale={projLocale} />
            <I18nProbe />
            <ProfileToggle />
            <button onClick={() => setWsLocale('zh-CN')} type="button">
              ws-zh
            </button>
            <button onClick={() => setWsLocale(null)} type="button">
              ws-null
            </button>
            <button onClick={() => setProjLocale('en')} type="button">
              proj-en
            </button>
            <button onClick={() => setProjLocale(null)} type="button">
              proj-null
            </button>
          </I18nProvider>
        </ThemeProvider>
      );
    }

    render(<Harness />);

    // Initial: personal default -> project zh-CN wins over workspace en.
    await waitFor(() => {
      expect(screen.getByTestId('locale').textContent).toBe('zh-CN');
      expect(screen.getByTestId('source').textContent).toBe('project');
      expect(screen.getByTestId('sidebar-overview').textContent).toBe('概览');
      expect(screen.getByTestId('sidebar-ai').textContent).toBe('AI');
      expect(document.documentElement.lang).toBe('zh-CN');
    });

    // Clear project default -> inherits workspace en.
    fireEvent.click(screen.getByRole('button', { name: 'proj-null' }));
    await waitFor(() => {
      expect(screen.getByTestId('locale').textContent).toBe('en');
      expect(screen.getByTestId('source').textContent).toBe('workspace');
      expect(screen.getByTestId('sidebar-overview').textContent).toBe(
        'Overview'
      );
    });

    // Switch workspace default to zh-CN -> follows workspace zh-CN.
    fireEvent.click(screen.getByRole('button', { name: 'ws-zh' }));
    await waitFor(() => {
      expect(screen.getByTestId('locale').textContent).toBe('zh-CN');
      expect(screen.getByTestId('source').textContent).toBe('workspace');
    });

    // Personal override to English wins over both workspace zh-CN and project zh-CN.
    fireEvent.click(screen.getByRole('button', { name: 'force-en' }));
    await waitFor(() => {
      expect(screen.getByTestId('locale').textContent).toBe('en');
      expect(screen.getByTestId('preference').textContent).toBe('en');
      expect(cookieStore.cookies['ui-locale']).toBe('en');
      expect(document.documentElement.lang).toBe('en');
    });

    // Changing project to en / clearing workspace does not affect personal override.
    fireEvent.click(screen.getByRole('button', { name: 'force-zh' }));
    fireEvent.click(screen.getByRole('button', { name: 'proj-en' }));
    await waitFor(() => {
      expect(screen.getByTestId('locale').textContent).toBe('zh-CN');
      expect(cookieStore.cookies['ui-locale']).toBe('zh-CN');
    });

    // Resetting to follow default immediately inherits project en.
    fireEvent.click(screen.getByRole('button', { name: 'follow-default' }));
    await waitFor(() => {
      expect(screen.getByTestId('locale').textContent).toBe('en');
      expect(screen.getByTestId('preference').textContent).toBe('default');
      expect(screen.getByTestId('source').textContent).toBe('project');
      expect(cookieStore.cookies['ui-locale']).toBe('default');
    });

    // Clearing both project and workspace defaults falls back to system en.
    fireEvent.click(screen.getByRole('button', { name: 'proj-null' }));
    fireEvent.click(screen.getByRole('button', { name: 'ws-null' }));
    await waitFor(() => {
      expect(screen.getByTestId('locale').textContent).toBe('en');
      expect(screen.getByTestId('source').textContent).toBe('system');
    });
  });

  test('isolates personal language overrides across accounts on the same browser', async () => {
    function AccountSwitchHarness() {
      const [userId, setUserId] = useState('user_a');
      return (
        <ThemeProvider>
          <I18nProvider
            initialWorkspaceDefaultLocale="zh-CN"
            key={userId}
            userId={userId}
          >
            <I18nProbe />
            <button onClick={() => setUserId('user_a')} type="button">
              as-a
            </button>
            <button onClick={() => setUserId('user_b')} type="button">
              as-b
            </button>
          </I18nProvider>
        </ThemeProvider>
      );
    }

    // Legacy global cookie must not bleed into signed-in users.
    cookieStore.cookies['ui-locale'] = 'en';

    render(<AccountSwitchHarness />);

    await waitFor(() => {
      expect(screen.getByTestId('locale').textContent).toBe('zh-CN');
      expect(screen.getByTestId('preference').textContent).toBe('default');
      expect(screen.getByTestId('source').textContent).toBe('workspace');
    });

    // Account A explicitly sets English.
    fireEvent.click(screen.getByRole('button', { name: 'force-en' }));
    await waitFor(() => {
      expect(screen.getByTestId('locale').textContent).toBe('en');
      expect(screen.getByTestId('preference').textContent).toBe('en');
      expect(JSON.parse(cookieStore.cookies['ui-locale-map'] ?? '{}')).toEqual({
        user_a: 'en',
      });
    });

    // Switch to Account B in the same browser -> inherits workspace zh-CN.
    fireEvent.click(screen.getByRole('button', { name: 'as-b' }));
    await waitFor(() => {
      expect(screen.getByTestId('locale').textContent).toBe('zh-CN');
      expect(screen.getByTestId('preference').textContent).toBe('default');
      expect(screen.getByTestId('source').textContent).toBe('workspace');
    });

    // Switch back to Account A -> personal English override persists.
    fireEvent.click(screen.getByRole('button', { name: 'as-a' }));
    await waitFor(() => {
      expect(screen.getByTestId('locale').textContent).toBe('en');
      expect(screen.getByTestId('preference').textContent).toBe('en');
    });

    // Reset Account A to follow default -> returns to workspace zh-CN.
    fireEvent.click(screen.getByRole('button', { name: 'follow-default' }));
    await waitFor(() => {
      expect(screen.getByTestId('locale').textContent).toBe('zh-CN');
      expect(screen.getByTestId('preference').textContent).toBe('default');
      expect(JSON.parse(cookieStore.cookies['ui-locale-map'] ?? '{}')).toEqual(
        {}
      );
    });
  });

  test('renders accessible ProfileToggle trigger localized to active language', async () => {
    render(
      <ThemeProvider>
        <I18nProvider initialWorkspaceDefaultLocale="zh-CN">
          <ProfileToggle />
        </I18nProvider>
      </ThemeProvider>
    );
    expect(screen.getByRole('button', { name: '个人菜单' })).toBeDefined();
  });
});
