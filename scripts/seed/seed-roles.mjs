// 7 Dec 2026 (WRITE, NEW company only): restriction groups from data/real-company/roles.json (permission keys from the module tree, capped by the company ceiling).
import fs from 'fs';
import { api, list, upsert } from './seed-lib.mjs';
const D = JSON.parse(fs.readFileSync('data/real-company/roles.json', 'utf-8'));
const tree = (await api('GET', '/core/application/restrictions/module-tree')).json; const keys = [];
const walk = n => { keys.push(n.key); (n.children || []).forEach(walk); }; tree.forEach(walk);
const ceil = (await api('GET', '/core/application/restrictions/company-ceiling')).json;
const ex = await list('/core/application/restrictions');
for (const [name, rules] of Object.entries(D.groups)) {
  const permissions = {};
  for (const k of keys) {
    let best = null; for (const [p, r] of Object.entries(rules)) if (p === '*' || k === p || k.startsWith(p + '.')) if (!best || p.length > best[0].length) best = [p, r];
    // parents of a granted module need view so the menu shows
    if (!best && Object.keys(rules).some(p => p.startsWith(k + '.'))) best = [k, 'v'];
    if (!best) continue; const r = best[1], c = ceil[k] || {};
    permissions[k] = { view: r.includes('v') && c.view !== false, add: r.includes('a') && c.add !== false, modify: r.includes('m') && c.modify !== false, delete: r.includes('d') && c.delete !== false };
  }
  await upsert('restrictionGroup', '/core/application/restrictions', ex, name, { name, permissions });
  console.log('  ', name, Object.keys(permissions).length, 'modules');
}
