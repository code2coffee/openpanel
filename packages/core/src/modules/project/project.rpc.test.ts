// No database: the anonymous tests stop at the login boundary, and the update
// tests stub `ctx.services` to assert what the procedure hands the service.

import { expect, test } from 'bun:test';
import {
  servicesWithProjectAccess,
  stubHttpCtx,
} from '../../../test/rpc-fixtures';
import { makeTrpcContext } from '../../rpc/base';
import type { Services } from '../../services';
import type { CookieOptions } from '../../shared/cookie';
import { projectRouter } from './project.rpc';

const COOKIE_OPTIONS: CookieOptions = {
  domain: '.openpanel.dev',
  secure: true,
  sameSite: 'lax',
  httpOnly: true,
  path: '/',
};

// `TrpcContext.session` is never literally `null`, only its `userId` is.
const EMPTY_SESSION = { session: null, user: null, userId: null };

async function anonCaller() {
  const { ctx } = stubHttpCtx({}, EMPTY_SESSION);
  const trpcCtx = await makeTrpcContext(ctx, new Headers(), {
    cookieOptions: COOKIE_OPTIONS,
  });
  return projectRouter.createCaller(trpcCtx);
}

test('getProjectWithClients rejects an unauthenticated caller', async () => {
  const caller = await anonCaller();
  await expect(
    caller.getProjectWithClients({ projectId: 'proj_1' })
  ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
});

test('activationStatus rejects an unauthenticated caller', async () => {
  const caller = await anonCaller();
  await expect(
    caller.activationStatus({ projectId: 'proj_1' })
  ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
});

test('list rejects an unauthenticated caller', async () => {
  const caller = await anonCaller();
  await expect(caller.list({ organizationId: 'org_1' })).rejects.toMatchObject({
    code: 'UNAUTHORIZED',
  });
});

test('update rejects an unauthenticated caller before touching a project', async () => {
  const caller = await anonCaller();
  await expect(caller.update({ id: 'proj_1' })).rejects.toMatchObject({
    code: 'UNAUTHORIZED',
  });
});

test('create rejects an unauthenticated caller', async () => {
  const caller = await anonCaller();
  await expect(
    caller.create({
      organizationId: 'org_1',
      project: 'My Project',
      domain: 'https://example.com',
      cors: [],
      website: true,
      app: false,
      backend: false,
    })
  ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
});

test('delete rejects an unauthenticated caller', async () => {
  const caller = await anonCaller();
  await expect(caller.delete({ projectId: 'proj_1' })).rejects.toMatchObject({
    code: 'UNAUTHORIZED',
  });
});

test('cancelDeletion rejects an unauthenticated caller', async () => {
  const caller = await anonCaller();
  await expect(
    caller.cancelDeletion({ projectId: 'proj_1' })
  ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
});

async function updateCallerRecordingInput() {
  const updates: unknown[] = [];
  const services = {
    ...servicesWithProjectAccess(),
    project: {
      getProjectById: () =>
        Promise.resolve({ id: 'proj_1', organizationId: 'org_1' }),
      updateProjectForOrganization: (
        _id: string,
        _organizationId: string,
        input: unknown
      ) => {
        updates.push(input);
        return Promise.resolve(null);
      },
    },
  } as unknown as Services;
  const { ctx } = stubHttpCtx({ services });
  const trpcCtx = await makeTrpcContext(ctx, new Headers(), {
    cookieOptions: COOKIE_OPTIONS,
  });
  return { caller: projectRouter.createCaller(trpcCtx), updates };
}

test('update passes exclude filters through to the service', async () => {
  const { caller, updates } = await updateCallerRecordingInput();
  const filters = [{ type: 'ip' as const, ip: '203.0.113.7' }];

  await caller.update({ id: 'proj_1', filters });

  expect(updates).toEqual([expect.objectContaining({ filters })]);
});

test('update leaves filters undefined when the caller omits them', async () => {
  const { caller, updates } = await updateCallerRecordingInput();

  await caller.update({ id: 'proj_1', name: 'Renamed' });

  expect(updates).toEqual([expect.objectContaining({ filters: undefined })]);
});

const excludeRule = (
  operator: 'is' | 'contains' | 'isNull',
  value: string[]
) => ({
  type: 'event' as const,
  name: 'click',
  segment: 'event' as const,
  filters: [{ name: 'path', operator, value }],
});

test.each([
  [excludeRule('is', [])],
  [excludeRule('contains', [''])],
])('update rejects an exclude filter without a value and names it', async (rule) => {
  const { caller, updates } = await updateCallerRecordingInput();

  await expect(
    caller.update({ id: 'proj_1', filters: [rule] })
  ).rejects.toMatchObject({
    code: 'BAD_REQUEST',
    message: expect.stringContaining('path'),
  });
  expect(updates).toEqual([]);
});

test('update accepts filled, null-operator and filterless exclude rules', async () => {
  const { caller, updates } = await updateCallerRecordingInput();
  const filters = [
    excludeRule('is', ['/a']),
    excludeRule('isNull', []),
    { ...excludeRule('is', []), filters: [] },
  ];

  await caller.update({ id: 'proj_1', filters });

  expect(updates).toEqual([expect.objectContaining({ filters })]);
});

test('update passes defaultLocale through (set, null, omitted) and rejects unsupported locales', async () => {
  const { caller, updates } = await updateCallerRecordingInput();

  await caller.update({ id: 'proj_1', defaultLocale: 'zh-CN' });
  await caller.update({ id: 'proj_1', defaultLocale: null });
  await caller.update({ id: 'proj_1', name: 'Keep locale' });

  expect(updates).toEqual([
    expect.objectContaining({ defaultLocale: 'zh-CN' }),
    expect.objectContaining({ defaultLocale: null }),
    expect.objectContaining({ defaultLocale: undefined }),
  ]);

  await expect(
    caller.update({
      id: 'proj_1',
      defaultLocale: 'fr' as 'en',
    })
  ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
});

test('update rejects callers without project write access before touching the project', async () => {
  const { TRPCForbiddenError } = await import('../../rpc/errors');
  let called = false;
  const services = {
    auth: {
      requireProjectAccess: async () => {
        throw new TRPCForbiddenError('Read-only access');
      },
      getOrganizationAccess: async () => ({ role: 'viewer' }),
      getProjectAccess: async () => ({ level: 'read' }),
      requireOrganizationAdmin: async () => {
        throw new TRPCForbiddenError('Admin required');
      },
    },
    project: {
      getProjectById: async () => {
        called = true;
        return null;
      },
      updateProjectForOrganization: async () => {
        called = true;
        return null;
      },
    },
  } as unknown as Services;
  const { ctx } = stubHttpCtx({ services });
  const trpcCtx = await makeTrpcContext(ctx, new Headers(), {
    cookieOptions: COOKIE_OPTIONS,
  });
  const caller = projectRouter.createCaller(trpcCtx);

  await expect(
    caller.update({ id: 'proj_1', defaultLocale: 'zh-CN' })
  ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  expect(called).toBe(false);
});
