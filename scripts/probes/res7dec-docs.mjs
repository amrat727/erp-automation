// 7 Dec 2026: reservation documents on a QA booking only (default 000317). GET list + POST render (renders HTML, saves nothing - checked by
// reading the audit before/after). Refuses anything not named "QA Auto Lead". Also opens the Documents dialog and screenshots it.
import fs from 'node:fs';
import { open } from '../lib/probe-lib.mjs';
const ID = Number(process.argv[2] || 317);
const { browser, page } = await open({ log: [], allowWrites: true });
await page.setViewportSize({ width: 1500, height: 950 });
let base, auth; page.on('request', r => { const h = r.headers()['authorization']; if (h && r.url().includes('/pilot/')) { base = r.url().slice(0, r.url().indexOf('/pilot/') + 6); auth = h; } });
await page.goto('/reservations'); await page.waitForTimeout(8000);
const call = async (m, p, data) => { const r = await page.request.fetch(base + p, { method: m, data, headers: { authorization: auth, 'content-type': 'application/json' } }); const b = await r.body(); return { s: r.status(), ct: r.headers()['content-type'], b }; };
const res = JSON.parse((await call('GET', `/reservations/${ID}`)).b.toString());
if (!String(res.name || '').startsWith('QA Auto Lead')) { console.log('NOT a QA booking, stop:', res.name); process.exit(1); }
const auditCount = async () => JSON.parse((await call('GET', `/core/audit?entityName=Reservation&entityId=${ID}&includeChildren=true&Page=1&PageSize=300`)).b.toString())?.items?.length;
const a0 = await auditCount();
const list = await call('GET', `/reservations/${ID}/documents`);
console.log('LIST', list.s, list.b.toString().slice(0, 1500));
fs.mkdirSync('full-run/res7dec/docs', { recursive: true });
let types = [];
try { const j = JSON.parse(list.b.toString()); types = (j.types || j.documents || j).map?.(x => x.type || x.key || x.code || x.id || x) ?? []; } catch {}
console.log('TYPES', JSON.stringify(types));
for (const t of types) {
  const r = await call('POST', `/reservations/${ID}/documents/render`, { types: [t] });
  const txt = r.b.toString();
  fs.writeFileSync(`full-run/res7dec/docs/${ID}-${String(t).replace(/[^a-z0-9]+/gi, '_')}.${/json/.test(r.ct) ? 'json' : 'html'}`, txt);
  console.log('RENDER', t, r.s, r.ct, txt.length, txt.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 300));
}
console.log('audit entries before', a0, 'after', await auditCount());
await page.goto(`/reservations/${ID}`); await page.waitForTimeout(8000);
await page.getByRole('button', { name: 'Documents', exact: true }).locator('visible=true').first().click(); await page.waitForTimeout(3000);
console.log('DIALOG', (await page.locator('[role=dialog]:visible, .MuiDialog-paper:visible').last().innerText()).replace(/\s+/g, ' ').slice(0, 1500));
await page.screenshot({ path: 'screenshots/res7dec/documents-dialog-317.png' });
await browser.close();
