# Upstream

This is an **unofficial build** of OpenPanel, made and hosted by code2coffee. It is
not affiliated with, supported by or endorsed by the OpenPanel project.

- Repository: https://github.com/Openpanel-dev/openpanel
- Tag: `v3.40.5`
- Commit: `a8ac25a95beb2a8deab1e5c083ab0a081329d8df`
- License: AGPL-3.0 (see `LICENSE.md`; trademarks in `TRADEMARK.md`)

Differences from upstream: the workflows in `.github/workflows` are removed and
replaced by our own, and **one line of application code is changed** (below).

## The application code change

In upstream v3.40.5 running in production mode, the api and worker drop their own
log lines, errors included. `interceptProcessOutput` in
`packages/core/src/pino-logger.ts` wraps stdout, pino writes through that wrapper
on Bun, and the re-entrancy guard drops the line. `createLogger` now gives pino a
destination that writes to the file descriptor whenever it uses no transport.
HyperDX and pretty output are unchanged. `pino-logger.test.ts` covers it and
gates the image build.

When syncing: if upstream has fixed this, take upstream's version of both files
and remove them from the list below.

The loggers in `packages/db/src/logger.ts` (`db:prisma`, `clickhouse`) are not
changed. Their lines reach `docker logs` as a JSON string inside the `msg` of a
line with `"source":"stdout"`, at level 30 whatever their own level. Search for
`\"level\":50` as well as `"level":50` to find their errors.

Now that errors are visible: each api and worker start logs three
`TimeoutNegativeWarning` lines at level 50. They are Node warnings from kafkajs
on stderr, not a failure.

## Images

`ghcr.io/code2coffee/openpanel-api` and `ghcr.io/code2coffee/openpanel-dashboard`,
linux/amd64. The worker is the api image run with `ROLE=worker`, as in
`self-hosting/docker-compose.template.yml`.

Every build is published as `<version>-<short commit>`. The `<version>` tag is
written once, by a build from `main` that booted successfully. There is no
`latest`.

The existing `3.40.5` tag predates the log fix. Deploy a `3.40.5-<short commit>`
tag instead.

## Upgrading to a new upstream release

```bash
git switch -c sync/v3.41.0 main
.github/c2c/sync-upstream.sh v3.41.0
git push -u origin sync/v3.41.0        # open a pull request, merge it
gh workflow run c2c-images.yml --ref main
```

Merge the pull request with a merge commit, not a squash, so that the upstream
tag stays an ancestor of `main` and the next sync merges cleanly.

The script keeps only our two workflows, so upstream's publishing workflows do
not come back. It stops unless the result matches the tag everywhere outside the
list below. Do not push upstream's tags here.

## The 2.3.0 upgrade rehearsal

`c2c upgrade rehearsal` is a one-off tool for one upgrade: a 2.3.0 install to the
images built here. It is not a step of later upgrades, because it does not start
from the release you are running then.

## Files that differ from upstream

- `.github/c2c/registry.sh`
- `.github/c2c/sync-upstream.sh`
- `.github/rehearsal/2.3.0/docker-compose.template.yml`
- `.github/rehearsal/2.3.0/env.template`
- `.github/rehearsal/Caddyfile`
- `.github/rehearsal/adapt_old_compose.py`
- `.github/rehearsal/compose.v3.yml`
- `.github/rehearsal/proxy.yml`
- `.github/rehearsal/rehearse.sh`
- `.github/workflows/c2c-images.yml`
- `.github/workflows/c2c-upgrade-rehearsal.yml`
- `UPSTREAM.md`
- `packages/core/src/pino-logger.test.ts`
- `packages/core/src/pino-logger.ts`
