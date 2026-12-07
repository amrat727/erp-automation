// Read-only: what did POST /accounts/year-end {year:2026} change? periods, journals, settings.
import 'dotenv/config';
const B = (process.env.API_BASE || 'https://apiproxy.sahilprojects6856.workers.dev/pilot').replace(/\/$/, '');
const l = await fetch(`${B}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ companyCode: process.env.ERP_COMPANY_CODE, userName: process.env.ERP_USERNAME, password: process.env.ERP_PASSWORD }) });
const { token } = await l.json(); const H = { Authorization: `Bearer ${token}` };
const g = async p => { const r = await fetch(B + p, { headers: H }); const t = await r.text(); try { return [r.status, JSON.parse(t)]; } catch { return [r.status, t.slice(0, 300)]; } };
const [, s] = await g('/accounts/settings'); console.log('settings', JSON.stringify(s).slice(0, 600));
const [ps, per] = await g('/accounts/periods'); console.log('periods', ps, Array.isArray(per) ? per.length : '', JSON.stringify(per).slice(0, 900));
const [, j] = await g('/accounts/journals?page=1&pageSize=8'); console.log('journals total', j.totalCount); for (const x of (j.items || [])) console.log(' ', JSON.stringify(x).slice(0, 260));
