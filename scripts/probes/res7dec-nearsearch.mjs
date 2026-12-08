// 7 Dec 2026 (READ-ONLY; only /hotel/search passes): can Marina Bay (own contract) be sold for near dates, and what does its cancellation policy charge then?
import { open } from '../lib/probe-lib.mjs';
const { browser, page } = await open({ log: [] });
let base, auth; page.on('request', r => { const h = r.headers()['authorization']; if (h && r.url().includes('/pilot/')) { base = r.url().slice(0, r.url().indexOf('/pilot/') + 6); auth = h; } });
await page.goto('/reservations'); await page.waitForTimeout(8000);
const post = async (p, data) => { const r = await page.request.fetch(base + p, { method: 'POST', data, headers: { authorization: auth, 'content-type': 'application/json' } }); const t = await r.text(); try { return { s: r.status(), j: JSON.parse(t) }; } catch { return { s: r.status(), j: t.slice(0, 200) }; } };
for (const [ci, co] of [['2026-12-09', '2026-12-10'], ['2026-12-12', '2026-12-14'], ['2026-12-15', '2026-12-17'], ['2026-12-19', '2026-12-21'], ['2027-01-05', '2027-01-07']]) {
  const r = await post('/hotel/search?agentId=1&currency=AED', { cityCode: 'DXB', checkIn: ci, checkOut: co, guestNationality: 'ARE', rooms: [{ adults: 2, children: 0, childrenAges: [] }], providerCodes: ['Contracted'], forQuote: false });
  const h = (r.j?.hotels || []).find(x => /Marina Bay/.test(x.name));
  const room = (h?.rooms || [])[0];
  console.log(ci, co, r.s, h ? 'Marina Bay rooms ' + h.rooms.length : 'no Marina Bay (' + (r.j?.hotels || []).map(x => x.name).join(', ') + ')', room ? JSON.stringify({ name: room.name, total: room.totalPrice, cost: room.costPrice ?? room.netPrice, refundable: room.refundable, cancellation: room.cancellationPolicies ?? room.cancellationPolicy ?? room.cancellation }).slice(0, 500) : '');
}
await browser.close();
