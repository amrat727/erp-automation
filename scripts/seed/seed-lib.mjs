// 7 Dec 2026: helpers for seeding the NEW real-data company via its API (token from playwright/.auth/new-session.json).
// Every write is printed; created ids go to data/real-company/registry.json. Re-runnable: existing rows (same code / name) are reused.
import fs from 'fs';
const S = JSON.parse(fs.readFileSync(process.env.SESSION_FILE || 'playwright/.auth/new-session.json', 'utf-8'));
const TOKEN = String(S.token || '').replace(/^"|"$/g, '');
export const BASE = process.env.API_BASE || 'https://apiproxy.sahilprojects6856.workers.dev/pilot';
const REG = 'data/real-company/registry.json';
export const registry = fs.existsSync(REG) ? JSON.parse(fs.readFileSync(REG, 'utf-8')) : {};
export const saveRegistry = () => fs.writeFileSync(REG, JSON.stringify(registry, null, 2));
export const note = (kind, key, id) => { (registry[kind] ??= {})[key] = id; saveRegistry(); };

export async function api(method, path, body) {
  const r = await fetch(BASE + path, { method, headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  if (method !== 'GET') console.log(`${method} ${path} -> ${r.status} ${t.slice(0, 200)}`);
  return { status: r.status, json: j, ok: r.status < 300 };
}
export const items = j => (Array.isArray(j) ? j : j?.items ?? j?.data ?? []);
export async function list(path) { const sep = path.includes('?') ? '&' : '?'; return items((await api('GET', path + sep + 'Page=1&PageSize=1000')).json); }
export const idOf = j => (typeof j === 'number' ? j : j?.id ?? j?.data?.id ?? (typeof j === 'string' && /^\d+$/.test(j) ? Number(j) : null));
const same = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();

// find by code (or name) in `existing`, else POST body; returns id (or null and prints why)
export async function upsert(kind, path, existing, key, body, by = 'name') {
  const hit = existing.find(x => same(x[by], key));
  if (hit) { note(kind, key, hit.id); return hit.id; }
  const r = await api('POST', path, body);
  let id = idOf(r.json);
  if (r.ok && !id) { const again = await list(path); id = again.find(x => same(x[by], key))?.id ?? null; }
  if (!r.ok) console.log(`   !! ${kind} "${key}" NOT created`);
  if (id) note(kind, key, id);
  return id;
}
