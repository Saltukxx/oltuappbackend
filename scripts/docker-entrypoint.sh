#!/bin/sh
# Container start: apply migrations, then run the API.
# Sample data is never loaded here (see `npm run db:seed`, development only).
set -eu

echo "Applying database migrations..."
./scripts/migrate.sh

echo "Starting API server..."
exec node dist/index.js
