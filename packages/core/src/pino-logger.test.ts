import { describe, expect, it } from 'bun:test';
import { existsSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';
import { testCoreConfig } from '../test/config-fixture';
import { createLogger, hyperdxTransport } from './pino-logger';

function loggerWithOutput() {
  const lines: string[] = [];
  const logger = createLogger({
    name: 'test',
    config: testCoreConfig(),
    destination: { write: (line: string) => lines.push(line) },
  });
  return { logger, output: () => lines.join('') };
}

describe('createLogger', () => {
  it('redacts credentials in the message and its interpolation arguments', () => {
    const { logger, output } = loggerWithOutput();

    logger.info('fetching https://shop.example/reset?token=SENTINEL_MESSAGE');
    logger.info(
      { route: '/x' },
      'callback %s',
      'https://app.example/cb#access_token=SENTINEL_ARGUMENT&state=1'
    );

    expect(output()).not.toContain('SENTINEL_MESSAGE');
    expect(output()).not.toContain('SENTINEL_ARGUMENT');
    expect(output()).toContain('state=1');
  });

  it('logs only the diagnostic fields of an error, not what a library attached', () => {
    const { logger, output } = loggerWithOutput();
    const redisError = Object.assign(new Error('Connection is closed.'), {
      command: {
        name: 'rpush',
        args: ['profile', '{"email":"SENTINEL_PAYLOAD"}'],
      },
    });

    logger.error({ err: redisError, id: 'profile-1' }, 'Failed to add profile');

    expect(output()).not.toContain('SENTINEL_PAYLOAD');
    expect(output()).toContain('Connection is closed.');
    expect(output()).toContain('profile-1');
  });

  it('redacts the message pino takes from an error, and object arguments', () => {
    const { logger, output } = loggerWithOutput();

    logger.error({ err: new Error('/cb?token=SENTINEL_ERROR_MESSAGE') });
    logger.error(new Error('/cb?token=SENTINEL_BARE_ERROR'));
    logger.info('callback %j', { url: '/cb?token=SENTINEL_OBJECT_ARG' });

    expect(output()).not.toContain('SENTINEL_ERROR_MESSAGE');
    expect(output()).not.toContain('SENTINEL_BARE_ERROR');
    expect(output()).not.toContain('SENTINEL_OBJECT_ARG');
  });

  it('redacts a URL credential in any string field, whatever its key', () => {
    const { logger, output } = loggerWithOutput();

    logger.warn(
      { path: 'https://shop.example/checkout?session_id=cs_SENTINEL&page=2' },
      'odd'
    );

    expect(output()).not.toContain('cs_SENTINEL');
    expect(output()).toContain('page=2');
  });
});

describe('hyperdxTransport', () => {
  // pino resolves a bare target from the module that called pino(), which
  // in the api image is apps/api — a package that does not install HyperDX.
  it('hands pino an absolute path that exists, not a package name', () => {
    const { target } = hyperdxTransport('info', 'test-service');
    expect(isAbsolute(target)).toBe(true);
    expect(existsSync(target)).toBe(true);
  });
});

// interceptProcessOutput patches process.stdout for good, so it runs in its own
// process, configured the way the production image is.
const INTERCEPTING_PROCESS = `
import { testCoreConfig } from ${JSON.stringify(join(import.meta.dir, '../test/config-fixture.ts'))};
import { createLogger, interceptProcessOutput } from ${JSON.stringify(join(import.meta.dir, 'pino-logger.ts'))};

const base = testCoreConfig();
const config = {
  ...base,
  isProduction: true,
  logging: { ...base.logging, interceptProcessOutput: true },
};
const logger = createLogger({ name: 'test', config });
interceptProcessOutput(config, logger);

logger.info('SENTINEL_INFO');
logger.error('SENTINEL_ERROR');
createLogger({ name: 'late', config }).info('SENTINEL_LATE');
process.stdout.write('SENTINEL_STDOUT\\n');
process.stderr.write('SENTINEL_STDERR\\n');
`;

describe('interceptProcessOutput', () => {
  it('leaves every log line on stdout exactly once', () => {
    const child = Bun.spawnSync([process.execPath, '-e', INTERCEPTING_PROCESS]);
    const stdout = child.stdout.toString();
    const occurrences = Object.fromEntries(
      ['INFO', 'ERROR', 'LATE', 'STDOUT', 'STDERR'].map((name) => [
        name,
        stdout.split(`SENTINEL_${name}`).length - 1,
      ])
    );

    expect(child.stderr.toString()).toBe('');
    expect(child.exitCode).toBe(0);
    expect(occurrences).toEqual({
      INFO: 1,
      ERROR: 1,
      LATE: 1,
      STDOUT: 1,
      STDERR: 1,
    });
  });
});
