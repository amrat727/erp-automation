// 8 Dec 2026 verify platform agent findings: F2 (help article in platform section, created then deleted), F5 (public rate limit, invalid bodies only), F7 (read), F1 state (read only).
import 'dotenv/config';
const BASE = (process.env.API_BASE || 'https://apiproxy.sahilprojects6856.workers.dev/pilot').replace(/\/$/, '');
const l = await fetch(BASE + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ companyCode: process.env.ERP_COMPANY_CODE, userName: process.env.ERP_USERNAME, password: process.env.ERP_PASSWORD }) });
const tok = (await l.json()).token;
const H = { Authorization: 'Bearer ' + tok, 'content-type': 'application/json' };
const call = async (m, p, b, h = H) => { const r = await fetch(BASE + p, { method: m, headers: h, body: b ? JSON.stringify(b) : undefined }); const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j, t, h: r.headers }; };
const secs = await call('GET', '/system/help/sections'); console.log('sections', secs.s, secs.t.slice(0, 300));
const f2 = await call('POST', '/system/help', { title: 'QA Auto API verify platform section', summary: 'x', body: 'x', sectionId: 1, screenKeys: [], audienceGroupIds: [], published: false, reviewEveryDays: 30 });
console.log('F2', f2.s, f2.t.slice(0, 200));
if (f2.s === 200 && f2.j?.id) { const d = await call('DELETE', `/system/help/${f2.j.id}`); console.log('F2 deleted', d.s); }
const f7 = await call('GET', '/chat/moderation/conversations/999999999/messages'); console.log('F7', f7.s, f7.t.slice(0, 160));
const f1 = await call('GET', '/system/data-retention/policies'); console.log('F1 state', f1.s, f1.t.slice(0, 400));
for (let i = 1; i <= 8; i++) { const r = await call('POST', '/public/contact', { name: 'QA Auto API', email: 'not-an-email', message: 'QA' }, { 'content-type': 'application/json' }); console.log('F5', i, r.s, 'retry-after', r.h.get('retry-after'), r.t.slice(0, 80)); }
