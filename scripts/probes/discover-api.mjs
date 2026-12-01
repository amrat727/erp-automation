// Helper (not a test): READ-ONLY - opens each ERP list screen and records every API call it makes
// (method, path, status, JSON field names) -> reports/API/endpoints.json. All saves are BLOCKED (probe-lib).
//   node scripts/probes/discover-api.mjs
import { open } from '../lib/probe-lib.mjs';
import fs from 'fs';

fs.mkdirSync('reports/API', { recursive: true });
const { browser, page } = await open({});
page.setDefaultTimeout(30000);
const out = {};
let screen = 'start';
const isApi = u => /pilottest\.runasp\.net|apiproxy\./.test(u);
page.on('response', async r => {
  const q = r.request();
  if (!isApi(r.url()) || q.resourceType() === 'document') return;
  const u = new URL(r.url());
  const key = `${q.method()} ${u.pathname.replace(/\/\d+/g, '/{id}')}`;
  const ct = r.headers()['content-type'] || '';
  let keys = [];
  if (ct.includes('json')) {
    try {
      const b = await r.json();
      const arr = Array.isArray(b) ? b : (b?.items || b?.data || b?.results || null);
      const one = Array.isArray(arr) ? arr[0] : b;
      keys = one && typeof one === 'object' ? Object.keys(one).slice(0, 40) : [];
    } catch {}
  }
  out[key] ??= { host: u.host, example: u.pathname + u.search, status: r.status(), screens: [], keys };
  if (!out[key].screens.includes(screen)) out[key].screens.push(screen);
});

const screens = ['dashboard', 'suppliers', 'agents', 'contracts', 'reservations', 'quotes', 'packages', 'enquiries', 'amendment-requests', 'feedback', 'users', 'restriction-groups', 'configurations', 'countries', 'currencies', 'airports', 'portal-cms', 'company'];
for (const s of screens) {
  screen = s;
  await page.goto('/' + s).catch(() => {});
  await page.waitForTimeout(6000);
}
fs.writeFileSync('reports/API/endpoints.json', JSON.stringify(out, null, 1));
const hosts = [...new Set(Object.values(out).map(v => v.host))];
console.log('hosts:', hosts.join(', '));
for (const [k, v] of Object.entries(out)) console.log(`${v.status} ${k}  [${v.screens.join(',')}]  ${v.keys.slice(0, 8).join(',')}`);
await browser.close();
