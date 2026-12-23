import fs from 'fs';
import { test, expect, rows } from '../_helpers/api-fixtures';
import { DMC } from '../_helpers/dmc-data';

/**
 * Clean-up after api-operations-validation.spec.ts: cancels OUR test bookings and switches off OUR "(API)" records.
 * Reads the ids from reports/Operations/api-23dec/state.json, so it only ever touches what the validation run made.
 * Runs only when asked:  $env:OPS_API_CLEANUP='1'; npx playwright test tests/api/operations/api-operations-cleanup.spec.ts --project=api --workers=1
 */
const STATE = 'reports/Operations/api-23dec/state.json';
test.skip(process.env.OPS_API_CLEANUP !== '1' || !fs.existsSync(STATE), 'set OPS_API_CLEANUP=1 to clean up');
const S = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : {};
const done: string[] = [];
const ok = (label: string, s: number, body = '') => { done.push(`${s < 300 ? 'OK ' : 'FAILED'} ${label}${s < 300 ? '' : ` -> ${s} ${body.slice(0, 160)}`}`); };

test('clean up our (API) Operations records', async ({ api }) => {
  test.setTimeout(300_000);
  const put = async (label: string, path: string, data: any) => { const r = await api.raw('PUT', path, { data }); ok(label, r.status(), await r.text()); return r.status(); };
  const post = async (label: string, path: string, data?: any) => { const r = await api.raw('POST', path, data === undefined ? {} : { data }); ok(label, r.status(), await r.text()); return r.status(); };

  // 1. allowance sheets: discard our draft sheets (only ours: filtered to an "(API)" type)
  const sheets = await (await api.get('/operations/allowance-sheets')).json();
  for (const sh of (Array.isArray(sheets) ? sheets : rows(sheets)))
    if (sh?.state === 1 && /\(API\)/.test(sh.filters ?? '')) await post(`discard allowance sheet ${sh.number}`, `/operations/allowance-sheets/${sh.id}/discard`);

  // 2. bookings: our 2 bookings + the uploaded one -> every line Cancelled, then the reservation Cancelled
  for (const rid of [S.bk?.r1?.rid, S.bk?.r2?.rid, S.upload?.rid].filter(Boolean)) {
    const res = await (await api.get(`/reservations/${rid}`)).json();
    expect(res.agentName, `reservation ${rid} is our test booking`).toBe('Arabian Gulf Holidays LLC');
    for (const l of rows(await (await api.get(`/reservations/${rid}/itinerary`)).json())) {
      if (l.status?.id === DMC.status.Cancelled) continue;
      // free the line first: no resources stay booked on a cancelled service
      const a = await api.get(`/operations/assignments/lines/${l.id}`);
      if (a.ok()) { const al = await a.json(); if (al.rows?.length) await put(`unassign line ${l.id}`, `/operations/assignments/lines/${l.id}`, { assignmentVersion: al.assignmentVersion, rows: [], overrides: [] }); }
      await put(`cancel line ${l.id} of ${res.ref}`, `/reservations/${rid}/itinerary/${l.id}/status`, { statusId: DMC.status.Cancelled, confirmationCode: l.confirmationCode ?? null, cancellationCharge: 0, supplierCostCharge: 0 });
    }
    await put(`cancel reservation ${res.ref}`, `/reservations/${rid}/status`, { statusId: DMC.status.Cancelled });
  }

  // 3. driver -> vehicle link first (PAPI-199: it cannot be switched off once the driver is off), then resources: switch off
  if (S.mapping) { const m = await (await api.get(`/core/resource/mappings/${S.mapping}`)).json();
    if (m.isActive) await put('switch off mapping driver->sedan', `/core/resource/mappings/${S.mapping}`, { sourceResourceId: m.sourceResourceId, targetResourceId: m.targetResourceId, isPrimary: m.isPrimary, isActive: false }); }
  for (const id of [...Object.values(S.res ?? {}), ...(S.kits ?? [])] as number[]) {
    const r = await (await api.get(`/core/resource/${id}`)).json();
    if (!/\(API\)/.test(r.name)) { done.push(`SKIPPED resource ${id} ${r.name} (not ours)`); continue; }
    if (r.isActive) await put(`switch off ${r.name}`, `/core/resource/${id}`, { name: r.name, resourceTypeId: r.resourceTypeId, supplierId: r.supplierId, isActive: false, fieldValues: r.fieldValues ?? [] });
  }
  // 4. team, rules, rates, vehicle category, own types
  for (const t of rows(await (await api.get('/core/resource/teams?pageSize=200')).json())) if (/\(API\)/.test(t.name) && t.isActive) await put(`switch off team ${t.name}`, `/core/resource/teams/${t.id}/active`, { isActive: false });
  for (const r of rows(await (await api.get('/system/assignment-rules?pageSize=200')).json())) if (/\(API\)/.test(r.name) && r.isActive) await put(`switch off rule ${r.name}`, `/system/assignment-rules/${r.id}/active`, { isActive: false });
  const rates = await (await api.get('/operations/allowance-rates')).json();
  for (const r of (Array.isArray(rates) ? rates : rows(rates))) if (/^API-/.test(r.code) && r.isActive) {
    const { id, resourceTypeNames, vehicleCategoryName, productName, cityName, ...body } = r;
    await put(`switch off rate ${r.code}`, `/operations/allowance-rates/${id}`, { ...body, isActive: false });
  }
  for (const c of rows(await (await api.get('/core/resource/vehicle-categories?pageSize=200')).json())) if (/\(API\)/.test(c.name) && c.isActive) await put(`switch off category ${c.code}`, `/core/resource/vehicle-categories/${c.id}/active`, { isActive: false });
  for (const id of [S.chType, S.kitType].filter(Boolean)) {
    const t = await (await api.get(`/core/resource/types/${id}`)).json();
    if (/\(API\)/.test(t.name) && t.isActive) { const { id: _i, companyCode, ...body } = t; await put(`switch off type ${t.name}`, `/core/resource/types/${id}`, { ...body, isActive: false }); }
  }
  console.log(done.join('\n'));
  fs.writeFileSync('reports/Operations/api-23dec/cleanup-log.txt', done.join('\n') + '\n');
  expect(done.filter(x => x.startsWith('FAILED')), 'clean-up steps that failed').toEqual([]);
});
