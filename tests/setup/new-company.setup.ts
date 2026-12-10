import { test as setup, expect } from '@playwright/test';
import fs from 'fs';
import { LoginPage } from '../../pages/LoginPage';

/*
 * 7 Dec 2026: logs in to the NEW real-data company (NEW_COMPANY_CODE / NEW_USERNAME / NEW_PASSWORD in .env)
 * and saves the session to playwright/.auth/new-session.json. Probes use it with SESSION_FILE=playwright/.auth/new-session.json.
 */
export const NEW_SESSION_FILE = 'playwright/.auth/new-session.json';

setup('log in to the new company and save session', async ({ page }) => {
  setup.setTimeout(180_000);
  const login = new LoginPage(page);
  await login.open();
  const res = await login.login(process.env.NEW_COMPANY_CODE!, process.env.NEW_USERNAME!, process.env.NEW_PASSWORD!);
  expect(res.status(), 'login to the new company must succeed').toBe(200);
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 90_000 });
  fs.mkdirSync('playwright/.auth', { recursive: true });
  fs.writeFileSync(NEW_SESSION_FILE, await page.evaluate(() => JSON.stringify(sessionStorage)));
});
