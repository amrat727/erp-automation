// Pricing rule helper (DMC, 10 Dec 2026 - KAN-216 check, user asked: "set up a markup and check KAN-216").
//   node scripts/probes/pricing-rule.mjs list
//   node scripts/probes/pricing-rule.mjs create '<json body>'     -> POST /commercial/pricing-rules
//   node scripts/probes/pricing-rule.mjs delete <id>
//   node scripts/probes/pricing-rule.mjs search <agentId> <checkIn> <checkOut>   (read-only hotel search: price vs cost per room)
import { open } from '../lib/probe-lib.mjs';

const [cmd, a1, a2, a3] = process.argv.slice(2);
const log = [];
const { browser, page } = await open({ allowWrites: cmd === 'create' || cmd === 'delete', log });
let base = '', auth = '';
page.on('request', r => { const h = r.headers()['authorization']; if (h && r.url().includes('/pilot/')) { base = r.url().slice(0, r.url().indexOf('/pilot/') + 6); auth = h; } });
await page.goto('/reservations'); for (let i = 0; i < 60 && !base; i++) await page.waitForTimeout(1000);
const api = async (m, p, b) => { const r = await fetch(base + p, { method: m, headers: { Authorization: auth, 'Content-Type': 'application/json' }, body: b === undefined ? undefined : JSON.stringify(b) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { status: r.status, json: j, text: t.slice(0, 1500) }; };

if (cmd === 'list') {
  const r = await api('GET', '/commercial/pricing-rules?page=1&pageSize=100');
  console.log(r.status, r.text);
} else if (cmd === 'create') {
  const r = await api('POST', '/commercial/pricing-rules', JSON.parse(a1));
  console.log('create ->', r.status, r.text);
} else if (cmd === 'delete') {
  const r = await api('DELETE', `/commercial/pricing-rules/${a1}`);
  console.log('delete', a1, '->', r.status, r.text);
} else if (cmd === 'search') {
  const s = await api('POST', `/hotel/search?agentId=${a1}&currency=AED`, { cityCode: 'DXB', checkIn: a2, checkOut: a3, guestNationality: 'AE', rooms: [{ adults: 2, children: 0, childrenAges: [] }], providerCodes: ['Contracted'], forQuote: false });
  const rows = [];
  const walk = (o, h) => { if (Array.isArray(o)) return o.forEach(x => walk(x, h)); if (o && typeof o === 'object') { const hn = o.name && o.hotelId ? o.name : h; if ('cost' in o && ('price' in o || 'totalPrice' in o)) rows.push(`${hn} | ${o.roomName || o.name || ''} | price ${o.price ?? o.totalPrice} | cost ${o.cost}`); for (const v of Object.values(o)) walk(v, hn); } };
  walk(s.json, '');
  console.log(s.status, rows.length + ' rooms\n' + rows.slice(0, 12).join('\n'));
}
await browser.close();
