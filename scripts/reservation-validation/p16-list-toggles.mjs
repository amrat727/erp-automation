// 30 Dec READ-ONLY: Closed and Storefront look like on/off toggles that stack with the other quick filters - check each alone and combined.
import { start, clean } from './p16-common.mjs';
import fs from 'fs';
const { browser, page, vis, sh, log } = await start(1500, 1000);
const out = {};
const waitRows = async () => { await page.waitForTimeout(3000); for (let i = 0; i < 20; i++) { if (!(await vis(page.locator('main .MuiSkeleton-root')).count())) break; await page.waitForTimeout(1000); } };
const pager = async () => clean(await vis(page.locator('main')).last().evaluate(m => { const t = m.innerText; const a = t.match(/\d+–\d+ of \d+/); return a ? a[0] : '?'; }));
const qb = n => page.locator('main button').filter({ hasText: new RegExp('^' + n + '$') }).first();
const state = () => page.locator('main button').filter({ hasText: /^(All|Arriving Today|Arriving in 7 Days|Travelling Now|Closed|Storefront)$/ }).evaluateAll(e => e.map(x => `${x.innerText.trim()}:${x.getAttribute('aria-pressed') ?? ''}${/selected|active|contained/i.test(x.className) ? '*' : ''}`));
const rows = async () => (await vis(page.locator('main tbody tr')).allInnerTexts()).map(t => t.replace(/\s+/g, ' ').slice(0, 120)).slice(0, 8);
await page.goto('/reservations'); await vis(page.getByRole('button', { name: /Add Reservation/ })).first().waitFor({ timeout: 150000 }); await page.waitForTimeout(4000);
const ca = vis(page.getByRole('button', { name: 'Clear All Filters' })).first(); if (await ca.count()) { await ca.click(); await waitRows(); }
out.initial = { state: await state(), pager: await pager() };
const tryIt = async (k, clicks) => { for (const c of clicks) { await qb(c).click(); await waitRows(); } out[k] = { state: await state(), pager: await pager(), rows: await rows() }; await sh('toggle-' + k, false); fs.writeFileSync('scratch/res29/p16-list-toggles.json', JSON.stringify(out, null, 1)); };
await tryIt('storefrontOn', ['Storefront']);
await tryIt('storefrontOff', ['Storefront']);
await tryIt('closedOn', ['Closed']);
await tryIt('closedPlusStorefront', ['Storefront']);
await tryIt('closedOff_storefrontOff', ['Closed', 'Storefront']);
await tryIt('arriving7_plus_storefront', ['Arriving in 7 Days', 'Storefront']);
await tryIt('back', ['Storefront', 'All']);
out.blocked = log; fs.writeFileSync('scratch/res29/p16-list-toggles.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
await browser.close();
