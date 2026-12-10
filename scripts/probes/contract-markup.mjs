// Contract rate markup on the Creekside Heritage FIXTURE contracts (created by automation on 10 Dec 2026, not the owner's contracts)
// for the KAN-216 check (user: "set up a markup and check KAN-216"). The originals are saved first and restored with "restore".
//   node scripts/probes/contract-markup.mjs set <type> <value> <ids,comma>     (saves originals to SHOTS/contract-<id>-original.json)
//   node scripts/probes/contract-markup.mjs restore <ids,comma>
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';

const [cmd, a1, a2, a3] = process.argv.slice(2);
const SHOTS = process.env.SHOTS || '.';
const log = [];
const { browser, page } = await open({ allowWrites: true, log });
let base = '', auth = '';
page.on('request', r => { const h = r.headers()['authorization']; if (h && r.url().includes('/pilot/')) { base = r.url().slice(0, r.url().indexOf('/pilot/') + 6); auth = h; } });
await page.goto('/contracts'); for (let i = 0; i < 60 && !base; i++) await page.waitForTimeout(1000);
const api = async (m, p, b) => { const r = await fetch(base + p, { method: m, headers: { Authorization: auth, 'Content-Type': 'application/json' }, body: b === undefined ? undefined : JSON.stringify(b) }); const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch {} return { status: r.status, json: j, text: t.slice(0, 600) }; };
const C = '/suppliers/services/contracts';
const show = d => `${d.id} ${d.contractName} | status ${d.status} | rates ${d.rates.length} | markups ${[...new Set(d.rates.map(r => r.markupType + ':' + r.markupValue))].join(',')}`;

if (cmd === 'set') {
  const [type, value] = [Number(a1), Number(a2)];
  for (const id of a3.split(',')) {
    const d = (await api('GET', `${C}/${id}`)).json;
    if (!/Creekside/.test(d.contractName)) { console.log('SKIP', id, d.contractName, '- not a Creekside fixture'); continue; }
    const file = `${SHOTS}/contract-${id}-original.json`;
    if (!fs.existsSync(file)) fs.writeFileSync(file, JSON.stringify(d, null, 1));
    console.log('before:', show(d));
    const r = await api('PUT', `${C}/${id}`, { ...d, rates: d.rates.map(x => ({ ...x, markupType: type, markupValue: value })) });
    console.log('PUT', id, '->', r.status, r.status >= 300 ? r.text : '');
    console.log('after: ', show((await api('GET', `${C}/${id}`)).json));
  }
} else if (cmd === 'activate') {
  for (const id of a1.split(',')) {
    const r = await api('PUT', `${C}/${id}/status`, { status: 2 });
    console.log('status 2', id, '->', r.status, r.status >= 300 ? r.text : '');
    console.log('now:   ', show((await api('GET', `${C}/${id}`)).json));
  }
} else if (cmd === 'restore') {
  for (const id of a1.split(',')) {
    const orig = JSON.parse(fs.readFileSync(`${SHOTS}/contract-${id}-original.json`, 'utf8'));
    const cur = (await api('GET', `${C}/${id}`)).json;
    const byId = new Map(orig.rates.map(x => [x.id, x]));
    const r = await api('PUT', `${C}/${id}`, { ...cur, rates: cur.rates.map(x => ({ ...x, markupType: byId.get(x.id)?.markupType ?? 0, markupValue: byId.get(x.id)?.markupValue ?? 0 })) });
    console.log('restore PUT', id, '->', r.status, r.status >= 300 ? r.text : '');
    console.log('now:   ', show((await api('GET', `${C}/${id}`)).json));
  }
}
fs.writeFileSync(`${SHOTS}/contract-markup-log-${cmd}.txt`, log.join('\n'));
await browser.close();
