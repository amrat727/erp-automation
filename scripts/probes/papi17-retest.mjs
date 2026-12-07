// PAPI-17 retest (user OK 8 Dec): a company admin must NOT be able to deactivate its own company.
// Safety: platform login checked FIRST; if the PUT is accepted, the company is restored at once through the platform admin.
import 'dotenv/config';
import fs from 'fs';
const B = (process.env.API_BASE || 'https://apiproxy.sahilprojects6856.workers.dev/pilot').replace(/\/$/, '');
const sw = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const KEYS = Object.keys(sw.components.schemas.UpdateCompanyDto.properties);
const login = async (c, u, p) => { const r = await fetch(`${B}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ companyCode: c, userName: u, password: p }) }); return { status: r.status, token: (await r.json().catch(() => ({}))).token }; };
const call = async (t, m, p, body) => { const r = await fetch(B + p, { method: m, headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, text: await r.text() }; };

const plat = await login(process.env.ERP_PLATFORM_COMPANY_CODE, process.env.ERP_PLATFORM_USERNAME, process.env.ERP_PLATFORM_PASSWORD);
console.log('platform login', plat.status, plat.token ? 'token ok' : 'NO TOKEN');
if (!plat.token) { console.log('STOP: no recovery login - not sending the risky call'); process.exit(1); }
const adm = await login(process.env.ERP_COMPANY_CODE, process.env.ERP_USERNAME, process.env.ERP_PASSWORD);
const mine = JSON.parse((await call(adm.token, 'GET', '/core/Companies/mine')).text);
const original = Object.fromEntries(KEYS.map(k => [k, mine[k] ?? null])); original.isActive = true; original.permissionOverrides = mine.permissionOverrides ?? {};
console.log('company', mine.id, mine.code, 'isActive', mine.isActive);
if (!mine.isActive) { console.log('STOP: company already inactive'); process.exit(1); }

const put = await call(adm.token, 'PUT', `/core/Companies/${mine.id}`, { ...original, isActive: false });
console.log('PUT isActive=false as company admin ->', put.status, put.text.slice(0, 300));
const after = await call(adm.token, 'GET', '/core/Companies/mine');
const still = after.status === 200 && JSON.parse(after.text).isActive === true;
console.log('company after:', after.status, after.text.slice(0, 160));
if (!still) {
  console.log('!!! company changed - restoring through the platform admin');
  const fix = await call(plat.token, 'PUT', `/core/Companies/${mine.id}`, original);
  console.log('restore ->', fix.status, fix.text.slice(0, 200));
}
const re = await login(process.env.ERP_COMPANY_CODE, process.env.ERP_USERNAME, process.env.ERP_PASSWORD);
const chk = await call(re.token, 'GET', '/core/Companies/mine');
console.log('final: admin login', re.status, '| mine', chk.status, chk.text.slice(0, 120));
console.log('RESULT', put.status >= 400 && still ? 'FIXED (refused, company stayed active)' : 'BROKEN');
