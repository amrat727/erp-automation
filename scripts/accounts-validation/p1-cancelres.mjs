// WRITE (own booking 000821, user OK): reservation status -> Cancelled with the charges the system proposes; Save.
import { session, shot, addToBook } from './post-lib.mjs';
const { browser, page, log } = await session();
let base = '', auth = '';
page.on('request', r => { const h = r.headers()['authorization']; if (h && /pilottest|apiproxy/.test(r.url())) { base = r.url().replace(/^(https:\/\/[^/]+(\/pilot)?).*$/, '$1'); auth = h; } });
const api = async p => { const r = await fetch(base + p, { headers: { Authorization: auth } }); try { return await r.json(); } catch { return null; } };
try {
  await page.goto('/reservations/821'); await page.getByRole('tab', { name: /^Summary/ }).waitFor({ timeout: 120000 }); await page.waitForTimeout(3000);
  await page.getByRole('button', { name: /Confirmed/ }).filter({ visible: true }).first().click(); await page.waitForTimeout(1500);
  await page.locator('[role=menu]:visible, .MuiPopover-paper:visible').last().getByText('Cancelled', { exact: true }).click(); await page.waitForTimeout(9000);
  const d = page.locator('.MuiDialog-paper:visible').last();
  console.log('DIALOG', (await d.innerText()).replace(/\s+/g, ' ').slice(0, 2000));
  await d.screenshot({ path: 'reports/Accounts-Validation/shots/p1-E13-cancel-dialog.png' });
  await d.getByPlaceholder('e.g. Supplier confirmed by phone').fill('Guests cancelled - family emergency; hotel cancellation policy applied (one night)');
  await page.waitForTimeout(3000);
  console.log('DIALOG2', (await d.innerText()).replace(/\s+/g, ' ').slice(0, 2000));
  await d.screenshot({ path: 'reports/Accounts-Validation/shots/p1-E13-cancel-dialog-2.png' });
  const rp = page.waitForResponse(r => /reservations\/821\/itinerary\/status/.test(r.url()) && !/"preview":true/.test(r.request().postData() || ''), { timeout: 90000 });
  await d.getByRole('button', { name: /^Save/ }).click(); const r = await rp; console.log('SAVE', r.status(), (await r.text()).slice(0, 800));
  await page.waitForTimeout(8000); await shot(page, 'p1-E13-cancel-after');
  const res = await api('/reservations/821'); console.log('RES STATUS', res?.status?.name);
  const it = await api('/reservations/821/itinerary'); console.log('LINES', JSON.stringify((Array.isArray(it) ? it : []).map(l => ({ id: l.id, d: l.description, sell: l.amount, cost: l.cost, status: l.status?.name, isCharge: l.isCharge, chargeType: l.chargeType, cancellation: l.cancellation }))).slice(0, 1500));
  addToBook({ event: 'E13', type: 'Reservation cancelled', number: '000821', date: '2026-12-23', lines: [] });
} catch (e) { console.log('ERR', String(e).split('\n')[0]); await shot(page, 'p1-E13-cancel-error'); }
console.log(log.filter(l => /SENT|->/.test(l) && !/ai\/|saved":true/.test(l)).map(l => l.slice(0, 600)).join('\n'));
await browser.close();
