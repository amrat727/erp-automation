// 8 Dec 2026 (READ-ONLY, NEW company): open the first Personnel row's edit form and print what it shows.
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
const clean = s => (s || '').replace(/[\s​]+/g, ' ').trim();
await page.goto('/resources/personnel'); await page.waitForTimeout(9000);
console.log('LIST:', clean(await page.locator('main').innerText()).slice(0, 300));
await page.getByText('Imran Qureshi').first().click().catch(e => console.log('no row', e.message)); await page.waitForTimeout(3000);
const edit = page.locator('main').getByRole('button', { name: /edit/i }).first(); if (await edit.count()) { await edit.click(); await page.waitForTimeout(3000); }
const d = page.locator('.MuiDialog-paper:visible, .MuiDrawer-paper:visible').last(); const host = (await d.count()) ? d : page.locator('main');
console.log('FORM:', clean(await host.innerText()).slice(0, 1500));
await page.screenshot({ path: 'screenshots/acct7dec/new-personnel-imran.png', fullPage: true });
console.log('BLOCKED WRITES:', JSON.stringify(log)); await browser.close();
