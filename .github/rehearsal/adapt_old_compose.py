"""Turns the 2.3.0 compose template on stdin into the install being upgraded:
no published ports, ClickHouse configured by directory mounts and Redis behind a
password. Each replaced text must be present, so a changed template fails here."""

import sys

REPLACEMENTS = [
    ('    ports:\n      - "80:80"\n      - "443:443"\n', ""),
    (
        "      - ./clickhouse/clickhouse-config.xml:/etc/clickhouse-server/config.d/op-config.xml:ro\n"
        "      - ./clickhouse/clickhouse-user-config.xml:/etc/clickhouse-server/users.d/op-user-config.xml:ro\n"
        "      - ./clickhouse/init-db.sh:/docker-entrypoint-initdb.d/init-db.sh:ro\n",
        "      - ./clickhouse/config.d:/etc/clickhouse-server/config.d:ro\n"
        "      - ./clickhouse/users.d:/etc/clickhouse-server/users.d:ro\n"
        "      - ./clickhouse/1_init-db.sql:/docker-entrypoint-initdb.d/1_init-db.sql:ro\n",
    ),
    (
        '    command: ["redis-server", "--maxmemory-policy", "noeviction"]\n',
        '    command: ["redis-server", "--maxmemory-policy", "noeviction", "--requirepass", "${REDIS_PASSWORD}"]\n'
        "    environment:\n      - REDIS_PASSWORD=${REDIS_PASSWORD}\n",
    ),
    (
        'test: ["CMD-SHELL", "redis-cli ping"]',
        'test: ["CMD-SHELL", "redis-cli --no-auth-warning -a \\"$$REDIS_PASSWORD\\" ping | grep -q PONG"]',
    ),
]

text = sys.stdin.read()
for old, new in REPLACEMENTS:
    if old not in text:
        sys.exit(f"the template no longer contains: {old!r}")
    text = text.replace(old, new, 1)
sys.stdout.write(text)
