#!/usr/bin/env bash
# Full API validation run on DMC, 18 Dec 2026 - one file at a time (server is slow).
# Usage: bash scratch/api-run-18dec.sh <group>     groups: setup core supplier agent contract other platform reservation journeys package resource accounts
set -u
cd "$(dirname "$0")/.."
OUT=reports/API/dmc/run-18dec
mkdir -p "$OUT"
export ALLOW_DMC_WRITES=1
export RUN_STAMP=${RUN_STAMP:-$(date +%H%M%S | tr 0123456789 KLMNPQRSTV)}

case "$1" in
  setup)       FILES="tests/api/setup/dmc-own-records.spec.ts" ;;
  core)        FILES="$(ls tests/api/core/*.spec.ts) tests/api/validation/core-validation.spec.ts" ;;
  supplier)    FILES="$(ls tests/api/supplier/*.spec.ts)" ;;
  agent)       FILES="$(ls tests/api/agent/*.spec.ts)" ;;
  contract)    FILES="$(ls tests/api/contract/*.spec.ts)" ;;
  other)       FILES="$(ls tests/api/other/*.spec.ts)" ;;
  # api-auth is never run on DMC (wrong-password logins could lock the account)
  platform)    FILES="$(ls tests/api/platform/*.spec.ts | grep -v api-auth)" ;;
  reservation) FILES="$(ls tests/api/reservation/*.spec.ts)" ;;
  journeys)    FILES="tests/api/journeys/booking-journeys.spec.ts" ;;
  package)     FILES="$(ls tests/api/package/*.spec.ts)" ;;
  resource)    FILES="$(ls tests/api/resource/*.spec.ts)" ;;
  accounts)    FILES="$(ls tests/api/accounts/*.spec.ts)" ;;
  *) echo "unknown group $1"; exit 2 ;;
esac

for f in $FILES; do
  name=$(basename "$f" .spec.ts)
  echo "=== $(date +%H:%M:%S) $name"
  PLAYWRIGHT_JSON_OUTPUT_NAME="$OUT/$name.json" npx playwright test "$f" --project=api --workers=${WORKERS:-2} \
    --reporter=json,line > "$OUT/$name.log" 2>&1
  node -e "
    const r=require('./$OUT/$name.json').stats;
    console.log('    passed',r.expected,'failed',r.unexpected,'flaky',r.flaky,'skipped',r.skipped,'('+Math.round(r.duration/1000)+'s)')" 2>/dev/null \
    || tail -5 "$OUT/$name.log"
done
echo "=== $(date +%H:%M:%S) group $1 done"
