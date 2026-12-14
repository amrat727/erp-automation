import { test } from './api-fixtures';

/*
 * Guard for API spec files that SAVE data (create / edit / post receipts) in the logged-in company.
 * The company in .env is DMC, the user's REAL working company, so these files are OFF by default.
 * Turn them on for one approved run only:   $env:ALLOW_DMC_WRITES = '1'; npx playwright test <file> --project=api
 * Before turning it on: tell the owner what the file will create and get an OK for that batch.
 * The read-only copies (*-reads.spec.ts) always run.
 */
export const WRITES_ON = process.env.ALLOW_DMC_WRITES === '1';

/** call once at the top of a spec file that writes */
export function skipUnlessWritesAllowed() {
  test.skip(!WRITES_ON, 'Saves data in the company - off by default. Run with ALLOW_DMC_WRITES=1 only after the owner OKs this batch.');
}

/**
 * Files that leave MANY permanent records named with a test prefix (bulk / volume / odd-character names).
 * DMC holds real data and records can only be switched off, never deleted, so these stay off on DMC
 * (decided 14 Dec; their checks are covered with realistic records by tests/api/validation/core-validation.spec.ts).
 * Turn on only on a throw-away company:   $env:ALLOW_BULK_RECORDS = '1'
 */
export function skipUnlessBulkRecordsAllowed() {
  test.skip(process.env.ALLOW_BULK_RECORDS !== '1', 'Leaves many permanent test-named records - not run on DMC (real data). Set ALLOW_BULK_RECORDS=1 only on a throw-away company.');
}
