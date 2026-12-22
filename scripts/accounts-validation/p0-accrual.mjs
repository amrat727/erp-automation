// READ ONLY: Payables Accrual + Agent Wallet vs GL (writes blocked)
import { open, buttons } from '../../scripts/lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
for (const u of ['/payablesaccrual', '/walletposting']) {
  await page.goto(u); await page.waitForTimeout(10000);
  console.log('PAGE', u, (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 1500));
  console.log('BTNS', (await buttons(page)).join(' / '));
  console.log('INPUTS', (await page.locator('main input:visible').evaluateAll(es => es.map(e => (e.getAttribute('placeholder') || '') + '/' + (e.getAttribute('aria-label') || '') + '=' + e.value))).join(' ; ').slice(0, 600));
  await page.screenshot({ path: `reports/Accounts-Validation/shots/p0${u.replace('/', '-')}.png`, fullPage: true });
}
await browser.close();
