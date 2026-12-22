// WRITE (own agent 807, user OK): Receivables > Record Advance (rolling, no booking)
import { session, pick, shot, addToBook } from './post-lib.mjs';
const { browser, page, log } = await session();
let base = '', auth = '';
page.on('request', r => { const h = r.headers()['authorization']; if (h && /pilottest|apiproxy/.test(r.url())) { base = r.url().replace(/^(https:\/\/[^/]+(\/pilot)?).*$/, '$1'); auth = h; } });
const api = async p => { const r = await fetch(base + p, { headers: { Authorization: auth } }); try { return await r.json(); } catch { return null; } };
try {
  await page.goto('/receivables'); await page.waitForTimeout(9000);
  await page.locator('main input').first().click(); await page.waitForTimeout(1500);
  await page.getByRole('option', { name: 'Arabian Gulf Holidays LLC' }).first().click(); await page.waitForTimeout(8000);
  await page.getByRole('button', { name: 'Record Advance' }).click(); await page.waitForTimeout(5000);
  const d = page.locator('[role=dialog]:visible').last();
  await d.getByPlaceholder('0').fill('2000');
  await pick(page, d.getByPlaceholder('Bank transfer, cheque…'), 'ENBD-AED-TT', /ENBD-AED-TT/);
  await d.getByPlaceholder('Enter reference').fill('TT AGH-77455');
  await d.getByPlaceholder('Enter notes').fill('Rolling advance for January 2027 bookings');
  await d.screenshot({ path: 'reports/Accounts-Validation/shots/p1-E5-advance-form.png' });
  const rp = page.waitForResponse(r => /\/accounts\//.test(r.url()) && r.request().method() === 'POST' && !/ai\//.test(r.url()), { timeout: 90000 });
  await d.getByRole('button', { name: 'Record Advance' }).click(); const r = await rp; const t = await r.text(); console.log('POST', r.status(), r.url().replace(/^.*\/accounts/, ''), t.slice(0, 500));
  await page.waitForTimeout(7000); await shot(page, 'p1-E5-advance-after');
  console.log('AFTER', (await page.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 900));
  let j; try { j = JSON.parse(t); } catch {}
  const jr = j?.journalEntryId ? await api(`/accounts/journals/${j.journalEntryId}`) : null;
  const lines = (jr?.lines || []).map(l => ({ acc: l.accountCode, dr: l.baseDebit, cr: l.baseCredit, party: l.partyName }));
  console.log('JOURNAL', j?.journalNumber, JSON.stringify(lines));
  if (r.status() < 300) addToBook({ event: 'E5', type: 'Agent advance', number: j?.number, journal: j?.journalNumber, journalId: j?.journalEntryId, date: '2026-12-23', amount: 2000, actualLines: lines });
} catch (e) { console.log('ERR', String(e).split('\n')[0]); await shot(page, 'p1-E5-error'); }
await browser.close();
