// WRITE (user OK "Click Finish"): reconcile our 9 lines on Emirates NBD current - AED and Finish Statement
import { session, pick, typeDate, shot, addToBook } from './post-lib.mjs';
const OURS = { 'JV-2026-00305': 50000, 'JV-2026-00306': -12500, 'JV-2026-00307': -52.5, 'JV-2026-00308': -4299, 'CV-2026-00001': -2000, 'JV-2026-00316': 1680, 'JV-2026-00320': -840, 'JV-2026-00322': -420, 'JV-2026-00324': 2000 };
const CLOSE = Object.values(OURS).reduce((a, b) => a + b, 0).toFixed(2);
const { browser, page, log } = await session();
try {
  await page.goto('/bankreconciliation'); await page.waitForTimeout(10000);
  await page.getByRole('button', { name: 'Reconciliation account' }).click(); await page.waitForTimeout(1500);
  await pick(page, page.locator('main input[role=combobox]:visible').first(), 'Emirates', /Emirates NBD current/); await page.waitForTimeout(9000);
  await page.getByPlaceholder('0').first().fill(CLOSE); await page.keyboard.press('Tab'); await page.waitForTimeout(1500);
  const ticked = [];
  for (const [no, amt] of Object.entries(OURS)) {
    const rows = page.locator('main tbody tr').filter({ hasText: no }); const n = await rows.count();
    if (n !== 1) { console.log('ROW COUNT', no, n); continue; }
    const cb = rows.first().locator('input[type=checkbox]'); if (!(await cb.isChecked())) { const pr = page.waitForResponse(r => /cleared/.test(r.url()), { timeout: 60000 }); await cb.click(); const rr = await pr; console.log('CLEAR', no, rr.status()); await page.waitForTimeout(2500); } else console.log('ALREADY', no); ticked.push(no);
  }
  await page.waitForTimeout(1500);
  const head = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  console.log('CLOSE', CLOSE, 'TICKED', ticked.length, 'HEAD', head.slice(head.indexOf('Covers'), head.indexOf('Covers') + 260));
  await page.screenshot({ path: 'reports/Accounts-Validation/shots/p1-E15-bankrec-ticked.png' });
  const fin = page.getByRole('button', { name: 'Finish Statement' });
  console.log('FINISH ENABLED', await fin.isEnabled());
  if (await fin.isEnabled()) {
    const rp = page.waitForResponse(r => /\/accounts\//.test(r.url()) && ['POST', 'PUT'].includes(r.request().method()) && !/ai\//.test(r.url()), { timeout: 90000 });
    await fin.click(); await page.waitForTimeout(2500);
    const dlg = page.locator('[role=dialog]:visible').last();
    if (await dlg.count()) { console.log('CONFIRM', (await dlg.innerText()).replace(/\s+/g, ' ').slice(0, 500)); await dlg.screenshot({ path: 'reports/Accounts-Validation/shots/p1-E15-finish-confirm.png' }); await dlg.getByRole('button', { name: /Finish|Confirm|Yes|Save/ }).last().click(); }
    const r = await rp; console.log('POST', r.status(), r.url().replace(/^.*\/accounts/, ''), (await r.text()).slice(0, 600));
    await page.waitForTimeout(8000); await shot(page, 'p1-E15-bankrec-after');
    const a = (await page.locator('main').innerText()).replace(/\s+/g, ' '); console.log('AFTER', a.slice(a.indexOf('Covers'), a.indexOf('Covers') + 300));
    if (r.status() < 300) addToBook({ event: 'E15', type: 'Bank reconciliation finished', number: 'Emirates NBD current - AED, statement 23 Dec 2026, closing ' + CLOSE, cleared: ticked, lines: [] });
  }
} catch (e) { console.log('ERR', String(e).split('\n')[0]); await shot(page, 'p1-E15-error'); }
console.log(log.filter(l => /SENT/.test(l) && !/ai\//.test(l)).map(l => l.slice(0, 600)).join('\n'));
await browser.close();
