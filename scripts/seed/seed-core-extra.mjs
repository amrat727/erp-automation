// 8 Dec 2026 (WRITE, NEW company only): provinces, allotment types, feedback groups + questions, personnel, vehicles, driver->vehicle mappings
// from data/real-company/core-extra.json. Re-runnable. Usage: node scripts/seed/seed-core-extra.mjs [provinces,allotments,feedback,resources] [--one]
import fs from 'fs';
import { api, list, upsert, items, note } from './seed-lib.mjs';
const D = JSON.parse(fs.readFileSync('data/real-company/core-extra.json', 'utf-8'));
const only = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2].split(',') : null; const run = s => !only || only.includes(s);
const ONE = process.argv.includes('--one');
const country = Object.fromEntries((await list('/core/region/countries')).map(c => [c.code, c.id]));
const city = Object.fromEntries((await list('/core/region/cities')).map(c => [c.code, c.id]));

if (run('provinces')) {
  const ex = await list('/core/region/provinces');
  for (const p of D.provinces) await upsert('province', '/core/region/provinces', ex, p.name, { id: 0, name: p.name, description: p.description, countryId: country[p.country], cityIds: p.cities.map(c => city[c]), isActive: true, companyId: 0 });
}
if (run('allotments')) {
  const ex = await list('/core/product/allotments');
  for (const a of D.allotments) await upsert('allotmentType', '/core/product/allotments', ex, a.name, { ...a, isActive: true });
}
if (run('feedback')) {
  const BASE = '/core/application/feedback-questions';
  const screen = async () => (await api('GET', BASE)).json;
  const gName = g => (g.texts || []).find(t => t.language === 'English')?.name ?? g.name;
  const qText = q => (q.texts || []).find(t => t.language === 'English')?.text ?? q.text;
  let s = await screen(); const G = {};
  for (const [i, g] of D.feedbackGroups.entries()) {
    const hit = (s.groups || []).find(x => gName(x) === g.en);
    if (hit) { G[g.en] = hit.id; continue; }
    await api('POST', BASE + '/groups', { sortOrder: i + 1, isActive: true, texts: [{ language: 'English', name: g.en }, { language: 'Arabic', name: g.ar }] });
    s = await screen(); G[g.en] = (s.groups || []).find(x => gName(x) === g.en)?.id; note('feedbackGroup', g.en, G[g.en]);
  }
  for (const [i, q] of D.feedbackQuestions.entries()) {
    if ((s.questions || []).some(x => qText(x) === q.en)) continue;
    const opts = q.options || [];
    await api('POST', BASE, { type: q.type, sortOrder: i + 1, isRequired: q.required, isActive: true, groupId: G[q.group], appliesTo: q.appliesTo, texts: [{ language: 'English', text: q.en, options: opts }, { language: 'Arabic', text: q.ar, options: opts }] });
  }
  s = await screen(); console.log('feedback groups', (s.groups || []).length, 'questions', (s.questions || []).length);
}
if (run('resources')) {
  const types = Object.fromEntries(items((await api('GET', '/core/resource/types')).json).map(t => [t.name, t.id]));
  const langs = Object.fromEntries(items((await api('GET', '/core/application/languages/active')).json).map(l => [l.name, l.id]));
  const ex = items((await api('GET', '/core/resource?page=1&pageSize=1000')).json);
  const R = {};
  const t = (id, v) => ({ resourceFieldDefinitionId: id, valueText: v });
  const d = (id, v) => ({ resourceFieldDefinitionId: id, valueDate: v + 'T00:00:00Z' });
  const m = (id, arr) => ({ resourceFieldDefinitionId: id, valueJson: JSON.stringify(arr.map(String)) });
  const people = ONE ? D.personnel.slice(0, 1) : D.personnel;
  for (const p of people) {
    const fv = [d(1, p.dob), t(8, p.address), m(6, p.days), t(7, p.slot), m(18, p.cities.map(c => city[c]))];
    if (p.type === 'Driver') fv.push(t(2, p.licenceType), t(3, p.licenceNo), d(4, p.licenceValidity));
    if (p.languages) fv.push(m(5, p.languages.map(l => langs[l])));
    R[p.name] = await upsert('personnel', '/core/resource', ex, p.name, { name: p.name, resourceTypeId: types[p.type], isActive: true, fieldValues: fv });
  }
  if (ONE) { console.log(JSON.stringify((await api('GET', '/core/resource/' + R[people[0].name])).json).slice(0, 1500)); process.exit(0); }
  for (const v of D.vehicles) {
    const fv = [t(9, v.category), t(10, v.make), t(11, v.model), t(12, v.reg), d(13, v.regDate), { resourceFieldDefinitionId: 14, valueNumber: v.pax }, d(15, v.insurance), d(16, v.permit), m(18, v.cities.map(c => city[c]))];
    R[v.name] = await upsert('vehicle', '/core/resource', ex, v.name, { name: v.name, resourceTypeId: types.Vehicle, isActive: true, fieldValues: fv });
  }
  const maps = items((await api('GET', '/core/resource/mappings?page=1&pageSize=500')).json);
  for (const v of D.vehicles.filter(v => v.driver)) {
    if (maps.some(x => x.sourceResourceId === R[v.driver] && x.targetResourceId === R[v.name])) continue;
    await api('POST', '/core/resource/mappings', { sourceResourceId: R[v.driver], targetResourceId: R[v.name], isPrimary: true, isActive: true });
  }
}
