#!/usr/bin/env bash
#
# Rehearses the upgrade of a self-hosted OpenPanel 2.3.0 to the images built
# here, then the rollback, on throwaway containers with made-up data. It runs on
# a fresh CI runner: it edits /etc/hosts, uses sudo and owns the compose project
# "op". Writes report.md and logs/ under OUT_DIR; exits non-zero if a check failed.
#
#   VERSION          image tag to upgrade to
#   REDPANDA_MEMORY  Redpanda --memory, 1G or 2G
#   CH_BACKUP        how ClickHouse is backed up and restored: cold | sql
set -uo pipefail

: "${VERSION:?}" "${REDPANDA_MEMORY:?}" "${CH_BACKUP:?}"

REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
HERE="$REPO_ROOT/.github/rehearsal"
OUT_DIR="${OUT_DIR:-$PWD/rehearsal-out}"
WORK="$(mktemp -d)"
BACKUP="$WORK/backup"
DOMAIN=op.example.test
BASE="https://$DOMAIN"
API="$BASE/api"
UA='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36'
OLD_VERSION=2.3.0
EXPECTED_PARTITIONS=24
BULK_EVENTS=3000000
BULK_SESSIONS=300000
STEADY_SECONDS=300
CH_BACKUP_FILE=/var/lib/clickhouse/backups/v2.3.0.zip
ERROR_PATTERN='"level": ?(50|60|"(error|fatal)")|(^|[^a-z_])(ERROR|FATAL)([^a-z_]|$)|<Error>'
REPORT="$OUT_DIR/report.md"
FAILED=0
mkdir -p "$OUT_DIR/logs" "$BACKUP" "$WORK/clickhouse" "$WORK/caddy"
: >"$REPORT"

say() { echo "$*" | tee -a "$REPORT"; }
section() { say ""; say "## $*"; echo "$*" >"$WORK/phase"; }
block() { { echo '```'; cat; echo '```'; } | tee -a "$REPORT"; }
pass() { say "- PASS: $*"; }
fail() { say "- FAIL: $*"; FAILED=1; }
note() { say "- NOTE: $*"; }
took() { say "- TIME: $1: $(($(date +%s) - $2))s"; }
now() { date +%s; }
expect_eq() { # name expected actual
  if [ "$2" = "$3" ]; then pass "$1 ($3)"; else fail "$1: expected '$2', got '$3'"; fi
}

compose() { docker compose -p op --project-directory "$WORK" "${COMPOSE_ARGS[@]}" "$@"; }
use_old() { COMPOSE_ARGS=(-f "$WORK/docker-compose.old.yml"); }
use_new() { COMPOSE_ARGS=(--env-file "$WORK/v3.env" -f "$WORK/docker-compose.v3.yml" -f "$WORK/proxy.yml"); }

die() {
  fail "$*"
  compose ps -a 2>&1 | tail -20
  compose logs --no-color --tail=150 op-api op-worker op-dashboard op-rp op-ch 2>&1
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
redis() { compose exec -T op-kv redis-cli "$@"; }
curlk() { curl -skS --max-time 60 "$@"; }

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
export API UA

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

# Everything that must be identical before the upgrade, after it and after the
# rollback. Events are bounded by the cutoff so later traffic does not count.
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
say "Redpanda --memory=$REDPANDA_MEMORY, ClickHouse backup method: $CH_BACKUP, target version $VERSION"
say "- docker: $(docker version --format '{{.Server.Version}}'); $(docker compose version)"
say "- runner: $(nproc) CPUs, $(free -h | awk '/Mem:/{print $2}') memory"
echo "127.0.0.1 $DOMAIN" | sudo tee -a /etc/hosts >/dev/null

COOKIE_SECRET="$(secret 32)"
PASSWORD="Pw-$(secret 12)"
ENCRYPTION_KEY="$(secret 32)"
SECRETS=("$COOKIE_SECRET" "$PASSWORD" "$ENCRYPTION_KEY")
EMAIL=owner@example.test

cp "$REPO_ROOT"/self-hosting/clickhouse/{clickhouse-config.xml,clickhouse-user-config.xml,init-db.sh} "$WORK/clickhouse/"
cp "$HERE/Caddyfile" "$WORK/caddy/Caddyfile"
cp "$HERE/proxy.yml" "$WORK/proxy.yml"
sed -E "s#(openpanel-(api|dashboard)):[0-9.]+\$#\1:$VERSION#" "$HERE/compose.v3.yml" >"$WORK/docker-compose.v3.yml"

# The 2.3.0 install, from its own self-hosting templates.
env_value() { sed -i "s|\"\$$1\"|\"$2\"|" "$WORK/.env"; }
cp "$HERE/$OLD_VERSION/env.template" "$WORK/.env"
DATABASE_URL='postgresql://postgres:postgres@op-db:5432/postgres?schema=public'
env_value REDIS_URL redis://op-kv:6379
env_value CLICKHOUSE_URL http://op-ch:8123/openpanel
env_value DATABASE_URL "$DATABASE_URL"
env_value DATABASE_URL_DIRECT "$DATABASE_URL"
env_value DASHBOARD_URL "$BASE"
env_value API_URL "$API"
env_value COOKIE_SECRET "$COOKIE_SECRET"
env_value EMAIL_SENDER ''
env_value RESEND_API_KEY ''
OAUTH_ENV="GOOGLE_CLIENT_ID=rehearsal.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=rehearsal-not-a-secret
GOOGLE_REDIRECT_URI=$API/oauth/google/callback
GITHUB_CLIENT_ID=Iv1.rehearsal
GITHUB_CLIENT_SECRET=rehearsal-not-a-secret
GITHUB_REDIRECT_URI=$API/oauth/github/callback"
printf '\nDISABLE_PING=true\n%s\n' "$OAUTH_ENV" >>"$WORK/.env"
cp "$WORK/.env" "$WORK/env.old"
sed -E "s#(lindesvard/openpanel-(api|dashboard|worker)):2\$#\1:$OLD_VERSION#; s#\\\$OP_WORKER_REPLICAS#1#" \
  "$HERE/$OLD_VERSION/docker-compose.template.yml" >"$WORK/docker-compose.old.yml"

# What the operator types into the environment panel for the new compose.
cat >"$WORK/v3.env" <<ENV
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

# ---------------------------------------------------------------- old version
section "$OLD_VERSION"
use_old
compose pull -q || die "could not pull the $OLD_VERSION stack"
start_sampler
started=$(now)
compose up -d --wait --wait-timeout 600 || die "$OLD_VERSION never became healthy"
took "$OLD_VERSION first start, migrations included" "$started"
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
pass "account, organization '$ORG_ID' and project '$PROJECT_ID' created"

DASHBOARD_ID="$(trpc_mutation "$JAR_OLD" dashboard.create "{\"name\":\"Rehearsal board\",\"projectId\":\"$PROJECT_ID\"}" | data .id)" || fail "dashboard.create"
if trpc_mutation "$JAR_OLD" report.create "{\"dashboardId\":\"$DASHBOARD_ID\",\"report\":{\"name\":\"Signup clicks\",\"chartType\":\"linear\",\"interval\":\"day\",\"range\":\"30d\",\"breakdowns\":[],\"series\":[{\"type\":\"event\",\"name\":\"signup_clicked\",\"segment\":\"event\",\"filters\":[]}]}}" | data .id >/dev/null; then pass "dashboard and report created"; else fail "report.create"; fi

say "Track responses: $(send_events signup_clicked 1 200)"
say "Track responses: $(send_events screen_view 201 400)"
say "Track responses: $(send_events purchase 401 500)"
wait_events signup_clicked 200 180
wait_events screen_view 200 120
wait_events purchase 100 120

# Bulk rows inserted directly, so the migrations have something to move.
started=$(now)
ch "INSERT INTO openpanel.events (name, device_id, profile_id, project_id, session_id, created_at, path) SELECT 'synthetic_event', concat('d', toString(number % 50000)), concat('p', toString(number % 50000)), '$PROJECT_ID', concat('s', toString(number % $BULK_SESSIONS)), now() - toIntervalSecond(86400 + number % 5184000), concat('/page/', toString(number % 200)) FROM numbers($BULK_EVENTS)" || fail "bulk events"
ch "INSERT INTO openpanel.sessions (id, project_id, profile_id, device_id, created_at, ended_at, sign, version) SELECT concat('s', toString(number)), '$PROJECT_ID', concat('p', toString(number % 50000)), concat('d', toString(number % 50000)), now() - toIntervalSecond(86400 + number % 5184000) AS begun, begun + toIntervalSecond(60), 1, 1 FROM numbers($BULK_SESSIONS)" || fail "bulk sessions"
took "bulk load of $BULK_EVENTS events and $BULK_SESSIONS sessions" "$started"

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

# ---------------------------------------------------------------- 5.2 stop writes and drain
section "drain"
say "Track responses: $(send_events drain_probe 1 1000)"
started=$(now)
compose stop op-dashboard op-api || die "could not stop api and dashboard"
wait_events drain_probe 1000 300
sleep 30
took "stop writes and drain the old queue" "$started"
for pattern in '*group_events*' '*buffer*'; do
  say "redis-cli --scan --pattern '$pattern' after draining (checklist 5.2):"
  redis --scan --pattern "$pattern" | while read -r key; do
    key="${key%$'\r'}"
    echo "$key $(redis type "$key" | tr -d '\r')"
  done | sort | head -40 | block
done
say "All keys left in Redis, by prefix:"
redis --scan | sed -E 's/:[^:]*\r?$//' | sort | uniq -c | sort -rn | head -20 | block
compose stop op-worker || die "could not stop the old worker"
CUTOFF="$(date -u '+%Y-%m-%d %H:%M:%S')"
snapshot >"$OUT_DIR/snapshot-old.txt"
say "Data before the upgrade:"; block <"$OUT_DIR/snapshot-old.txt"

# ---------------------------------------------------------------- 5.1 backup
section "backup"
started=$(now)
compose exec -T op-db pg_dump -U postgres -Fc -Z 6 postgres >"$BACKUP/op-db.dump" || die "pg_dump failed"
compose exec -T op-db pg_restore --list <"$BACKUP/op-db.dump" >"$WORK/dump.list" || fail "pg_restore --list cannot read the dump"
took "Postgres backup" "$started"
say "Pre-upgrade checks from checklist 5.1:"
pg_table 'SELECT count(*) AS legacy_totp_enabled FROM user_totp WHERE "enabledAt" IS NOT NULL; SELECT lower(email), array_agg(id) FROM users GROUP BY lower(email) HAVING count(*) > 1; SELECT count(*) AS pending_invites FROM invites WHERE "expiresAt" >= now();' | block

started=$(now)
last_save="$(redis LASTSAVE)"
sleep 1
redis BGSAVE >/dev/null || fail "BGSAVE"
for _ in $(seq 60); do [ "$(redis LASTSAVE)" != "$last_save" ] && break; sleep 1; done
docker cp "$(compose ps -q op-kv):/data/dump.rdb" "$BACKUP/op-kv.rdb" || die "no Redis dump"
took "Redis backup" "$started"

ch_volume_backup() {
  compose stop op-ch &&
    sudo tar -cf - -C "$(docker volume inspect -f '{{.Mountpoint}}' op_op-ch-data)" . | gzip -1 >"$BACKUP/op-ch.tar.gz" &&
    compose start op-ch
}
ch_sql_backup() { ch "BACKUP DATABASE openpanel TO File('$CH_BACKUP_FILE')"; }
started=$(now)
if [ "$CH_BACKUP" = cold ]; then
  ch_volume_backup || die "cold ClickHouse backup failed"
else
  if output="$(ch_sql_backup 2>&1)"; then
    pass "BACKUP DATABASE ... TO File works with the stock config"
  else
    fail "checklist 5.1 method B fails as written: $(grep -m1 -oE 'DB::Exception:.{0,200}' <<<"$output")"
    printf '<clickhouse>\n  <backups>\n    <allowed_path>/var/lib/clickhouse/backups/</allowed_path>\n  </backups>\n</clickhouse>\n' >"$WORK/clickhouse/backups.xml"
    sed -i 's|^\(\s*\)- ./clickhouse/init-db.sh:.*$|&\n\1- ./clickhouse/backups.xml:/etc/clickhouse-server/config.d/backups.xml:ro|' "$WORK/docker-compose.old.yml"
    compose up -d --wait op-ch || die "op-ch did not restart with the backups config"
    ch_sql_backup >/dev/null || die "backup fails even with backups.allowed_path set"
    note "works after adding backups.allowed_path in a config.d file and restarting op-ch"
  fi
  docker cp "$(compose ps -q op-ch):$CH_BACKUP_FILE" "$BACKUP/op-ch.zip" || die "could not copy the backup out"
  compose exec -T op-ch rm -f "$CH_BACKUP_FILE"
fi
took "ClickHouse backup ($CH_BACKUP)" "$started"
(cd "$BACKUP" && du -h -- *) | block
compose logs --no-color -t >"$OUT_DIR/logs/old.log" 2>&1

# ---------------------------------------------------------------- upgrade
section "switch and infrastructure"
started=$(now)
compose down || die "could not remove the $OLD_VERSION containers"
use_new
compose pull -q || die "could not pull the new stack"
took "pull new images" "$started"
started=$(now)
compose up -d --wait --wait-timeout 300 op-db op-kv op-ch op-rp || die "infrastructure with op-rp never became healthy"
took "op-db, op-kv, op-ch, op-rp healthy" "$started"

section "migrations"
started=$(now)
compose up -d --wait --wait-timeout 900 op-api || die "op-api never became healthy"
took "op-api healthy (Prisma migrations done)" "$started"
up_to_date=0
for _ in $(seq 450); do
  if compose logs --no-color op-api | grep -q "code migrations up to date"; then up_to_date=1; break; fi
  sleep 2
done
[ "$up_to_date" = 1 ] || die "no 'code migrations up to date' after 900s"
took "from starting op-api to 'code migrations up to date'" "$started"
pass "op-api alone, before worker and dashboard, finishes every migration"
say "Prisma (api log with timestamps):"
compose logs --no-color -t op-api | grep -E "Running migrations|migrations found|have been successfully applied|No pending" | block
say "Code migration durations:"
compose logs --no-color op-api | grep "code migration finished" | python3 -I -c 'import re,sys
for line in sys.stdin:
    name = re.search(r"\"migration\":\"([^\"]+)\"", line); ms = re.search(r"\"durationMs\":(\d+)", line)
    print(f"{name[1]}: {int(ms[1]) / 1000:.2f}s" if name and ms else line.rstrip())' | block
say "Messages from the better-auth migrations:"
compose logs --no-color op-api | grep -E "Users |Emails |Duplicate accounts|Credential accounts|Roles renamed|Creator memberships|Left for a manual" | sed -E 's/^[^|]*\| //' | block

section "worker and dashboard"
started=$(now)
compose up -d --wait --wait-timeout 300 op-worker op-dashboard op-proxy || die "worker or dashboard never became healthy"
took "op-worker and op-dashboard healthy" "$started"

section "verify"
say "Inline configs inside the containers:"
config_json="$(compose config --format json)"
check_config() { # service config target
  local expected actual
  expected="$(jq -r ".configs.$2.content" <<<"$config_json")"
  actual="$(compose exec -T "$1" cat "$3")"
  expect_eq "$2 at $3 matches the compose content" "$(sha256sum <<<"$expected" | cut -c1-12)" "$(sha256sum <<<"$actual" | cut -c1-12)"
}
check_config op-ch ch_config /etc/clickhouse-server/config.d/op-config.xml
check_config op-ch ch_user_config /etc/clickhouse-server/users.d/op-user-config.xml
check_config op-ch ch_init_db /docker-entrypoint-initdb.d/init-db.sh
check_config op-rp rp_bootstrap /etc/redpanda/.bootstrap.yaml
say "- init-db.sh mode: $(compose exec -T op-ch stat -c '%a %U' /docker-entrypoint-initdb.d/init-db.sh)"
if compose exec -T op-ch test -x /docker-entrypoint-initdb.d/init-db.sh; then pass "init-db.sh is executable"; else fail "init-db.sh is not executable"; fi

# init-db.sh only runs on an empty volume, which an upgrade never has.
fresh() { docker compose -p fresh --project-directory "$WORK" --env-file "$WORK/v3.env" -f "$WORK/docker-compose.v3.yml" "$@"; }
if fresh up -d --wait --wait-timeout 180 op-ch; then
  expect_eq "init-db.sh creates the database on an empty volume" openpanel "$(fresh exec -T op-ch clickhouse-client -q "SELECT name FROM system.databases WHERE name='openpanel'")"
  fresh logs --no-color op-ch | grep -i "init-db" | head -3 | block
else
  fail "a fresh op-ch with the inline configs never became healthy"
  fresh logs --no-color --tail=40 op-ch
fi
fresh down -v >/dev/null 2>&1

say "Health endpoints:"
{ compose exec -T op-api curl -s http://localhost:3000/healthcheck; echo; compose exec -T op-worker curl -s http://localhost:3000/healthz/ready; echo; compose exec -T op-rp rpk cluster health; } | block

prisma_new="$(pg 'SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL')"
say "- Prisma migrations: $PRISMA_OLD before, $prisma_new after, $((prisma_new - PRISMA_OLD)) new"
expect_eq "new Prisma migrations" 24 "$((prisma_new - PRISMA_OLD))"
if output="$(compose exec -T op-db psql -U postgres -v ON_ERROR_STOP=1 -c 'SELECT name, "createdAt" FROM code_migrations ORDER BY "createdAt" DESC LIMIT 20;' 2>&1)"; then
  pass "checklist 5.3 code_migrations query works"
else
  fail "checklist 5.3 queries code_migrations: $(head -1 <<<"$output") (the table is __code_migrations)"
fi
expected="$(compose exec -T op-api sh -c 'ls /app/packages/db/src/code-migrations | grep -E "^[0-9]+-.*\.ts$" | grep -v "\.test\.ts$"' | tr -d '\r' | sort)"
expect_eq "code migration files missing from __code_migrations" "" "$(comm -23 <(echo "$expected") <(pg 'SELECT name FROM __code_migrations' | sort))"
say "- code migration files in the image: $(wc -l <<<"$expected")"
say "Unfinished or failed ClickHouse mutations:"
ch "SELECT table, command, is_done, parts_to_do, latest_fail_reason FROM system.mutations WHERE is_done = 0 OR latest_fail_reason != ''" | block

JAR_NEW="$WORK/jar-new"
expect_eq "sign in with the old email and password" 200 "$(post_auth sign-in/email "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}" "$JAR_NEW")"
expect_eq "a wrong password is refused" 401 "$(post_auth sign-in/email "{\"email\":\"$EMAIL\",\"password\":\"wrong-password\"}" "$WORK/jar-wrong")"
users_before="$(pg 'SELECT count(*) FROM users')"
status="$(post_auth sign-up/email "{\"email\":\"stranger@example.test\",\"password\":\"$PASSWORD\",\"name\":\"A Stranger\",\"firstName\":\"A\",\"lastName\":\"Stranger\"}" "$WORK/jar-stranger")"
expect_eq "a stranger cannot register (HTTP $status)" "$users_before" "$(pg 'SELECT count(*) FROM users')"
expect_eq "a $OLD_VERSION session cookie is still signed in" "$ORG_ID" "$(trpc_query "$JAR_OLD" organization.list | data '[0].id')"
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
say "Track responses: $(send_events signup_clicked 1001 1100)"
wait_events signup_clicked 300 180
expect_eq "report query includes the new events" 300 "$(report_chart "$JAR_NEW")"
started=$(now)
say "Burst of 20000 events: $(send_events load_test 1 20000)"
wait_events load_test 20000 600
took "send and store 20000 events" "$started"
say "Topics:"; compose exec -T op-rp rpk topic list | block
expect_eq "events topic partitions" "$EXPECTED_PARTITIONS" "$(compose exec -T op-rp rpk topic list | awk '$1=="events"{print $2}')"
say "- sessions whose sum(sign) != 1: $(ch 'SELECT count() FROM (SELECT project_id, id, sum(sign) AS s FROM openpanel.sessions GROUP BY project_id, id HAVING s != 1)')"

section "upgraded idle"
STEADY_FROM="$(date -u '+%Y-%m-%dT%H:%M:%SZ')"
sleep "$STEADY_SECONDS"
expect_eq "worker ready" 200 "$(compose exec -T op-worker curl -s -o /dev/null -w '%{http_code}' http://localhost:3000/healthz/ready)"
groups="$(compose exec -T op-rp sh -c 'rpk group list | awk "NR>1{print \$2}" | xargs -r rpk group describe')"
grep -E "^GROUP|STATE|MEMBERS|TOTAL-LAG" <<<"$groups" | block
expect_eq "consumer lag" 0 "$(awk '/TOTAL-LAG/{sum+=$2; n++} END{if(n) print sum; else print "no group"}' <<<"$groups")"
say "Restarts and OOM kills:"; container_health | block
if container_health | grep -qvE 'restarts=0 oom=false status=running'; then fail "a container restarted, was OOM killed or is not running"; else pass "no restarts or OOM kills"; fi
compose logs --no-color --since "$STEADY_FROM" | grep -E "$ERROR_PATTERN" >"$OUT_DIR/logs/steady-errors.log"
steady_errors="$(wc -l <"$OUT_DIR/logs/steady-errors.log")"
if [ "$steady_errors" = 0 ]; then pass "no error lines in ${STEADY_SECONDS}s of idling"; else
  fail "$steady_errors error lines in ${STEADY_SECONDS}s of idling"
  head -c 4000 "$OUT_DIR/logs/steady-errors.log" | block
fi
compose logs --no-color | grep -E "$ERROR_PATTERN" >"$OUT_DIR/logs/upgrade-errors.log"
say "Error lines since the upgrade started: $(wc -l <"$OUT_DIR/logs/upgrade-errors.log")"
head -c 4000 "$OUT_DIR/logs/upgrade-errors.log" | block
say "Volume sizes:"; volume_sizes | block
say "ClickHouse tables (size, rows):"; ch_table_sizes | block
ch 'DROP TABLE IF EXISTS openpanel.sessions_20261019'
say "Volume sizes after DROP TABLE sessions_20261019:"; volume_sizes | block
say "Image sizes, unpacked (sum of layers):"
for image in $(compose config --images | sort -u); do
  echo "$image $(docker history --human=false --format '{{.Size}}' "$image" | awk '{s+=$1} END {printf "%.0f MB", s/1000000}') $(docker image inspect -f '{{if .RepoDigests}}{{index .RepoDigests 0}}{{end}}' "$image" | sed 's/.*@//')"
done | block

section "empty strings"
sed -i -E 's/^((GOOGLE|GITHUB)_[A-Z_]+)=.*/\1=/' "$WORK/v3.env"
if compose up -d --wait --wait-timeout 300 op-api op-worker op-dashboard; then
  say "Empty variables in the api container:"
  compose exec -T op-api env | grep -E '^[A-Z_]+=$' | sort | block
  pass "stack healthy with those variables set to empty strings"
  expect_eq "password sign-in with empty OAuth variables" 200 "$(post_auth sign-in/email "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}" "$WORK/jar-empty")"
else
  fail "stack not healthy with empty OAuth variables"
  compose logs --no-color --tail=60 op-api
fi
compose logs --no-color -t >"$OUT_DIR/logs/new.log" 2>&1

# ---------------------------------------------------------------- 5.4 rollback, case B
section "rollback"
rollback_started=$(now)
compose stop op-dashboard op-worker op-api op-rp || die "could not stop the new apps"
started=$(now)
pg_scratch() { compose exec -T op-db psql -U postgres -d template1 -v ON_ERROR_STOP=1 -c "$1" >/dev/null; }
pg_scratch 'CREATE DATABASE scratch TEMPLATE postgres'
compose exec -T op-db pg_restore -U postgres -d scratch --clean --if-exists <"$BACKUP/op-db.dump" >"$OUT_DIR/logs/restore-without-rebuild.log" 2>&1
note "pg_restore --clean over the upgraded database, without recreating it: exit $?, $(grep -c 'error:' "$OUT_DIR/logs/restore-without-rebuild.log") errors; $(grep -m2 'error:' "$OUT_DIR/logs/restore-without-rebuild.log" | tr '\n' ' ')"
pg_scratch 'DROP DATABASE scratch'
pg_scratch 'DROP DATABASE postgres WITH (FORCE)' && pg_scratch 'CREATE DATABASE postgres' || die "could not recreate the database"
compose exec -T op-db pg_restore -U postgres -d postgres --clean --if-exists <"$BACKUP/op-db.dump" || fail "pg_restore into the recreated database reported errors"
took "Postgres restore" "$started"
compose down || die "could not remove the new containers"

volume_shell() { docker run --rm -v "op_$1:/v" -v "$BACKUP:/b:ro" alpine:3 sh -c "$2"; }
started=$(now)
volume_shell op-kv-data 'rm -rf /v/appendonlydir && cp /b/op-kv.rdb /v/dump.rdb && chown 999:1000 /v/dump.rdb' || die "Redis restore failed"
took "Redis restore" "$started"
docker volume rm op_op-rp-data >/dev/null || fail "could not delete the op-rp volume"

cp "$WORK/env.old" "$WORK/.env"
use_old
started=$(now)
if [ "$CH_BACKUP" = cold ]; then
  volume_shell op-ch-data 'find /v -mindepth 1 -delete && tar -C /v -xzf /b/op-ch.tar.gz' || die "ClickHouse restore failed"
else
  compose up -d --wait op-ch || die "op-ch did not start for the restore"
  compose exec -T -u root op-ch mkdir -p "$(dirname "$CH_BACKUP_FILE")"
  docker cp "$BACKUP/op-ch.zip" "$(compose ps -q op-ch):$CH_BACKUP_FILE" || die "could not copy the backup in"
  compose exec -T -u root op-ch chown -R clickhouse:clickhouse "$(dirname "$CH_BACKUP_FILE")"
  ch 'DROP DATABASE openpanel SYNC' || die "could not drop the upgraded database"
  ch "RESTORE DATABASE openpanel FROM File('$CH_BACKUP_FILE')" || die "RESTORE DATABASE failed"
fi
took "ClickHouse restore ($CH_BACKUP)" "$started"
started=$(now)
compose up -d --wait --wait-timeout 600 || die "$OLD_VERSION did not come back"
took "$OLD_VERSION healthy again" "$started"
took "whole rollback, including the trial restore" "$rollback_started"

JAR_BACK="$WORK/jar-back"
trpc_mutation "$JAR_BACK" auth.signInEmail "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}" >/dev/null
expect_eq "sign in works after rollback" "$ORG_ID" "$(trpc_query "$JAR_BACK" organization.list | data '[0].id')"
snapshot >"$OUT_DIR/snapshot-rollback.txt"
compare_snapshot "$OUT_DIR/snapshot-rollback.txt" "after rollback"
expect_eq "report query after rollback" "$CHART_OLD" "$(report_chart "$JAR_BACK")"
say "Track responses: $(send_events after_rollback 1 50)"
wait_events after_rollback 50 180
compose logs --no-color -t >"$OUT_DIR/logs/rollback.log" 2>&1

section "memory"
memory_table | tee -a "$REPORT"

section "result"
if [ "$FAILED" = 0 ]; then say "All checks passed."; else say "Some checks failed."; fi
exit "$FAILED"
