// READ-ONLY: B2B portal as Sahil: find the "act on behalf" switch (header / profile menu) and dump what is offered. Writes blocked.
import { b2b } from '../lib/b2b-lib.mjs';
import fs from 'fs';
const { browser, page } = await b2b(); await page.setViewportSize({ width: 1500, height: 1200 });
const clean = s => s.replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n').trim();
const vis = l => l.filter({ visible: true }); const out = {};
const shot = n => page.screenshot({ path: `reports/Agent-Validation/shots/${n}.png`, fullPage: true });
try {
  await page.goto('/'); await page.waitForTimeout(9000); out.home = page.url(); if (/login/.test(page.url())) throw Error('portal session expired');
  out.headerButtons = [...new Set(await page.locator('header button, header a').evaluateAll(e => e.map(x => (x.getAttribute('aria-label') || x.innerText || '').trim())))].filter(Boolean).slice(0, 40);
  out.behalfHits = (await vis(page.getByText(/behalf|act as|switch agent|sign in as/i)).allInnerTexts()).map(clean).slice(0, 10);
  await shot('p12-portal-home');
  await page.getByRole('button', { name: 'Account menu' }).first().click().catch(() => {}); await page.waitForTimeout(2500);
  out.menu = clean(await vis(page.locator('[role=menu], [role=dialog], .MuiPopover-paper, .MuiMenu-paper, [data-radix-popper-content-wrapper]')).last().innerText().catch(() => 'no menu')).slice(0, 1200); await shot('p12-portal-menu');
} catch (e) { out.error = String(e).slice(0, 300); await shot('p12-portal-error'); }
fs.writeFileSync('scratch/agt23/p12.json', JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
await browser.close();
