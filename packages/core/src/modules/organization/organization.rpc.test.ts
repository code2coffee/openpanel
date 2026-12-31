// Only the "is anyone logged in" boundary is exercised here, with no database.

import { expect, test } from 'bun:test';
import { stubHttpCtx } from '../../../test/rpc-fixtures';
import { makeTrpcContext } from '../../rpc/base';
import type { CookieOptions } from '../../shared/cookie';
import { organizationRouter } from './organization.rpc';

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
  return organizationRouter.createCaller(trpcCtx);
}

test('get rejects an unauthenticated caller before reading an organization', async () => {
  const caller = await anonCaller();
  await expect(caller.get({ organizationId: 'org_1' })).rejects.toMatchObject({
    code: 'UNAUTHORIZED',
  });
});

test('list rejects an unauthenticated caller', async () => {
  const caller = await anonCaller();
  await expect(caller.list()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
});

test('myAccess rejects an unauthenticated caller', async () => {
  const caller = await anonCaller();
  await expect(
    caller.myAccess({ organizationId: 'org_1' })
  ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
});

test('update rejects an unauthenticated caller before touching an organization', async () => {
  const caller = await anonCaller();
  await expect(
    caller.update({ id: 'org_1', name: 'Acme', timezone: 'UTC' })
  ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
});

test('update enforces organization admin authorization and passes defaultLocale through', async () => {
  const { TRPCForbiddenError } = await import('../../rpc/errors');
  const { stubHttpCtx: stub } = await import('../../../test/rpc-fixtures');
  let called = false;
  const nonAdminServices = {
    auth: {
      getOrganizationAccess: async () => ({ role: 'member' }),
      requireOrganizationAdmin: async () => {
        throw new TRPCForbiddenError('Admin required');
      },
      requireProjectAccess: async () => {
        throw new TRPCForbiddenError('No access');
      },
    },
    organization: {
      update: async () => {
        called = true;
        return null;
      },
    },
  };
  const { ctx: memberCtx } = stub({ services: nonAdminServices as never });
  const memberTrpcCtx = await makeTrpcContext(memberCtx, new Headers(), {
    cookieOptions: COOKIE_OPTIONS,
  });
  const memberCaller = organizationRouter.createCaller(memberTrpcCtx);
  await expect(
    memberCaller.update({
      id: 'org_1',
      name: 'Acme',
      timezone: 'UTC',
      defaultLocale: 'zh-CN',
    })
  ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  expect(called).toBe(false);

  const updates: unknown[] = [];
  const adminServices = {
    auth: {
      getOrganizationAccess: async () => ({ role: 'admin' }),
      requireOrganizationAdmin: async () => undefined,
      requireProjectAccess: async () => ({ level: 'write' }),
    },
    organization: {
      update: async (input: unknown) => {
        updates.push(input);
        return {
          id: 'org_1',
          name: 'Acme',
          timezone: 'UTC',
          defaultLocale: 'zh-CN',
        };
      },
    },
  };
  const { ctx: adminCtx } = stub({ services: adminServices as never });
  const adminTrpcCtx = await makeTrpcContext(adminCtx, new Headers(), {
    cookieOptions: COOKIE_OPTIONS,
  });
  const adminCaller = organizationRouter.createCaller(adminTrpcCtx);
  await adminCaller.update({
    id: 'org_1',
    name: 'Acme',
    timezone: 'UTC',
    defaultLocale: 'zh-CN',
  });
  await adminCaller.update({
    id: 'org_1',
    name: 'Acme',
    timezone: 'UTC',
    defaultLocale: null,
  });
  await adminCaller.update({
    id: 'org_1',
    name: 'Acme',
    timezone: 'UTC',
  });
  expect(updates).toEqual([
    { id: 'org_1', name: 'Acme', timezone: 'UTC', defaultLocale: 'zh-CN' },
    { id: 'org_1', name: 'Acme', timezone: 'UTC', defaultLocale: null },
    { id: 'org_1', name: 'Acme', timezone: 'UTC' },
  ]);
});

test('delete rejects an unauthenticated caller before scheduling deletion', async () => {
  const caller = await anonCaller();
  await expect(
    caller.delete({ organizationId: 'org_1' })
  ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
});

test('inviteUser rejects an unauthenticated caller', async () => {
  const caller = await anonCaller();
  await expect(
    caller.inviteUser({
      organizationId: 'org_1',
      email: 'a@example.com',
      role: 'member',
      projectScope: 'all',
      access: [],
    })
  ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
});

test('removeMember rejects an unauthenticated caller', async () => {
  const caller = await anonCaller();
  await expect(
    caller.removeMember({
      organizationId: 'org_1',
      userId: 'user_2',
      id: 'member_1',
    })
  ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
});

test('members rejects an unauthenticated caller', async () => {
  const caller = await anonCaller();
  await expect(
    caller.members({ organizationId: 'org_1' })
  ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
});

test('getInvite requires an inviteId', async () => {
  const caller = await anonCaller();
  await expect(caller.getInvite({})).rejects.toMatchObject({
    code: 'BAD_REQUEST',
  });
});
