#!/usr/bin/env bash
#
# Rehearses the in-place upgrade of a self-hosted OpenPanel 2.3.0 to the images
# built here, on throwaway containers with made-up data. It runs on a fresh CI
# runner: it uses sudo and owns the compose project "op". Writes report.md and
# logs/ under OUT_DIR; exits non-zero if a check failed.
#
#   VERSION          image tag to upgrade to (empty keeps the default in compose.v3.yml)
#   REDPANDA_MEMORY  Redpanda --memory, 1G or 2G
set -uo pipefail

: "${REDPANDA_MEMORY:?}"

REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
HERE="$REPO_ROOT/.github/rehearsal"
OUT_DIR="${OUT_DIR:-$PWD/rehearsal-out}"
WORK="$(mktemp -d)"
DOMAIN=op.example.test
BASE="https://$DOMAIN"
API="$BASE/api"
UA='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36'
OLD_VERSION=2.3.0
EXPECTED_PARTITIONS=24
STEADY_SECONDS=120
ERROR_PATTERN='"level": ?(50|60|"(error|fatal)")|\\"level\\":(50|60)|(^|[^a-z_])(ERROR|FATAL)([^a-z_]|$)|<Error>'
# kafkajs 2.2.4 starts a timer with a negative delay, and Node's warning about it
# goes to stderr, which the app logs as an error. Excluded, and counted.
KAFKAJS_TIMER_WARNING='TimeoutNegativeWarning|Timeout duration was set to 1\.|bun --trace-warnings'
REPORT="$OUT_DIR/report.md"
FAILED=0
mkdir -p "$OUT_DIR/logs" "$WORK/clickhouse" "$WORK/caddy"
: >"$REPORT"

say() { echo "$*" | tee -a "$REPORT"; }
section() { say ""; say "## $*"; echo "$*" >"$WORK/phase"; }
block() { { echo '```'; cat; echo '```'; } | tee -a "$REPORT"; }
pass() { say "- PASS: $*"; }
fail() { say "- FAIL: $*"; FAILED=1; }
took() { say "- TIME: $1: $(($(date +%s) - $2))s"; }
now() { date +%s; }
expect_eq() { # name expected actual
  if [ "$2" = "$3" ]; then pass "$1 ($3)"; else fail "$1: expected '$2', got '$3'"; fi
}

require() { # what value
  [ -n "$2" ] && [ "$2" != null ] || die "no data for: $1"
}
code_migration_files() { grep -E '^[0-9]+-.*\.ts$' | grep -v '\.test\.ts$' | sort; }

compose() { docker compose -p op --project-directory "$WORK" "${COMPOSE_ARGS[@]}" "$@"; }
use_old() { COMPOSE_ARGS=(-f "$WORK/docker-compose.old.yml"); }
use_new() { COMPOSE_ARGS=(--env-file "$WORK/v3.env" -f "$WORK/docker-compose.v3.yml" -f "$WORK/proxy.yml"); }

die() {
  fail "$*"
  compose ps -a 2>&1 | tail -20
  compose logs --no-color --tail=60 2>&1
  compose logs --no-color -t >"$OUT_DIR/logs/at-failure.log" 2>&1
  exit 1
}

# Masking covers the live log only. Artifacts are public, so take the generated
# values out of every file before it is uploaded.
SECRETS=()
SAMPLER_PID=""
finish() {
  local value
  [ -n "$SAMPLER_PID" ] && kill "$SAMPLER_PID" 2>/dev/null
  for value in ${SECRETS[@]+"${SECRETS[@]}"}; do
    find "$OUT_DIR" -type f -exec sed -i "s|$value|***|g" {} +
  done
}
trap finish EXIT
secret() { local value; value="$(openssl rand -hex "$1")"; echo "::add-mask::$value" >&2; echo "$value"; }

pg() { compose exec -T op-db psql -U postgres -v ON_ERROR_STOP=1 -tAc "$1"; }
pg_table() { compose exec -T op-db psql -U postgres -c "$1"; }
ch() { compose exec -T op-ch clickhouse-client -q "$1"; }
redis() { compose exec -T op-kv redis-cli --no-auth-warning -a "$REDIS_PASSWORD" "$@"; }
# The proxy publishes no host port: something else may hold 443 on a runner.
curlk() { curl -skS --max-time 60 --connect-to "$DOMAIN:443:$PROXY_IP:443" "$@"; }
find_proxy() {
  PROXY_IP="$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$(compose ps -q op-proxy)")"
  [ -n "$PROXY_IP" ] || die "the proxy has no address"
  export PROXY_IP
}

trpc_mutation() { # jar procedure json
  curlk -c "$1" -b "$1" -H "origin: $BASE" -H 'content-type: application/json' \
    -X POST "$API/trpc/$2" -d "{\"json\":$3}"
}
trpc_query() { # jar procedure [json]
  if [ $# -ge 3 ]; then
    curlk -c "$1" -b "$1" -H "origin: $BASE" -G "$API/trpc/$2" --data-urlencode "input={\"json\":$3}"
  else
    curlk -c "$1" -b "$1" -H "origin: $BASE" "$API/trpc/$2"
  fi
}
data() { jq -er '.result.data.json'"${1:-}"; }
post_auth() { # path json jar -> status
  curlk -o "$WORK/auth.json" -w '%{http_code}' -c "$3" -H "origin: $BASE" -H 'content-type: application/json' -X POST "$API/api/auth/$1" -d "$2"
}

track() { # json-payload
  curlk -o /dev/null -w '%{http_code}\n' -X POST "$API/track" \
    -H 'content-type: application/json' -H "openpanel-client-id: $CLIENT_ID" \
    -H "openpanel-client-secret: $CLIENT_SECRET" -H "user-agent: $UA" \
    -H "x-client-ip: 81.2.69.$((RANDOM % 200 + 1))" -H "origin: https://shop.example.test" -d "$1"
}
export -f track curlk
export API UA DOMAIN

send_events() { # name from to
  local name="$1"
  seq "$2" "$3" | CLIENT_ID="$CLIENT_ID" CLIENT_SECRET="$CLIENT_SECRET" xargs -P 10 -I{} bash -c \
    'track "{\"type\":\"track\",\"payload\":{\"name\":\"'"$name"'\",\"profileId\":\"visitor_$(({} % 20))\",\"properties\":{\"__path\":\"https://shop.example.test/p/{}\",\"n\":{}}}}"' |
    sort | uniq -c | tr -s ' ' | tr '\n' ';'
  echo
}

event_count() { ch "SELECT count() FROM openpanel.events WHERE project_id='$PROJECT_ID' AND name='$1'" 2>/dev/null || echo 0; }
wait_events() { # name expected seconds
  local deadline=$(($(now) + $3))
  while [ "$(now)" -lt "$deadline" ]; do
    [ "$(event_count "$1")" -ge "$2" ] && break
    sleep 3
  done
  expect_eq "events '$1' stored in ClickHouse" "$2" "$(event_count "$1")"
}

# Everything that must be identical before and after the upgrade. Events are bounded by the cutoff so later traffic does not count.
snapshot() {
  local table
  for table in users accounts organizations members projects clients dashboards reports; do
    echo "$table=$(pg "SELECT count(*) FROM $table")"
  done
  ch "SELECT name, count() FROM openpanel.events WHERE created_at <= toDateTime64('$CUTOFF', 3, 'UTC') AND name != 'session_end' GROUP BY name ORDER BY name" | tr '\t' '=' | sed 's/^/events./'
  echo "sessions=$(ch "SELECT sum(sign) FROM openpanel.sessions WHERE created_at <= toDateTime64('$CUTOFF', 3, 'UTC')")"
  echo "profiles=$(ch "SELECT uniqExact(id) FROM openpanel.profiles")"
}
compare_snapshot() { # file label
  if diff "$OUT_DIR/snapshot-old.txt" "$1" >"$WORK/snapshot.diff"; then
    pass "$2: row and event counts identical"
  else
    fail "$2: counts differ (< before upgrade, > now)"
    block <"$WORK/snapshot.diff"
  fi
}

identity_rows() {
  pg_table 'SELECT u.id, u.email, u."emailVerified", a.provider, a."providerId", to_jsonb(a)->>'"'"'accountId'"'"' AS "accountId", left(a.password, 7) AS password FROM users u JOIN accounts a ON a."userId" = u.id ORDER BY u.id, a.provider'
  pg_table 'SELECT "userId", role, "organizationId" FROM members ORDER BY "userId"'
}

expect_log() { # service text description
  local deadline=$(($(now) + 60))
  # Captured first: under pipefail, grep -q closing a pipe early reads as a miss.
  until grep -qF -- "$2" <<<"$(compose logs --no-color "$1")"; do
    [ "$(now)" -lt "$deadline" ] || { fail "$3: '$2' is not in docker logs of $1"; return; }
    sleep 3
  done
  pass "$3"
}

# Reports which secret a log holds, never the value.
expect_no_secrets() { # file...
  local name leaked=0 url_with_password='[a-z][a-z0-9+.-]*://[^/@:" ]*:[^@/" ]+@'
  for name in COOKIE_SECRET PASSWORD ENCRYPTION_KEY REDIS_PASSWORD CLIENT_SECRET OAUTH_CLIENT_SECRET; do
    if grep -qF -- "${!name}" "$@"; then fail "the logs print $name"; leaked=1; fi
  done
  local cookies cookie
  cookies="$(cat "$WORK"/jar-* 2>/dev/null | awk -F'\t' 'NF==7 && $6 ~ /session/ {print $7}' | sed 's/[.%].*//' | sort -u)"
  say "- session cookie values searched for: $(grep -c . <<<"$cookies")"
  [ -n "$cookies" ] || { fail "no session cookie to search the logs for"; leaked=1; }
  for cookie in $cookies; do
    echo "::add-mask::$cookie"
    SECRETS+=("$cookie")
    if grep -qF -- "$cookie" "$@"; then fail "the logs print a session cookie"; leaked=1; fi
  done
  if grep -qE -- "$url_with_password" "$@"; then
    fail "the logs print a connection string with its password: $(grep -ohE -- "$url_with_password" "$@" | sed -E 's#://.*#://#' | sort | uniq -c | tr -s ' ' | tr '\n' ';')"
    leaked=1
  fi
  [ "$leaked" = 1 ] || pass "no password, key, session cookie or connection string with a password in the logs"
}

volume_sizes() {
  local volume
  for volume in op-db-data op-ch-data op-kv-data op-rp-data; do
    docker volume inspect "op_$volume" >/dev/null 2>&1 &&
      echo "$volume: $(sudo du -sh "$(docker volume inspect -f '{{.Mountpoint}}' "op_$volume")" | cut -f1)"
  done
}
ch_table_sizes() {
  ch "SELECT table, formatReadableSize(sum(bytes_on_disk)), sum(rows) FROM system.parts WHERE active AND database = 'openpanel' GROUP BY table ORDER BY sum(bytes_on_disk) DESC LIMIT 12"
}

start_sampler() {
  while :; do
    docker stats --no-stream --format '{{.Name}}|{{.MemUsage}}' 2>/dev/null | sed "s/^/$(cat "$WORK/phase")|/" >>"$WORK/samples"
    sleep 1
  done &
  SAMPLER_PID=$!
}
memory_table() {
  python3 -I - "$WORK/samples" <<'PY'
import sys, collections
units = {"B": 1 / 1048576, "KiB": 1 / 1024, "MiB": 1, "GiB": 1024}
peaks, phases = collections.defaultdict(dict), []
for line in open(sys.argv[1]):
    try:
        phase, name, usage = line.rstrip("\n").split("|")
        used = usage.split("/")[0].strip()
        unit = next(u for u in ("KiB", "MiB", "GiB", "B") if used.endswith(u))
        value = float(used[: -len(unit)]) * units[unit]
    except (ValueError, StopIteration):
        continue
    if phase not in phases:
        phases.append(phase)
    peaks[name][phase] = max(value, peaks[name].get(phase, 0))
print("| container (peak MiB) | " + " | ".join(phases) + " |")
print("|---" * (len(phases) + 1) + "|")
for name in sorted(peaks):
    print(f"| {name} | " + " | ".join(f"{peaks[name][p]:.0f}" if p in peaks[name] else "-" for p in phases) + " |")
PY
}
container_health() {
  docker ps -aq --filter label=com.docker.compose.project=op |
    xargs docker inspect --format '{{.Name}} restarts={{.RestartCount}} oom={{.State.OOMKilled}} status={{.State.Status}}'
}

report_chart() { # jar
  trpc_query "$1" chart.chart "{\"projectId\":\"$PROJECT_ID\",\"chartType\":\"linear\",\"interval\":\"day\",\"range\":\"30d\",\"breakdowns\":[],\"series\":[{\"type\":\"event\",\"name\":\"signup_clicked\",\"segment\":\"event\",\"filters\":[]}]}" |
    data '.series[0].metrics.sum'
}
redirect_uri() { python3 -I -c 'import sys,urllib.parse as u; print(u.parse_qs(u.urlparse(sys.argv[1]).query)["redirect_uri"][0])' "$1"; }

# ---------------------------------------------------------------- setup
section "setup"
say "Redpanda --memory=$REDPANDA_MEMORY"
say "- docker: $(docker version --format '{{.Server.Version}}'); $(docker compose version)"
say "- runner: $(nproc) CPUs, $(free -h | awk '/Mem:/{print $2}') memory"
say "- listening on 80/443 before the rehearsal: $(sudo ss -ltnpH '( sport = :80 or sport = :443 )' | awk '{print $4" "$6}' | tr '\n' ' ')"

COOKIE_SECRET="$(secret 32)"
PASSWORD="Pw-$(secret 12)"
ENCRYPTION_KEY="$(secret 32)"
REDIS_PASSWORD="$(secret 24)"
OAUTH_CLIENT_SECRET=rehearsal-not-a-secret
SECRETS=("$COOKIE_SECRET" "$PASSWORD" "$ENCRYPTION_KEY" "$REDIS_PASSWORD")
REDIS_URL="redis://:$REDIS_PASSWORD@op-kv:6379"
EMAIL=owner@example.test

# ClickHouse is configured by directory mounts that both versions share.
mkdir -p "$WORK/clickhouse/config.d" "$WORK/clickhouse/users.d"
cp "$REPO_ROOT/self-hosting/clickhouse/clickhouse-config.xml" "$WORK/clickhouse/config.d/"
cp "$REPO_ROOT/self-hosting/clickhouse/clickhouse-user-config.xml" "$WORK/clickhouse/users.d/"
echo 'CREATE DATABASE IF NOT EXISTS openpanel;' >"$WORK/clickhouse/1_init-db.sql"
cp "$HERE/Caddyfile" "$WORK/caddy/Caddyfile"
cp "$HERE/proxy.yml" "$WORK/proxy.yml"
cp "$HERE/compose.v3.yml" "$WORK/docker-compose.v3.yml"

# The 2.3.0 install, from its own self-hosting templates.
env_value() { sed -i "s|\"\$$1\"|\"$2\"|" "$WORK/.env"; }
cp "$HERE/$OLD_VERSION/env.template" "$WORK/.env"
DATABASE_URL='postgresql://postgres:postgres@op-db:5432/postgres?schema=public'
env_value REDIS_URL "$REDIS_URL"
env_value CLICKHOUSE_URL http://op-ch:8123/openpanel
env_value DATABASE_URL "$DATABASE_URL"
env_value DATABASE_URL_DIRECT "$DATABASE_URL"
env_value DASHBOARD_URL "$BASE"
env_value API_URL "$API"
env_value COOKIE_SECRET "$COOKIE_SECRET"
env_value EMAIL_SENDER ''
env_value RESEND_API_KEY ''
OAUTH_ENV="GOOGLE_CLIENT_ID=rehearsal.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=$OAUTH_CLIENT_SECRET
GOOGLE_REDIRECT_URI=$API/oauth/google/callback
GITHUB_CLIENT_ID=Iv1.rehearsal
GITHUB_CLIENT_SECRET=$OAUTH_CLIENT_SECRET
GITHUB_REDIRECT_URI=$API/oauth/github/callback"
printf '\nDISABLE_PING=true\nREDIS_PASSWORD=%s\n%s\n' "$REDIS_PASSWORD" "$OAUTH_ENV" >>"$WORK/.env"
cp "$WORK/.env" "$WORK/env.old"
sed -E "s#(lindesvard/openpanel-(api|dashboard|worker)):2\$#\1:$OLD_VERSION#; s#\\\$OP_WORKER_REPLICAS#1#" \
  "$HERE/$OLD_VERSION/docker-compose.template.yml" |
  python3 -I "$HERE/adapt_old_compose.py" >"$WORK/docker-compose.old.yml" ||
  { fail "could not adapt the $OLD_VERSION compose template"; exit 1; }

# What the operator types into the environment panel for the new compose.
cat >"$WORK/v3.env" <<ENV
REDIS_PASSWORD=$REDIS_PASSWORD
REDIS_URL=$REDIS_URL
POSTGRES_PASSWORD=postgres
DATABASE_URL=$DATABASE_URL
DATABASE_URL_DIRECT=$DATABASE_URL
API_URL=$API
DASHBOARD_URL=$BASE
COOKIE_SECRET=$COOKIE_SECRET
AUTH_SECRET=$COOKIE_SECRET
ENCRYPTION_KEY=$ENCRYPTION_KEY
REDPANDA_MEMORY=$REDPANDA_MEMORY
$OAUTH_ENV
ENV
[ -z "${VERSION:-}" ] || echo "OPENPANEL_VERSION=$VERSION" >>"$WORK/v3.env"

# ---------------------------------------------------------------- old version
section "$OLD_VERSION"
use_old
compose pull -q || die "could not pull the $OLD_VERSION stack"
start_sampler
started=$(now)
compose up -d --wait --wait-timeout 600 || die "$OLD_VERSION never became healthy"
took "$OLD_VERSION first start, migrations included" "$started"
find_proxy
expect_eq "Redis refuses a client without the password" "NOAUTH Authentication required." "$(compose exec -T op-kv redis-cli ping | tr -d '\r')"
old_env="$(compose exec -T op-api env)" || die "could not read the $OLD_VERSION api environment"
grep -q '^REDIS_URL=' <<<"$old_env" || die "the $OLD_VERSION api environment looks empty"
if grep -q '^ENCRYPTION_KEY=' <<<"$old_env"; then fail "$OLD_VERSION already has ENCRYPTION_KEY"; else pass "$OLD_VERSION runs without ENCRYPTION_KEY"; fi
say "Code migrations recorded: $(pg 'SELECT count(*) FROM __code_migrations')"
PRISMA_OLD="$(pg 'SELECT count(*) FROM _prisma_migrations')"
say "Prisma migrations recorded: $PRISMA_OLD"

JAR_OLD="$WORK/jar-old"
trpc_mutation "$JAR_OLD" auth.signUpEmail "{\"firstName\":\"Rehearsal\",\"lastName\":\"Owner\",\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\",\"confirmPassword\":\"$PASSWORD\"}" | data .userId >/dev/null || die "sign-up failed"
created="$(trpc_mutation "$JAR_OLD" onboarding.project '{"organization":"Rehearsal Org","project":"Rehearsal Web","domain":"https://shop.example.test","cors":[],"website":true,"app":false,"backend":false,"timezone":"UTC"}')"
CLIENT_ID="$(data .id <<<"$created")" || die "onboarding failed: $(jq -c .error <<<"$created")"
CLIENT_SECRET="$(data .secret <<<"$created")"
echo "::add-mask::$CLIENT_SECRET"
SECRETS+=("$CLIENT_SECRET")
PROJECT_ID="$(data .projectId <<<"$created")"
ORG_ID="$(data .organizationId <<<"$created")"
OWNER_ID="$(pg "SELECT id FROM users WHERE email='$EMAIL'")"
require "client id" "$CLIENT_ID"; require "project id" "$PROJECT_ID"; require "organization id" "$ORG_ID"; require "owner id" "$OWNER_ID"
pass "account, organization '$ORG_ID' and project '$PROJECT_ID' created"

DASHBOARD_ID="$(trpc_mutation "$JAR_OLD" dashboard.create "{\"name\":\"Rehearsal board\",\"projectId\":\"$PROJECT_ID\"}" | data .id)" || die "dashboard.create"
if trpc_mutation "$JAR_OLD" report.create "{\"dashboardId\":\"$DASHBOARD_ID\",\"report\":{\"name\":\"Signup clicks\",\"chartType\":\"linear\",\"interval\":\"day\",\"range\":\"30d\",\"breakdowns\":[],\"series\":[{\"type\":\"event\",\"name\":\"signup_clicked\",\"segment\":\"event\",\"filters\":[]}]}}" | data .id >/dev/null; then pass "dashboard and report created"; else fail "report.create"; fi

say "Track responses: $(send_events signup_clicked 1 200)"
say "Track responses: $(send_events screen_view 201 400)"
say "Track responses: $(send_events purchase 401 500)"
wait_events signup_clicked 200 180
wait_events screen_view 200 120
wait_events purchase 100 120

CHART_OLD="$(report_chart "$JAR_OLD")"
expect_eq "report query on $OLD_VERSION counts the signups" 200 "$CHART_OLD"

# A typical owner also has social logins; three more users exist only as legacy OAuth records.
pg "
INSERT INTO accounts (id, \"userId\", email, provider, \"providerId\") VALUES
  (gen_random_uuid(), '$OWNER_ID', '$EMAIL', 'google', 'g-owner'),
  (gen_random_uuid(), '$OWNER_ID', '$EMAIL', 'github', '9000');
INSERT INTO users (id, email, \"firstName\", \"lastName\") VALUES
  ('user_google', 'Legacy.Google@example.test', 'Legacy', 'Google'),
  ('user_github', 'legacy.github@example.test', 'Legacy', 'Github'),
  ('user_imported', 'legacy.imported@example.test', 'Legacy', 'Imported');
INSERT INTO accounts (id, \"userId\", email, provider, \"providerId\") VALUES
  (gen_random_uuid(), 'user_google', 'Legacy.Google@example.test', 'google', 'g-1001'),
  (gen_random_uuid(), 'user_github', 'legacy.github@example.test', 'github', '2002'),
  (gen_random_uuid(), 'user_imported', 'legacy.imported@example.test', 'oauth', NULL);
INSERT INTO members (role, email, \"userId\", \"organizationId\")
  SELECT 'org:member', email, id, '$ORG_ID' FROM users WHERE id IN ('user_google','user_github','user_imported');
" >/dev/null || die "could not insert the legacy OAuth users"
say "Users, accounts and members on $OLD_VERSION:"
identity_rows | block

declare -A CALLBACK_OLD
for provider in google github; do
  url="$(trpc_mutation "$WORK/jar-oauth" auth.signInOAuth "{\"provider\":\"$provider\"}" | data .url)" || { fail "signInOAuth $provider"; continue; }
  CALLBACK_OLD[$provider]="$(redirect_uri "$url")"
  say "- $provider redirect_uri on $OLD_VERSION: ${CALLBACK_OLD[$provider]}"
done

section "$OLD_VERSION idle"
sleep 60
say "Volume sizes:"; volume_sizes | block
say "ClickHouse tables (size, rows):"; ch_table_sizes | block

CUTOFF="$(date -u '+%Y-%m-%d %H:%M:%S')"
sleep 30
snapshot >"$OUT_DIR/snapshot-old.txt"
say "Data before the upgrade:"; block <"$OUT_DIR/snapshot-old.txt"
for key in users accounts organizations members projects clients dashboards reports events.signup_clicked events.screen_view events.purchase sessions profiles; do
  grep -qE "^$key=[1-9][0-9]*$" "$OUT_DIR/snapshot-old.txt" || die "the snapshot has no data for $key"
done
compose logs --no-color -t >"$OUT_DIR/logs/old.log" 2>&1

# ---------------------------------------------------------------- upgrade
section "switch and infrastructure"
started=$(now)
compose down || die "could not remove the $OLD_VERSION containers"
use_new
compose pull -q || die "could not pull the new stack"
images="$(compose config --images | grep code2coffee | sort -u)"
require "new image names" "$images"
say "Target images:"; block <<<"$images"
took "pull new images" "$started"
started=$(now)
compose up -d --wait --wait-timeout 300 op-db op-kv op-ch op-rp || die "infrastructure with op-rp never became healthy"
took "op-db, op-kv, op-ch, op-rp healthy" "$started"

section "migrations"
started=$(now)
compose up -d --wait --wait-timeout 900 op-api || die "op-api never became healthy"
took "op-api healthy (Prisma migrations done)" "$started"
expected="$(ls "$REPO_ROOT/packages/db/src/code-migrations" | code_migration_files)"
require "code migration files in the source tree" "$expected"
expect_eq "the image ships the source tree's code migrations" "$(wc -l <<<"$expected")" "$(compose exec -T op-api ls /app/packages/db/src/code-migrations | tr -d '\r' | code_migration_files | grep -cxF -f <(echo "$expected"))"
missing="$expected"
for _ in $(seq 450); do
  missing="$(comm -23 <(echo "$expected") <(pg 'SELECT name FROM __code_migrations' | sort))"
  [ -z "$missing" ] && break
  sleep 2
done
[ -z "$missing" ] || die "code migrations not recorded after 900s: $missing"
took "from starting op-api to the last code migration recorded" "$started"
pass "op-api alone, before worker and dashboard, records every code migration"
expect_log op-api "code migrations up to date" "the log line 'code migrations up to date' appears"
expect_log op-api '"msg":"API listening' "the api's own log lines reach docker logs"
say "Prisma (api log with timestamps):"
compose logs --no-color -t op-api | grep -E "Running migrations|migrations found|have been successfully applied|No pending" | block
say "Code migrations, seconds after the previous one finished (the first: after Prisma):"
pg_table 'SELECT name, round(extract(epoch FROM "createdAt" - lag("createdAt", 1, (SELECT max(finished_at) AT TIME ZONE '"'"'UTC'"'"' FROM _prisma_migrations)) OVER (ORDER BY "createdAt"))::numeric, 2) AS seconds FROM __code_migrations WHERE "createdAt" > (SELECT max(finished_at) AT TIME ZONE '"'"'UTC'"'"' FROM _prisma_migrations) - interval '"'"'5 seconds'"'"' ORDER BY "createdAt"' | block
say "Messages from the better-auth migrations:"
compose logs --no-color op-api | grep -E "Users |Emails |Duplicate accounts|Credential accounts|Roles renamed|Creator memberships|Left for a manual" | sed -E 's/^[^|]*\| //' | block

section "worker and dashboard"
started=$(now)
compose up -d --wait --wait-timeout 300 op-worker op-dashboard op-proxy || die "worker or dashboard never became healthy"
took "op-worker and op-dashboard healthy" "$started"
find_proxy

section "verify"
say "The inline config inside the container:"
config_json="$(compose config --format json)"
check_config() { # service config target
  local expected actual
  expected="$(jq -r ".configs.$2.content" <<<"$config_json")"
  actual="$(compose exec -T "$1" cat "$3")"
  require "$2 in the compose file" "$expected"; require "$3 in the container" "$actual"
  expect_eq "$2 at $3 matches the compose content" "$(sha256sum <<<"$expected" | cut -c1-12)" "$(sha256sum <<<"$actual" | cut -c1-12)"
}
check_config op-rp rp_bootstrap /etc/redpanda/.bootstrap.yaml
# The init script only runs on an empty volume, which an upgrade never has.
fresh() { docker compose -p fresh --project-directory "$WORK" --env-file "$WORK/v3.env" -f "$WORK/docker-compose.v3.yml" "$@"; }
if fresh up -d --wait --wait-timeout 180 op-ch; then
  expect_eq "1_init-db.sql creates the database on an empty volume" openpanel "$(fresh exec -T op-ch clickhouse-client -q "SELECT name FROM system.databases WHERE name='openpanel'")"
  fresh logs --no-color op-ch | grep -i "init-db" | head -3 | block
else
  fail "a fresh op-ch with these mounts never became healthy"
  fresh logs --no-color --tail=40 op-ch
fi
fresh down -v >/dev/null 2>&1

say "Health endpoints:"
{ compose exec -T op-api curl -s http://localhost:3000/healthcheck; echo; compose exec -T op-worker curl -s http://localhost:3000/healthz/ready; echo; compose exec -T op-rp rpk cluster health; } | block

prisma_source="$(find "$REPO_ROOT/packages/db/prisma/migrations" -mindepth 1 -maxdepth 1 -type d -exec basename {} \; | sort)"
require "Prisma migrations in the source tree" "$prisma_source"
require "Prisma migration count before the upgrade" "$PRISMA_OLD"
prisma_count="$(wc -l <<<"$prisma_source")"
prisma_done="$(pg 'SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL' | sort)"
require "finished Prisma migrations" "$prisma_done"
say "- Prisma migrations: $prisma_count in the source tree, $PRISMA_OLD before, $(wc -l <<<"$prisma_done") finished after"
expect_eq "Prisma migrations in the source tree and not finished" "" "$(comm -23 <(echo "$prisma_source") <(echo "$prisma_done"))"
expect_eq "new Prisma migrations" "$((prisma_count - PRISMA_OLD))" "$(($(wc -l <<<"$prisma_done") - PRISMA_OLD))"
expect_eq "unfinished Prisma migrations" 0 "$(pg 'SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NULL AND rolled_back_at IS NULL')"
expect_eq "code migration files missing from __code_migrations" "" "$(comm -23 <(echo "$expected") <(pg 'SELECT name FROM __code_migrations' | sort))"
say "- code migrations: $(wc -l <<<"$expected") files, $(pg 'SELECT count(*) FROM __code_migrations') recorded"
expect_eq "unfinished or failed ClickHouse mutations" 0 "$(ch "SELECT count() FROM system.mutations WHERE is_done = 0 OR latest_fail_reason != ''")"
say "- ClickHouse mutations in total: $(ch 'SELECT count() FROM system.mutations')"

JAR_NEW="$WORK/jar-new"
expect_eq "sign in with the old email and password" 200 "$(post_auth sign-in/email "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}" "$JAR_NEW")"
expect_eq "a wrong password is refused" 401 "$(post_auth sign-in/email "{\"email\":\"$EMAIL\",\"password\":\"wrong-password\"}" "$WORK/jar-wrong")"
users_before="$(pg 'SELECT count(*) FROM users')"
status="$(post_auth sign-up/email "{\"email\":\"stranger@example.test\",\"password\":\"$PASSWORD\",\"name\":\"A Stranger\",\"firstName\":\"A\",\"lastName\":\"Stranger\"}" "$WORK/jar-stranger")"
require "user count" "$users_before"
expect_eq "a stranger's registration is refused" 403 "$status"
expect_eq "no user was created for the stranger" "$users_before" "$(pg 'SELECT count(*) FROM users')"
expect_eq "organization kept" "$ORG_ID" "$(trpc_query "$JAR_NEW" organization.list | data '[0].id')"
expect_eq "project kept" "$PROJECT_ID" "$(trpc_query "$JAR_NEW" project.list "{\"organizationId\":\"$ORG_ID\"}" | data '[0].id')"
expect_eq "report kept" "Signup clicks" "$(trpc_query "$JAR_NEW" report.list "{\"dashboardId\":\"$DASHBOARD_ID\",\"projectId\":\"$PROJECT_ID\"}" | data '[0].name')"
expect_eq "report query returns the old total" "$CHART_OLD" "$(report_chart "$JAR_NEW")"
snapshot >"$OUT_DIR/snapshot-new.txt"
compare_snapshot "$OUT_DIR/snapshot-new.txt" "after upgrade"
expect_eq "dashboard login page renders" 200 "$(curlk -o /dev/null -w '%{http_code}' "$BASE/login")"
expect_eq "project page renders signed in" 200 "$(curlk -o /dev/null -w '%{http_code}' -b "$JAR_NEW" "$BASE/$ORG_ID/$PROJECT_ID")"

say "Users, accounts and members after the upgrade:"
identity_rows | block
expect_eq "the owner's role" owner "$(pg "SELECT role FROM members WHERE \"userId\"='$OWNER_ID'")"
expect_eq "google account still maps to its user" user_google "$(pg "SELECT \"userId\" FROM accounts WHERE provider='google' AND \"accountId\"='g-1001'")"
expect_eq "github account still maps to its user" user_github "$(pg "SELECT \"userId\" FROM accounts WHERE provider='github' AND \"accountId\"='2002'")"
expect_eq "owner's google and github accounts still map to the owner" 2 "$(pg "SELECT count(*) FROM accounts WHERE \"userId\"='$OWNER_ID' AND ((provider='google' AND \"accountId\"='g-owner') OR (provider='github' AND \"accountId\"='9000'))")"
for provider in google github; do
  url="$(curlk -H "origin: $BASE" -H 'content-type: application/json' -X POST "$API/api/auth/sign-in/social" -d "{\"provider\":\"$provider\",\"callbackURL\":\"$BASE\"}" | jq -er .url)" || { fail "social sign-in URL for $provider"; continue; }
  expect_eq "$provider redirect_uri unchanged" "${CALLBACK_OLD[$provider]:-unknown}" "$(redirect_uri "$url")"
  response="$(curlk -o /dev/null -w '%{http_code} %{redirect_url}' "$API/oauth/$provider/callback?code=bogus&state=bogus")"
  case "$response" in
    30[0-9]*error=*) pass "$provider legacy callback path is served (bogus code -> $response)" ;;
    *) fail "$provider legacy callback path answered '$response'" ;;
  esac
done

section "new traffic"
sleep 2 # the bogus callbacks above log errors, within the same second
TRAFFIC_FROM="$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
say "Track responses: $(send_events signup_clicked 1001 1100)"
wait_events signup_clicked 300 180
expect_eq "report query includes the new events" 300 "$(report_chart "$JAR_NEW")"
started=$(now)
say "Burst of 5000 events: $(send_events load_test 1 5000)"
wait_events load_test 5000 300
took "send and store 5000 events" "$started"
say "Topics:"; compose exec -T op-rp rpk topic list | block
expect_eq "events topic partitions" "$EXPECTED_PARTITIONS" "$(compose exec -T op-rp rpk topic list | awk '$1=="events"{print $2}')"
session_total="$(ch 'SELECT uniqExact(project_id, id) FROM openpanel.sessions')"
require "sessions" "$session_total"; [ "$session_total" != 0 ] || die "no sessions to check"
expect_eq "sessions whose sum(sign) != 1, of $session_total" 0 "$(ch 'SELECT count() FROM (SELECT project_id, id, sum(sign) AS s FROM openpanel.sessions GROUP BY project_id, id HAVING s != 1)')"

section "upgraded idle"
STEADY_FROM="$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
sleep "$STEADY_SECONDS"
expect_log op-worker '"msg":"worker started' "the worker's own log lines reach docker logs"
expect_eq "worker ready" 200 "$(compose exec -T op-worker curl -s -o /dev/null -w '%{http_code}' http://localhost:3000/healthz/ready)"
groups="$(compose exec -T op-rp sh -c 'rpk group list | awk "NR>1{print \$2}" | xargs -r rpk group describe')"
grep -E "^GROUP|STATE|MEMBERS|TOTAL-LAG" <<<"$groups" | block
expect_eq "consumer lag" 0 "$(awk '/TOTAL-LAG/{sum+=$2; n++} END{if(n) print sum; else print "no group"}' <<<"$groups")"
health="$(container_health)"
say "Restarts and OOM kills:"; block <<<"$health"
services="$(compose config --services)"
require "compose services" "$services"
unhealthy=""
for service in $services; do
  grep -qE "^/op-$service-[0-9]+ restarts=0 oom=false status=running$" <<<"$health" || unhealthy+="$service "
done
expect_eq "services of $(wc -w <<<"$services") restarted, OOM killed, not running or not listed" "" "$unhealthy"
steady="$(compose logs --no-color --since "$STEADY_FROM")" || die "compose logs failed"
require "log lines from ${STEADY_SECONDS}s of idling" "$steady"
grep -E "$ERROR_PATTERN" <<<"$steady" >"$OUT_DIR/logs/steady-errors.log"
steady_errors="$(wc -l <"$OUT_DIR/logs/steady-errors.log")"
if [ "$steady_errors" = 0 ]; then pass "no error lines in $(wc -l <<<"$steady") log lines from ${STEADY_SECONDS}s of idling"; else
  fail "$steady_errors error lines in ${STEADY_SECONDS}s of idling"
  head -c 4000 "$OUT_DIR/logs/steady-errors.log" | block
fi
for service in op-api op-worker; do
  logs="$(compose logs --no-color --since "$TRAFFIC_FROM" "$service")" || die "compose logs $service failed"
  own="$(grep -c '"level":' <<<"$logs")"
  found="$(grep -E "$ERROR_PATTERN" <<<"$logs" | grep -vE "$KAFKAJS_TIMER_WARNING")"
  errors="$(grep -c . <<<"$found")"
  say "- $service: kafkajs timer warning lines excluded from the error check: $(grep -E "$ERROR_PATTERN" <<<"$logs" | grep -cE "$KAFKAJS_TIMER_WARNING")"
  if [ "$own" -gt 0 ] && [ "$errors" = 0 ]; then pass "$service: $own structured lines since the new traffic began, no other error or fatal"; else
    fail "$service: $own structured lines, $errors error or fatal, since the new traffic began"
    cut -c1-600 <<<"$found" | head -10 | block
  fi
done
compose logs --no-color | grep -E "$ERROR_PATTERN" >"$OUT_DIR/logs/upgrade-errors.log"
say "Error lines since the upgrade started: $(wc -l <"$OUT_DIR/logs/upgrade-errors.log")"
head -c 4000 "$OUT_DIR/logs/upgrade-errors.log" | block
say "Volume sizes:"; volume_sizes | block
say "ClickHouse tables (size, rows):"; ch_table_sizes | block
say "Image sizes, unpacked (sum of layers):"
for image in $(compose config --images | sort -u); do
  echo "$image $(docker history --human=false --format '{{.Size}}' "$image" | awk '{s+=$1} END {printf "%.0f MB", s/1000000}') $(docker image inspect -f '{{if .RepoDigests}}{{index .RepoDigests 0}}{{end}}' "$image" | sed 's/.*@//')"
done | block

section "empty strings"
# Recreating the containers discards their logs.
compose logs --no-color -t >"$OUT_DIR/logs/upgraded.log" 2>&1
sed -i -E 's/^((GOOGLE|GITHUB)_[A-Z_]+)=.*/\1=/' "$WORK/v3.env"
if compose up -d --wait --wait-timeout 300 op-api op-worker op-dashboard; then
  find_proxy
  say "Empty variables in the api container:"
  compose exec -T op-api env | grep -E '^[A-Z_]+=$' | sort | block
  pass "stack healthy with those variables set to empty strings"
  expect_eq "password sign-in with empty OAuth variables" 200 "$(post_auth sign-in/email "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}" "$WORK/jar-empty")"
else
  fail "stack not healthy with empty OAuth variables"
  compose logs --no-color --tail=60 op-api
fi
compose logs --no-color -t >"$OUT_DIR/logs/new.log" 2>&1

# ---------------------------------------------------------------- what the new logs hold
section "logs"
cat "$OUT_DIR/logs/upgraded.log" "$OUT_DIR/logs/new.log" >"$WORK/all-new.log"
for service in op-api op-worker; do
  logs="$(grep -E "^$service-[0-9]" "$WORK/all-new.log")"
  own="$(grep -c '"level":' <<<"$logs")"
  say "- $service: $own structured lines, $(grep -cE "$ERROR_PATTERN" <<<"$logs") error or fatal, $(grep -cE '"source":"std(out|err)"' <<<"$logs") re-logged from captured stdout or stderr"
  if [ "$own" -gt 0 ]; then pass "$service has its own log lines"; else fail "$service has no log lines of its own"; fi
  say "Every error or fatal message of $service, with counts:"
  grep -E "$ERROR_PATTERN" <<<"$logs" | grep -oE '"msg":"[^"]*' | sed -E 's/^"msg":"//; s/[0-9]+/N/g' | sort | uniq -c | block
  grep -E '"source":"std(out|err)"' <<<"$logs" | grep -oE '\\"name\\":\\"[^\\]*' | sed 's/.*"//' | sort | uniq -c | block
done
expect_no_secrets "$OUT_DIR/logs/upgraded.log" "$OUT_DIR/logs/new.log"
expect_eq "Redis answers" PONG "$(redis ping | tr -d '\r')"
bull_keys="$(redis --scan --pattern 'bull:*' | tr -d '\r')"
require "BullMQ keys" "$bull_keys"
failed_jobs=0
# Not a `while read` loop: exec would swallow the rest of the list from stdin.
for key in $(grep ':failed$' <<<"$bull_keys"); do
  count="$(redis zcard "$key" | tr -d '\r')"
  say "- $key: $count"
  failed_jobs=$((failed_jobs + count))
done
expect_eq "failed BullMQ jobs, over $(wc -l <<<"$bull_keys") queue keys" 0 "$failed_jobs"

section "memory"
memory_table | tee -a "$REPORT"

section "result"
if [ "$FAILED" = 0 ]; then say "All checks passed."; else say "Some checks failed."; fi
exit "$FAILED"
