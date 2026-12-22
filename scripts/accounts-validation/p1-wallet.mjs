// WRITE (empty setup, user OK): Agent Wallet vs GL > Setup. Then READ /servicetypeaccounts.
import { session, pick, typeDate, shot, addToBook } from './post-lib.mjs';
import { buttons } from '../../scripts/lib/probe-lib.mjs';
const { browser, page, log } = await session();
try {
  await page.goto('/walletposting'); await page.waitForTimeout(10000);
  await page.getByRole('button', { name: 'Setup' }).click(); await page.waitForTimeout(4000);
  const d = page.locator('[role=dialog]:visible').last();
  await pick(page, d.getByPlaceholder('Select agent deposit account'), '2200', /^2200/);
  await pick(page, d.getByPlaceholder('Select wallet receipts bank account'), '1110', /^1110/);
  await pick(page, d.getByPlaceholder('Select wallet adjustment account'), '4900', /^4900/);
  await typeDate(page, d.getByPlaceholder('DD MMM YYYY'), '23 Dec 2026');
  await d.screenshot({ path: 'reports/Accounts-Validation/shots/p1-wallet-setup-form.png' });
  const rp = page.waitForResponse(r => !/ai\//.test(r.url()) && ['POST', 'PUT'].includes(r.request().method()) && /pilottest|apiproxy/.test(r.url()), { timeout: 90000 });
  await d.getByRole('button', { name: 'Save' }).click(); const r = await rp; console.log('SAVE', r.status(), r.url().replace(/^.*\.(dev|net)/, ''), (await r.text()).slice(0, 400));
  await page.waitForTimeout(8000); await shot(page, 'p1-wallet-after');
  console.log('WALLET AFTER', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 1200));
  if (r.status() < 300) addToBook({ event: 'SETUP', type: 'Agent Wallet vs GL setup', number: 'deposit 2200, bank 1110, adjustment 4900, go-live 23 Dec 2026', lines: [] });
} catch (e) { console.log('ERR', String(e).split('\n')[0]); await shot(page, 'p1-wallet-error'); }
await page.goto('/servicetypeaccounts'); await page.waitForTimeout(10000);
console.log('SERVICE ACCOUNTS', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 1500));
console.log('BTNS', (await buttons(page)).join(' / '));
await page.screenshot({ path: 'reports/Accounts-Validation/shots/p0-serviceaccounts.png', fullPage: true });
await browser.close();
