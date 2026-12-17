import { defineConfig, devices } from '@playwright/test';
import { BASE_URL } from './env'; // loads .env (ERP_USERNAME etc.) and the system addresses

// ONE letters-only tag per run for test data names (workers inherit it, so it never changes mid-run)
if (!process.env.RUN_STAMP) process.env.RUN_STAMP = Date.now().toString().slice(-6).split('').map(d => 'KLMNPQRSTV'[Number(d)]).join('');

const CI = !!process.env.CI;
const wide = { ...devices['Desktop Chrome'], viewport: { width: 1500, height: 950 } };

/*
 * Playwright settings for the whole project.
 * Every ERP module is its own "project":  npm run test:<module>   (see package.json)
 * Test kinds are picked by FILE NAME:
 *   *-ui / *-forms / consistency / *-evidence  -> read-only (saves blocked)
 *   *-crud / *-rules / *-actions / *-cleanup   -> real saves on "QA Auto ..." data, cleaned up at the end
 * Tags in test titles:  @smoke = "the screen opens and shows its main parts" (npm run test:smoke)
 */
export default defineConfig({
  testDir: './tests',          // where test files live
  outputDir: 'test-results',   // ONE folder for traces / videos / screenshots of failed tests (git-ignored)
  timeout: 120_000,            // max time per test (2 min - the server is slow)
  expect: { timeout: 20_000 }, // each expect() keeps retrying for up to 20s before failing
  retries: CI ? 1 : 0,         // CI: one retry so a slow-server hiccup is reported as "flaky", not failed
  workers: CI ? 2 : undefined, // CI: gentle on the shared test server
  reporter: CI
    ? [['html', { open: 'never' }], ['list'], ['junit', { outputFile: 'test-results/junit.xml' }]]
    : [['html', { open: 'never' }], ['list']],
  use: {
    baseURL: BASE_URL,                      // tests use page.goto('/suppliers')
    screenshot: process.env.SHOT_ALL ? 'on' : 'only-on-failure',   // save a picture when a test fails (SHOT_ALL=1: after every test, for fix evidence)
    video: process.env.PW_CHANNEL ? 'off' : 'retain-on-failure',   // save a video when a test fails (off in live-watch runs: no ffmpeg for installed Chrome)
    trace: 'retain-on-failure',             // save a step-by-step trace when a test fails
    // Slow motion for watching: set SLOWMO=800 to pause 0.8s between every action
    launchOptions: { slowMo: Number(process.env.SLOWMO || 0) },
    // Watch live in the installed Google Chrome: set PW_CHANNEL=chrome and run with --headed
    ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}),
  },
  projects: [
    // 1) Login tests - they log in themselves
    { name: 'login', testDir: './tests/login', use: { ...devices['Desktop Chrome'] } },
    // 2) Logs in once as sahil and saves the session (every module below starts logged in, see fixtures.ts)
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    { name: 'new-setup', testMatch: /new-company.setup.ts/ },   // 7 Dec: login to the NEW real-data company
    // 3) ERP modules
    { name: 'core', testDir: './tests/core', dependencies: ['setup'], use: { ...devices['Desktop Chrome'] } },
    { name: 'system', testDir: './tests/system', dependencies: ['setup'], use: { ...devices['Desktop Chrome'] } },   // Core > System: Users, Restriction Groups, Configurations, Data Retention, Help
    { name: 'supplier', testDir: './tests/supplier', dependencies: ['setup'], use: wide },
    { name: 'agent', testDir: './tests/agent', dependencies: ['setup'], use: wide },
    { name: 'contracts', testDir: './tests/contracts', dependencies: ['setup'], use: wide },
    { name: 'package', testDir: './tests/package', dependencies: ['setup'], use: wide },
    { name: 'quotes', testDir: './tests/quotes', dependencies: ['setup'], use: wide },
    { name: 'reservation', testDir: './tests/reservation', dependencies: ['setup'], use: wide },
    { name: 'operations', testDir: './tests/operations', dependencies: ['setup'], use: wide },   // Resource Assignment & Operations BRD (Dec 2026)
    { name: 'crm', testDir: './tests/crm', dependencies: ['setup'], use: wide },           // Enquiries, Amendment Requests, Feedback
    { name: 'insights', testDir: './tests/insights', dependencies: ['setup'], use: wide },  // Dashboard, Reports, Playground
    { name: 'portal-cms', testDir: './tests/portal-cms', dependencies: ['setup'], use: wide }, // Portal CMS, Company, Product Search
    { name: 'e2e', testDir: './tests/e2e', dependencies: ['setup'], use: wide }, // cross-module business journeys (REAL bookings, cleaned up)
    // API tests: no browser, no setup project - they log in through POST /auth/login themselves
    { name: 'api', testDir: './tests/api', use: {} },
    // 4) cross-module: every module must Add / Edit / Deactivate and show errors the way Core does
    { name: 'consistency', testDir: './tests/consistency', dependencies: ['setup'], use: wide },
  ],
});
