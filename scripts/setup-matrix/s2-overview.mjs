// WRITE (own supplier 603): Overview > Edit > realistic details + status Approved > Save.
import { session, shot, clean, toast } from './lib.mjs';
import fs from 'fs';
const ID = 603; const vis = l => l.filter({ visible: true });
const { browser, page, api } = await session({ allowWrites: true }); await page.setViewportSize({ width: 1500, height: 1300 });
const field = (label, tag = 'input') => vis(page.locator(`xpath=//main//*[normalize-space(text())="${label}"]/following::${tag}[1]`)).first();
const out = {};
try {
  await page.goto(`/suppliers/${ID}/overview`); await page.waitForTimeout(9000);
  await vis(page.getByRole('button', { name: 'Edit', exact: true })).last().click(); await page.waitForTimeout(3000);
  const V = [['Legal name', 'Al Ras Heritage Hospitality LLC'], ['Website', 'https://www.alrasheritageinn.ae'], ['Email', 'amratchoudhary727+alras.reservations@gmail.com'], ['Phone', '+971 4 226 1180'],
    ['Latitude', '25.2689'], ['Longitude', '55.2961'], ['Nearest airport', 'DXB'], ['Airport distance (km)', '7'], ['City centre (km)', '2']];
  for (const [l, v] of V) { const f = field(l); await f.fill(v).catch(e => out['miss_' + l] = String(e).slice(0, 80)); }
  await field('Street address', 'textarea').fill('Al Ras Road, near the Spice Souk, Deira, Dubai').catch(e => out.missStreet = 1);
  await field('Included', 'textarea').fill('Wi-Fi, daily housekeeping, breakfast when booked on BB').catch(() => out.missInc = 1);
  await field('Not included', 'textarea').fill('Dubai Tourism Dirham fee (paid at the hotel), parking').catch(() => out.missExc = 1);
  await vis(page.locator('main').last().getByRole('button', { name: 'Approved', exact: true })).first().click(); await page.waitForTimeout(1200);
  await shot(page, 's2-overview-filled');
  await vis(page.getByRole('button', { name: 'Save', exact: true })).last().click(); await page.waitForTimeout(2500);
  const dlg = vis(page.locator('[role=dialog]')).last(); if (await dlg.count()) { out.dialog = clean(await dlg.innerText()); await vis(dlg.getByRole('button')).filter({ hasNotText: /^Cancel$/ }).last().click(); await page.waitForTimeout(3000); }
  for (let i = 0; i < 20; i++) { await page.waitForTimeout(1000); if (!(await vis(page.getByText(/^Saving/)).count())) break; }
  out.toast = await toast(page); out.msgs = [...new Set((await vis(page.locator('.Mui-error, [role=alert], .MuiAlert-message')).allInnerTexts()).map(clean).filter(Boolean))];
  await page.waitForTimeout(2000); out.after = clean(await page.locator('main').last().innerText()).split('\n').slice(0, 10).join(' | '); await shot(page, 's2-overview-after', false);
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 's2-error'); }
out.api = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 200)}`);
console.log(JSON.stringify(out, null, 1).slice(0, 3000)); await browser.close();
