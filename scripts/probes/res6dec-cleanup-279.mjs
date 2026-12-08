// 6 Dec 2026 (WRITE, e2e test-data cleanup only): cancel QA booking 000279 ("QA Auto Lead NRSPTS") and block QA agent 518 ("QA Auto Agent E2E NRSPTS"),
// left open when TC-E2E-07 / afterAll failed. Each record is checked to be the QA one before anything is sent.
import { open } from '../lib/probe-lib.mjs';
const log = [];
const { browser, page } = await open({ log, allowWrites: true });
await page.setViewportSize({ width: 1500, height: 950 });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
// 1) reservation 279
await page.goto('/reservations/279'); await page.waitForTimeout(9000);
const head = clean(await page.locator('main').innerText());
if (!head.includes('000279') || !head.includes('QA Auto Lead NRSPTS')) { console.log('NOT the QA booking - stop'); await browser.close(); process.exit(1); }
const st = page.locator('main [aria-label="Change reservation status"] button').first();
console.log('status before:', clean(await st.innerText()));
if (!/Cancelled/.test(await st.innerText())) {
  await st.click(); await page.waitForTimeout(1000);
  await page.getByRole('menuitem', { name: 'Cancelled', exact: true }).click(); await page.waitForTimeout(4000); await page.locator('.MuiDialog-paper:visible').last().getByText('Every product below').waitFor({ timeout: 30000 });
  const dlg = page.locator('.MuiDialog-paper:visible, [role=dialog]:visible').last();
  console.log('dialog:', clean(await dlg.innerText()).slice(0, 600));
  const done = page.waitForResponse(r => /\/reservations\/279\/itinerary\/status/.test(r.url()) && r.request().method() === 'PUT' && !/"preview":true/.test(r.request().postData() || ''), { timeout: 60000 });
  await dlg.getByRole('button', { name: /^Save \d+ change/ }).click();
  const r = await done; console.log('cancel PUT', r.status(), (await r.text()).slice(0, 300));
  await page.waitForTimeout(3000); await page.reload(); await page.waitForTimeout(8000);
  console.log('status after:', clean(await page.locator('main [aria-label="Change reservation status"] button').first().innerText()));
}
// 2) agent 518
await page.goto('/agents/518/overview'); await page.waitForTimeout(8000);
const title = (await page.getByRole('tab').first().innerText()).trim();
if (!/QA Auto Agent E2E NRSPTS/.test(title)) { console.log('NOT the QA agent - stop:', title); await browser.close(); process.exit(1); }
await page.locator('main').getByRole('button', { name: 'Edit', exact: true }).first().click(); await page.waitForTimeout(2000);
await page.locator('main input[value="Approved"], main input[value="On hold"], main input[value="On Hold"], main input[value="Blocked"]').first().click();
await page.getByRole('option', { name: 'Blocked', exact: true }).click();
const save = page.locator('main').getByRole('button', { name: 'Save', exact: true }).last();
if (await save.isEnabled()) { const d = page.waitForResponse(r => /\/agent\/agents\/518$/.test(r.url()) && r.request().method() === 'PUT', { timeout: 30000 }); await save.click(); console.log('agent PUT', (await d).status()); }
else { console.log('agent already Blocked'); await page.locator('main').getByRole('button', { name: 'Cancel', exact: true }).last().click(); }
console.log('WRITES:', JSON.stringify(log.map(l => l.slice(0, 220))));
await browser.close();
