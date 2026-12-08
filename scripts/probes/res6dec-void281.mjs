// 6 Dec 2026 (WRITE, QA test-data cleanup only): void the overpayment receipt left on cancelled QA booking 000281 ("QA Auto Lead QTLRPT") by money run 5 (KAN-214 check hung before its void).
import { open } from '../lib/probe-lib.mjs';
const log = []; const { browser, page } = await open({ log, allowWrites: true });
await page.goto('/reservations/281'); await page.waitForTimeout(9000);
const out = await page.evaluate(async () => {
  const urls = [...performance.getEntriesByType('resource')].map(e => e.name); const base = new URL(urls.find(u => /apiproxy\./.test(u))).origin + '/pilot'; const tok = (sessionStorage.getItem('token') || '').replace(/^"|"$/g, '');
  const h = { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' };
  const res = await (await fetch(base + '/reservations/281', { headers: h })).json();
  if (res.ref !== '000281' || !/^QA Auto Lead QTLRPT$/.test(res.name)) return 'NOT the QA booking: ' + res.ref + ' ' + res.name;
  const tx = await (await fetch(base + '/reservations/281/transactions', { headers: h })).json(); const done = [];
  for (const t of tx.filter(t => !t.isVoided)) done.push(t.id + ' ' + t.amount + ' -> ' + (await fetch(base + `/reservations/281/transactions/${t.id}/void`, { method: 'PUT', headers: h, body: JSON.stringify({ reason: 'QA Auto: overpayment check (KAN-214) - run hung before its void' }) })).status);
  return { status: res.status?.name, voided: done, after: (await (await fetch(base + '/reservations/281/transactions', { headers: h })).json()).map(t => t.id + ':' + t.isVoided) };
});
console.log(JSON.stringify(out));
await browser.close();
