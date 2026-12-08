// 8 Dec 2026 (READ-ONLY, Sandbox): every sub-section of the most complete non-QA agent, to copy field shapes for the DMC agents.
import { api, list } from '../seed/seed-lib.mjs';
const all = (await api("GET", "/agent/agents?Page=1&PageSize=50")).json.items.map(x => ({ ...x, id: x.agentId, name: x.agentName }));
console.log('agents', all.length, Object.keys(all[0] || {}).join(','));
const a = all.filter(x => !/QA/i.test(x.name || x.agentName || '')).sort((x, y) => y.id - x.id)[0] ?? all[0];
console.log('PICK', a.id, a.name ?? a.agentName);
for (const p of ['', '/addresses', '/currencies', '/products', '/payment-settings', '/commercial', '/credit', '/supplier-access', '/on-behalf', '/portal-users', '/wallet'])
  { const r = await api('GET', `/agent/agents/${a.id}${p}`); console.log(`\n## ${p || 'detail'} ${r.status}\n` + JSON.stringify(r.json).slice(0, 1800)); }
const sc = await api('GET', '/agent/agents/sales-channels'); console.log('\n## sales-channels', JSON.stringify(sc.json).slice(0, 500));
const cp = await api('GET', '/agent/credit-policy'); console.log('\n## credit-policy', JSON.stringify(cp.json).slice(0, 500));
