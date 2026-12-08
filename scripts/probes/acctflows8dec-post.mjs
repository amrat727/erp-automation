// 8 Dec 2026 WRITE probe (net zero): one balanced QA journal Dr 1200 / Cr 4100 1.00, read back, reversed at once (finally), reverse twice + PUT tried.
import 'dotenv/config';
const BASE = (process.env.API_BASE || 'https://apiproxy.sahilprojects6856.workers.dev/pilot').replace(/\/$/, '');
const l = await fetch(BASE + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ companyCode: process.env.ERP_COMPANY_CODE, userName: process.env.ERP_USERNAME, password: process.env.ERP_PASSWORD }) });
const tok = (await l.json()).token;
const call = async (m, p, b) => { const r = await fetch(BASE + p, { method: m, headers: { Authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, body: b === undefined ? undefined : JSON.stringify(b) }); const t = await r.text(); console.log('\n==', m, p, r.status, t.slice(0, 2500)); let j; try { j = JSON.parse(t); } catch {} return { s: r.status, j }; };
const date = process.argv[2] || '2026-12-08';
const r = await call('POST', '/accounts/journals', { entryDate: date, narration: 'QA Auto API journal probe ' + date, reference: 'QA-API-PROBE', lines: [{ accountId: 2, debit: 1, credit: 0, description: 'QA Auto API' }, { accountId: 5, debit: 0, credit: 1, description: 'QA Auto API' }] });
const id = typeof r.j === 'number' ? r.j : r.j?.id ?? r.j?.header?.id;
if (id) {
  try {
    await call('GET', '/accounts/journals/' + id);
    await call('PUT', '/accounts/journals/' + id, { entryDate: date, narration: 'edited', lines: [] });
    await call('DELETE', '/accounts/journals/' + id);
  } finally {
    const rv = await call('POST', `/accounts/journals/${id}/reverse`, { date, reason: 'QA Auto API probe cleanup' });
    await call('POST', `/accounts/journals/${id}/reverse`, { date, reason: 'QA Auto API twice' });
    const rid = typeof rv.j === 'number' ? rv.j : rv.j?.id ?? rv.j?.header?.id;
    if (rid) await call('GET', '/accounts/journals/' + rid);
    await call('GET', '/accounts/journals/' + id);
  }
}
