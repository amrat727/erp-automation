// WRITE (own agent, user OK): Journal Dr 1200 (party Arabian Gulf Holidays) / Cr 1110 - refund of the AED 420 cancellation credit
import { session, pick, typeDate, shot, addToBook } from './post-lib.mjs';
const { browser, page, log } = await session();
try {
  await page.goto('/journals'); await page.waitForTimeout(8000);
  await page.getByRole('button', { name: 'Add Journal Voucher' }).click(); await page.waitForTimeout(4000);
  const d = page.locator('[role=dialog]').last();
  await typeDate(page, d.getByPlaceholder('DD MMM YYYY').first(), '23 Dec 2026');
  await d.getByPlaceholder('Enter narration').fill('Refund of cancellation credit CN-2026-00014 - Menon couple 000821 - Arabian Gulf Holidays LLC');
  await d.getByPlaceholder('Enter reference').fill('TT ENBD-OUT-55830');
  await pick(page, d.getByRole('combobox').nth(0), '1200', /^1200 /); await page.waitForTimeout(2000);
  const inputs = await d.locator('input').evaluateAll(es => es.map(e => (e.getAttribute('placeholder') || '') + '/' + (e.getAttribute('aria-label') || '') + '/' + (e.getAttribute('role') || '') + '=' + e.value));
  console.log('INPUTS AFTER 1200', inputs.join(' ; '));
  const party = d.getByPlaceholder(/agent|party|supplier/i).first();
  if (await party.count()) { await pick(page, party, 'Arabian Gulf', /Arabian Gulf Holidays/); console.log('party set'); } else console.log('NO PARTY FIELD');
  const combos = d.getByPlaceholder('Account'); const n = await combos.count();
  await pick(page, combos.nth(n - 1), '1110', /^1110/);
  const rows = d.locator('tr').filter({ has: page.locator('input[type=number]') });
  await rows.nth(0).locator('input[type=text]:not([role=combobox])').first().fill('Refund to agent of cancellation credit').catch(() => {});
  await rows.nth(0).locator('input[type=number]').nth(0).fill('420');
  await rows.nth(1).locator('input[type=text]:not([role=combobox])').first().fill('Paid by bank transfer').catch(() => {});
  await rows.nth(1).locator('input[type=number]').nth(1).fill('420');
  await page.waitForTimeout(800); await d.screenshot({ path: 'reports/Accounts-Validation/shots/p1-E13b-refund-jv-form.png' });
  console.log('FORM', (await d.innerText()).replace(/\s+/g, ' ').slice(0, 600));
  const rp = page.waitForResponse(r => /\/accounts\/journals(\?|$)/.test(r.url()) && r.request().method() === 'POST', { timeout: 90000 });
  await d.getByRole('button', { name: 'Post Journal' }).click(); const r = await rp; const t = await r.text(); console.log('POST', r.status(), t.slice(0, 900));
  await page.waitForTimeout(5000); await shot(page, 'p1-E13b-refund-jv-after');
  let j; try { j = JSON.parse(t); } catch {} const h = j?.journal?.header;
  if (r.status() < 300) addToBook({ event: 'E13b', type: 'Journal (agent refund)', number: h?.number, id: h?.id, date: '2026-12-23', narration: 'Refund of cancellation credit CN-2026-00014', lines: [{ acc: '1200', dr: 420, cr: 0, party: 'Arabian Gulf Holidays LLC' }, { acc: '1110', dr: 0, cr: 420 }], actualLines: (j?.journal?.lines || []).map(l => ({ acc: l.accountCode, dr: l.baseDebit, cr: l.baseCredit, party: l.partyName })) });
} catch (e) { console.log('ERR', String(e).split('\n')[0]); await shot(page, 'p1-E13b-error'); }
console.log(log.filter(l => /SENT/.test(l) && !/ai\//.test(l)).map(l => l.slice(0, 500)).join('\n'));
await browser.close();
