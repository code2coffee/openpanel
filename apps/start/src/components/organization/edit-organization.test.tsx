import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { IServiceOrganization } from '@openpanel/core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/i18n';

vi.mock('@tanstack/react-router', () => ({
  ScriptOnce: () => null,
  useRouteContext: () => ({ cookies: {} }),
  useRouter: () => ({ invalidate: vi.fn() }),
}));

vi.mock('@/hooks/use-cookie-store', () => ({
  useCookieStore: <T,>(_key: string, defaultValue: T) =>
    [defaultValue, vi.fn()] as const,
}));

vi.mock('@/hooks/use-organization-access', () => ({
  useOrganizationAccess: () => ({ isAdmin: true }),
}));

vi.mock('@/integrations/trpc/react', () => ({
  handleError: vi.fn(),
  useTRPC: () => ({
    organization: {
      update: {
        mutationOptions: (opts: Record<string, unknown>) => ({
          mutationFn: vi.fn(),
          ...opts,
        }),
      },
      get: { pathFilter: () => ({}) },
      list: { pathFilter: () => ({}) },
    },
  }),
}));

// If EditOrganization ever re-imports @/trpc/client at runtime, module-scope
// useTRPC() will throw React Error #321 during SSR.
vi.mock('@/trpc/client', () => {
  throw new Error(
    'Regression: EditOrganization must not value-import @/trpc/client during SSR'
  );
});

const VALUE_IMPORT_TRPC_CLIENT =
  /^import\s+(?!type\b)[\s\S]*?from\s+['"]@\/trpc\/client['"]/m;

describe('EditOrganization SSR regression', () => {
  it('does not value-import @/trpc/client', () => {
    const source = readFileSync(
      resolve(import.meta.dirname, './edit-organization.tsx'),
      'utf8'
    );
    expect(source).not.toMatch(VALUE_IMPORT_TRPC_CLIENT);
  });

  it('renders via SSR renderToString without throwing', async () => {
    const { default: EditOrganization } = await import('./edit-organization');
    const queryClient = new QueryClient();
    const organization = {
      id: 'org_test',
      name: 'Acme',
      timezone: 'UTC',
      defaultLocale: 'zh-CN',
    } as unknown as IServiceOrganization;

    const html = renderToString(
      <QueryClientProvider client={queryClient}>
        <I18nProvider initialWorkspaceDefaultLocale="zh-CN">
          <EditOrganization organization={organization} />
        </I18nProvider>
      </QueryClientProvider>
    );

    expect(html).toContain('workspace-default-locale-trigger');
    expect(html).toContain('默认语言');
  });
});
