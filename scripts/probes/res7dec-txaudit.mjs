// 7 Dec 2026 (READ-ONLY): are a reservation's money transactions / agent invoice in the audit log under their own entity name?
import { open } from '../lib/probe-lib.mjs';
const ID = Number(process.argv[2] || 318);
const { browser, page } = await open({ log: [] });
let base, auth; page.on('request', r => { const h = r.headers()['authorization']; if (h && r.url().includes('/pilot/')) { base = r.url().slice(0, r.url().indexOf('/pilot/') + 6); auth = h; } });
await page.goto('/reservations'); await page.waitForTimeout(8000);
const get = async p => { const r = await page.request.fetch(base + p, { headers: { authorization: auth } }); const t = await r.text(); try { return { s: r.status(), j: JSON.parse(t) }; } catch { return { s: r.status(), j: t.slice(0, 200) }; } };
const tx = (await get(`/reservations/${ID}/transactions`)).j;
console.log('transactions', JSON.stringify((tx || []).map(x => ({ id: x.id, type: x.type, amount: x.amount, voided: x.isVoided }))));
const names = new Set();
for (const n of ['ReservationTransaction', 'Transaction', 'ReservationPayment', 'Receipt', 'AgentInvoice', 'Invoice', 'JournalEntry']) {
  for (const x of (tx || []).slice(0, 1)) {
    const a = await get(`/core/audit?entityName=${n}&entityId=${x.id}&Page=1&PageSize=20`);
    console.log(n, x.id, a.s, JSON.stringify(a.j?.items?.map(e => e.entityName + '|' + e.action) ?? a.j).slice(0, 200));
  }
}
const all = await get(`/core/audit?Page=1&PageSize=100`);
for (const e of all.j?.items ?? []) names.add(e.entityName);
console.log('entity names in the latest 100 audit entries:', [...names].join(', '));
console.log('money-like latest:', JSON.stringify((all.j?.items ?? []).filter(e => /Trans|Invoice|Receipt|Pay|Refund|Journal/i.test(e.entityName)).slice(0, 5).map(e => e.entityName + '|' + e.action + '|' + e.entityId)));
await browser.close();
