import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log });
await page.setViewportSize({ width: 1500, height: 950 });
await page.goto('/dashboard'); await page.waitForTimeout(8000); await page.goto('/pricing-rules'); await page.waitForTimeout(15000); console.log('SIDE', (await page.locator('nav, aside').first().innerText()).replace(/s+/g, ' ').slice(0, 900));
console.log(page.url()); console.log((await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 900));
const crumbs = await page.locator('nav a[href="/pricing-rules"], a[href="/pricing-rules"]').evaluateAll(es => es.map(e => { const out = []; let n = e; for (let i = 0; i < 8 && n; i++, n = n.parentElement) { const t = n.previousElementSibling?.innerText; if (t) out.push(t.split('\n')[0]); } return e.innerText + ' <- ' + out.join(' <- '); }));
console.log('MENU', JSON.stringify(crumbs));
await page.screenshot({ path: '' + (process.env.SHOT || 'screenshots/dmc8dec/pricing-rules.png') + '' });
console.log('BLOCKED', JSON.stringify(log)); await browser.close();
