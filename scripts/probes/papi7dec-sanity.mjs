// Read-only sanity probe for the 7 Dec PAPI revalidation: shows real answers of former bug endpoints.
import 'dotenv/config';
const B = (process.env.API_BASE || 'https://apiproxy.sahilprojects6856.workers.dev/pilot').replace(/\/$/, '');
const l = await fetch(`${B}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ companyCode: process.env.ERP_COMPANY_CODE, userName: process.env.ERP_USERNAME, password: process.env.ERP_PASSWORD }) });
const { token } = await l.json(); console.log('login', l.status);
const H = { Authorization: `Bearer ${token}` };
for (const p of ['/agent/agents?page=0&pageSize=5', '/agent/agents?page=1&pageSize=2', '/reservations?Page=0&PageSize=5', '/accounts/exchangetypes?Page=0', '/packages?page=0',
  '/reservations/999999999/itinerary', '/suppliers/999999999/change-requests', '/core/application/amenities?page=0&pageSize=3', '/core/application/amenities?Search=zzqqxx']) {
  const r = await fetch(B + p, { headers: H }); const t = await r.text();
  let n = ''; try { const j = JSON.parse(t); const a = Array.isArray(j) ? j : j.items || j.data || []; n = `rows=${a.length} total=${j.totalCount ?? j.total ?? '-'} page=${j.page ?? j.pageNumber ?? '-'}`; } catch {}
  console.log(r.status, p, n, t.slice(0, 140).replace(/\s+/g, ' '));
}
