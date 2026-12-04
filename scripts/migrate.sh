#!/bin/sh
# Applies Prisma migrations (prisma/migrations) to $DATABASE_URL.
#
# One-time baseline: databases created earlier with `prisma db push` have tables but
# no migration history (Prisma error P3005). If — and only if — the live schema is
# identical to the baseline (prisma/baseline/0_init.schema.prisma), 0_init is marked
# as applied and the later migrations run. Any difference stops the start-up instead
# of guessing; nothing is dropped or reset.
set -eu

cd "$(dirname "$0")/.."
PRISMA="${PRISMA_BIN:-./node_modules/.bin/prisma}"
BASELINE_SCHEMA="prisma/baseline/0_init.schema.prisma"

if out=$($PRISMA migrate deploy 2>&1); then
  echo "$out"
  exit 0
fi
echo "$out"

if ! echo "$out" | grep -q "P3005"; then
  echo "migrate.sh: prisma migrate deploy failed (see above)." >&2
  exit 1
fi

echo "migrate.sh: database has tables but no migration history; comparing with the baseline..."
set +e
$PRISMA migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel "$BASELINE_SCHEMA" --exit-code >/dev/null 2>&1
diff_status=$?
set -e

if [ "$diff_status" -ne 0 ]; then
  echo "migrate.sh: REFUSING to baseline: the live schema differs from 0_init (exit $diff_status)." >&2
  echo "migrate.sh: SQL that would turn the live schema into the baseline:" >&2
  $PRISMA migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel "$BASELINE_SCHEMA" --script >&2 || true
  echo "migrate.sh: take a backup, reconcile by hand, then run: prisma migrate resolve --applied 0_init" >&2
  exit 1
fi

echo "migrate.sh: live schema matches the baseline; marking 0_init as applied."
$PRISMA migrate resolve --applied 0_init
$PRISMA migrate deploy
