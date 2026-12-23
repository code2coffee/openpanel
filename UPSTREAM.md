# Upstream

This is an **unofficial build** of OpenPanel, made and hosted by code2coffee. It is
not affiliated with, supported by or endorsed by the OpenPanel project.

- Repository: https://github.com/Openpanel-dev/openpanel
- Tag: `v3.40.5`
- Commit: `a8ac25a95beb2a8deab1e5c083ab0a081329d8df`
- License: AGPL-3.0 (see `LICENSE.md`; trademarks in `TRADEMARK.md`)

Differences from upstream: the workflows in `.github/workflows` are removed. No
application code is changed.

## Images

`ghcr.io/code2coffee/openpanel-api` and `ghcr.io/code2coffee/openpanel-dashboard`,
linux/amd64. The worker is the api image run with `ROLE=worker`, as in
`self-hosting/docker-compose.template.yml`.

Tags are `<version>` and `<version>-<short commit>`. There is no `latest`. The
`<version>` tag is written once; a later build of the same version is published
only under its own commit tag.

## Known issue: api and worker log almost nothing

In upstream v3.40.5 running in production mode, `docker logs` shows Prisma and
`console.log` output but none of the application's own log lines, errors
included. `interceptProcessOutput` in `packages/core/src/pino-logger.ts` wraps
stdout, pino writes through that wrapper on Bun, and the re-entrancy guard drops
the line. It is not specific to these builds, which change no application code.

Until it is fixed:

- to see that migrations finished, query `__code_migrations` in Postgres rather
  than waiting for a log line;
- health endpoints and container status still work, but an empty error log does
  not mean there were no errors.

## Upgrading to a new upstream release

```bash
git switch -c sync/v3.41.0 main
.github/c2c/sync-upstream.sh v3.41.0
git push -u origin sync/v3.41.0        # open a pull request, merge it
gh workflow run c2c-images.yml --ref main
gh workflow run c2c-upgrade-rehearsal.yml --ref main
```

Merge the pull request with a merge commit, not a squash, so that the upstream
tag stays an ancestor of `main` and the next sync merges cleanly.

The script removes every workflow that is not named `c2c-*`, so upstream's
publishing workflows do not come back. Do not push upstream's tags here.

The rehearsal upgrades from 2.3.0. It checks the image it is given against that
starting point, not against the release you are running now.
