#!/bin/sh
set -e

echo "Applying database schema..."
npx prisma db push --skip-generate --accept-data-loss

if [ "${SEED_ON_START}" = "true" ]; then
  echo "Seeding database..."
  node dist/seed.js || echo "Seed skipped or failed (database may already be seeded)"
fi

echo "Starting API server..."
exec node dist/index.js
