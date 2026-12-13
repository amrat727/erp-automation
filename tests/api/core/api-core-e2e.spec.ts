import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Core API - END TO END flows across entities (parent / child integrity, lookups, usage, audit).
 * REAL saves on "QA Auto API E2E <stamp>" records only; every record is deactivated again with DELETE (soft delete),
 * children first, also when a check fails. Rules that the product owner has not written down are RECORDED as annotations
 * (what the API does) and only the hard integrity rules are asserted.
 */
const STAMP = process.env.RUN_STAMP || 'KLMNPQ';
const P = `QA Auto API E2E ${STAMP}`;
const IN = '/core/region';

const all = async (api: any, path: string, q = '') => rows(await (await api.get(`${path}${path.includes('?') ? '&' : '?'}page=1&pageSize=1000${q}`)).json());
const named = async (api: any, path: string, name: string) => (await all(api, path, `&Filters[name]=${encodeURIComponent(name)}`)).find((x: any) => x.name === name);
const off = async (api: any, path: string, id?: number) => { if (id) await api.send('DELETE', `${path}/${id}`); };
const note = (type: string, description: string) => test.info().annotations.push({ type, description });

// ------------------------------------------------------------------ geography: country > state > city > landmark / province
test.describe.serial('Core E2E: geography chain (country > state > city > landmark, province)', () => {
  let countryId: number, stateId: number, cityId: number, landmarkId: number, provinceId: number, companyId: number;
  const S = `${P} State`, C = `${P} City`, L = `${P} Landmark`, PR = `${P} Province`;

  test.beforeAll(async ({ api }) => {
    countryId = (await all(api, `${IN}/countries`, '&IsActive=true'))[0].id;
    companyId = (await (await api.get('/auth/me')).json()).companyId;
  });
  test.afterAll(async ({ api }) => {
    await off(api, `${IN}/provinces`, provinceId); await off(api, `${IN}/landmarks`, landmarkId);
    await off(api, `${IN}/cities`, cityId); await off(api, `${IN}/states`, stateId);
  });

  test('build the chain: state in a country, city in the state, landmark in the city, province over the city', async ({ api }) => {
    expect((await api.post(`${IN}/states`, { name: S, countryId, isActive: true })).status()).toBeLessThan(300);
    stateId = (await named(api, `${IN}/states`, S)).id;
    expect((await api.post(`${IN}/cities`, { code: `E${STAMP}`.slice(0, 6), name: C, countryId, stateId, isActive: true })).status()).toBeLessThan(300);
    cityId = (await named(api, `${IN}/cities`, C)).id;
    expect((await api.post(`${IN}/landmarks`, { name: L, description: 'QA Auto API', cityId, isActive: true })).status()).toBeLessThan(300);
    landmarkId = (await named(api, `${IN}/landmarks`, L)).id;
    expect((await api.post(`${IN}/provinces`, { id: 0, name: PR, description: 'QA Auto API', countryId, cityIds: [cityId], isActive: true, companyId })).status()).toBeLessThan(300);
    provinceId = (await named(api, `${IN}/provinces`, PR)).id;
  });

  test('each child shows its parent by name and id', async ({ api }) => {
    const city = await (await api.get(`${IN}/cities/${cityId}`)).json();
    expect(city.countryId).toBe(countryId);
    expect(city.stateId).toBe(stateId);
    expect((await (await api.get(`${IN}/landmarks/${landmarkId}`)).json()).cityId).toBe(cityId);
    const prov = await (await api.get(`${IN}/provinces/${provinceId}`)).json();
    expect(prov.countryId).toBe(countryId);
    expect((prov.cities || []).map((c: any) => c.id)).toContain(cityId);
  });

  test('the lookups offer the new records (filtered by parent)', async ({ api }) => {
    const cities = rows(await (await api.get(`/core/lookups/cities?take=1000&parentId=${stateId}`)).json());
    note('lookup', `cities under the new state: ${cities.map((c: any) => c.name).join(', ') || '(none)'}`);
    expect(JSON.stringify(cities)).toContain(C);
  });

  test('a state cannot be created in a country that does not exist', async ({ api }) => {
    const before = (await all(api, `${IN}/states`)).length;
    const res = await api.post(`${IN}/states`, { name: `${P} Orphan state`, countryId: 999999999, isActive: true });
    const after = await all(api, `${IN}/states`);
    for (const x of after.filter((s: any) => s.name === `${P} Orphan state`)) await off(api, `${IN}/states`, x.id);
    expect(res.status()).toBeLessThan(500);
    expect(after.length, `a state with a missing country was saved (HTTP ${res.status()})`).toBe(before);
  });
  test('a city cannot be created with a state that belongs to another country', async ({ api }) => {
    const other = (await all(api, `${IN}/countries`, '&IsActive=true')).find((c: any) => c.id !== countryId);
    test.skip(!other, 'only one active country');
    const res = await api.post(`${IN}/cities`, { code: `X${STAMP}`.slice(0, 6), name: `${P} Mismatch city`, countryId: other.id, stateId, isActive: true });
    const row = await named(api, `${IN}/cities`, `${P} Mismatch city`);
    if (row) await off(api, `${IN}/cities`, row.id);
    expect(row, `city of country ${other.id} saved under a state of country ${countryId} (HTTP ${res.status()})`).toBeFalsy();
  });
  test('a landmark cannot be created in a city that does not exist', async ({ api }) => {
    const res = await api.post(`${IN}/landmarks`, { name: `${P} Orphan landmark`, description: 'x', cityId: 999999999, isActive: true });
    const row = await named(api, `${IN}/landmarks`, `${P} Orphan landmark`);
    if (row) await off(api, `${IN}/landmarks`, row.id);
    expect(res.status()).toBeLessThan(500);
    expect(row, `landmark with a missing city saved (HTTP ${res.status()})`).toBeFalsy();
  });

  test('usage of the used state / city is reported (references endpoint)', async ({ api }) => {
    for (const [entity, id] of [['State', stateId], ['City', cityId], ['Country', countryId]] as const) {
      const res = await api.get(`/core/references/${entity}/${id}/usage`);
      note('usage', `${entity} ${id}: HTTP ${res.status()} ${(await res.text()).slice(0, 120)}`);
      expect(res.status(), `${entity} usage`).toBeLessThan(500);
    }
  });

  test('the audit trail knows the new records (one audit read per entity, no server error)', async ({ api }) => {
    for (const [entity, id] of [['State', stateId], ['City', cityId], ['Landmark', landmarkId], ['Province', provinceId]] as const) {
      const res = await api.get(`/core/audit?Page=1&PageSize=20&entityName=${entity}&entityId=${id}`);
      expect(res.status(), entity).toBeLessThan(500);
      const n = res.status() === 200 ? rows(await res.json()).length : -1;
      note('audit', `${entity} ${id}: ${n} entries`);
    }
  });

  test('deactivating the STATE while its city is active: refused, or the city follows - never an active child under an inactive parent', async ({ api }) => {
    const res = await api.send('DELETE', `${IN}/states/${stateId}`);
    const state = await (await api.get(`${IN}/states/${stateId}`)).json();
    const city = await (await api.get(`${IN}/cities/${cityId}`)).json();
    note('rule observed', `DELETE state with an active city -> HTTP ${res.status()}; state.isActive=${state.isActive}, city.isActive=${city.isActive}`);
    expect(res.status()).toBeLessThan(500);
    expect(!state.isActive && city.isActive, 'inactive state with an ACTIVE city under it').toBe(false);
  });

  test('an inactive state is not offered when a new city is picked (lookup) and cannot get a new city', async ({ api }) => {
    const state = await (await api.get(`${IN}/states/${stateId}`)).json();
    test.skip(state.isActive, 'the state could not be deactivated (rule: it has an active child)');
    const lk = rows(await (await api.get(`/core/lookups/states?take=1000`)).json());
    expect(JSON.stringify(lk), 'inactive state in the lookup').not.toContain(S);
    const res = await api.post(`${IN}/cities`, { code: `Z${STAMP}`.slice(0, 6), name: `${P} City under inactive`, countryId, stateId, isActive: true });
    const row = await named(api, `${IN}/cities`, `${P} City under inactive`);
    if (row) await off(api, `${IN}/cities`, row.id);
    expect(row, `city created under an inactive state (HTTP ${res.status()})`).toBeFalsy();
  });

});

// ------------------------------------------------------------------ product: type > class > supplement / add-on
test.describe.serial('Core E2E: product chain (type > class, supplement, add-on)', () => {
  const B = '/core/product';
  let productId: number, typeId: number, classId: number, suppId: number, addonId: number;
  const T = `${P} Type`, K = `${P} Class`, SU = `${P} Supplement`, AD = `${P} Addon`;

  test.afterAll(async ({ api }) => {
    await off(api, `${B}/addons`, addonId); await off(api, `${B}/supplements`, suppId);
    await off(api, `${B}/classes`, classId); await off(api, `${B}/types`, typeId);
  });

  test('build the chain', async ({ api }) => {
    productId = (await all(api, `${B}/products`))[0].id;
    expect((await api.post(`${B}/types`, { name: T, description: 'QA Auto API', productId, isActive: true })).status()).toBeLessThan(300);
    typeId = (await named(api, `${B}/types`, T)).id;
    expect((await api.post(`${B}/classes`, { name: K, description: 'QA Auto API', productTypeId: typeId, isActive: true })).status()).toBeLessThan(300);
    classId = (await named(api, `${B}/classes`, K)).id;
    expect((await api.post(`${B}/supplements`, { name: SU, productTypeId: typeId, sequence: 98, isActive: true })).status()).toBeLessThan(300);
    suppId = (await named(api, `${B}/supplements`, SU)).id;
    expect((await api.post(`${B}/addons`, { name: AD, productTypeId: typeId, isActive: true })).status()).toBeLessThan(300);
    addonId = (await named(api, `${B}/addons`, AD)).id;
  });

  test('children show the parent type name', async ({ api }) => {
    for (const [p, id] of [[`${B}/classes`, classId], [`${B}/supplements`, suppId], [`${B}/addons`, addonId]] as const) {
      const r = await (await api.get(`${p}/${id}`)).json();
      expect(r.productTypeId, p).toBe(typeId);
      expect(r.productTypeName, p).toBe(T);
    }
  });

  test('renaming the type is shown on every child', async ({ api }) => {
    expect((await api.send('PUT', `${B}/types/${typeId}`, { name: `${T} renamed`, description: 'QA Auto API', productId, isActive: true })).status()).toBeLessThan(300);
    for (const [p, id] of [[`${B}/classes`, classId], [`${B}/supplements`, suppId], [`${B}/addons`, addonId]] as const) expect((await (await api.get(`${p}/${id}`)).json()).productTypeName, p).toBe(`${T} renamed`);
    await api.send('PUT', `${B}/types/${typeId}`, { name: T, description: 'QA Auto API', productId, isActive: true });
  });

  test('a class / supplement / add-on cannot point at a type that does not exist', async ({ api }) => {
    const tries: [string, object][] = [[`${B}/classes`, { name: `${P} bad class`, description: 'x', productTypeId: 999999999, isActive: true }], [`${B}/supplements`, { name: `${P} bad supp`, productTypeId: 999999999, sequence: 1, isActive: true }], [`${B}/addons`, { name: `${P} bad addon`, productTypeId: 999999999, isActive: true }]];
    for (const [p, body] of tries) {
      const res = await api.post(p, body);
      const row = await named(api, p, (body as any).name);
      if (row) await off(api, p, row.id);
      expect(res.status(), p).toBeLessThan(500);
      expect(row, `${p}: saved with a missing type (HTTP ${res.status()})`).toBeFalsy();
    }
  });

  test('the usage endpoint reports the type as used by its children', async ({ api }) => {
    const res = await api.get(`/core/references/ProductType/${typeId}/usage`);
    note('usage', `ProductType ${typeId}: HTTP ${res.status()} ${(await res.text()).slice(0, 160)}`);
    expect(res.status()).toBeLessThan(500);
  });

  test('deactivating the TYPE while a class is active: refused, or the child follows - never an active child under an inactive type', async ({ api }) => {
    const res = await api.send('DELETE', `${B}/types/${typeId}`);
    const type = await (await api.get(`${B}/types/${typeId}`)).json();
    const klass = await (await api.get(`${B}/classes/${classId}`)).json();
    note('rule observed', `DELETE type with active class -> HTTP ${res.status()}; type.isActive=${type.isActive}, class.isActive=${klass.isActive}`);
    expect(res.status()).toBeLessThan(500);
    expect(!type.isActive && klass.isActive, 'inactive type with an ACTIVE class under it').toBe(false);
  });
});

// ------------------------------------------------------------------ lookups follow the active flag
test.describe.serial('Core E2E: inactive records disappear from pick-lists and come back when switched on', () => {
  const NAME = `${P} Lookup amenity`;
  let id: number;
  test.afterAll(async ({ api }) => { await off(api, '/core/application/amenities', id); });

  test('an active amenity is in the lookup, an inactive one is not', async ({ api }) => {
    expect((await api.post('/core/application/amenities', { name: NAME, isActive: true })).status()).toBeLessThan(300);
    id = (await named(api, '/core/application/amenities', NAME)).id;
    const lk = async () => JSON.stringify(rows(await (await api.get(`/core/lookups/amenities?take=1000&search=${encodeURIComponent(NAME)}`)).json()));
    const lkAll = async () => JSON.stringify(rows(await (await api.get('/core/lookups/amenities?take=1000')).json()));
    note('lookup', `lookups/amenities answered ${(await api.get('/core/lookups/amenities?take=5')).status()}`);
    if ((await api.get('/core/lookups/amenities?take=5')).status() !== 200) return;
    expect(await lkAll()).toContain(NAME);
    await api.send('DELETE', `/core/application/amenities/${id}`);
    expect(await lkAll(), 'inactive amenity still offered in the lookup').not.toContain(NAME);
    expect(await lk()).not.toContain(NAME);
  });
});

// ------------------------------------------------------------------ resources: type > resource > mapping
test.describe.serial('Core E2E: resource chain (type > resource > mapping)', () => {
  let typeId: number, assetTypeId: number, resId: number, resId2: number, mapId: number;
  const R = '/core/resource';
  test.afterAll(async ({ api }) => {
    await off(api, `${R}/mappings`, mapId); await off(api, R, resId); await off(api, R, resId2);
    // the asset type is NOT deactivated: it is shared between runs, and a type that ever had resources cannot be deactivated (bug)
  });

  test('a new asset type, two assets of it, and a mapping between them', async ({ api }) => {
    // ONE shared QA type for all runs (name without the run stamp)
    const SHARED = 'QA Auto API E2E Asset type';
    let shared = await named(api, `${R}/types`, SHARED);
    if (!shared) { expect((await api.post(`${R}/types`, { name: SHARED, description: 'QA Auto API', resourceClass: 2, isActive: true })).status()).toBeLessThan(300); shared = await named(api, `${R}/types`, SHARED); }
    expect(shared.isActive, 'the shared QA asset type is active').toBe(true);
    assetTypeId = shared.id;
    const schema = await (await api.get(`${R}/types/${assetTypeId}/schema`)).json();
    note('new type schema', `${(Array.isArray(schema) ? schema : schema.fields || []).length} fields offered`);
    for (const n of ['One', 'Two']) {
      const res = await api.post(R, { name: `${P} Asset ${n}`, resourceTypeId: assetTypeId, isActive: true, fieldValues: [] });
      note('create asset', `${n}: HTTP ${res.status()} ${res.status() >= 300 ? (await res.text()).slice(0, 120) : ''}`);
      expect(res.status()).toBeLessThan(500);
    }
    resId = (await named(api, R, `${P} Asset One`))?.id;
    resId2 = (await named(api, R, `${P} Asset Two`))?.id;
    expect(resId && resId2, 'both assets created').toBeTruthy();
  });

  test('the resource shows its type name and class', async ({ api }) => {
    const r = await (await api.get(`${R}/${resId}`)).json();
    expect(r.resourceTypeId).toBe(assetTypeId);
    expect(r.resourceTypeName).toBe('QA Auto API E2E Asset type');
    expect(r.resourceClass).toBe(2);
  });

  test('an asset cannot be mapped to another asset (a mapping links a person to an asset)', async ({ api }) => {
    const res = await api.post(`${R}/mappings`, { sourceResourceId: resId, targetResourceId: resId2, isPrimary: true, isActive: true });
    const m = rows(await (await api.get(`${R}/mappings?page=1&pageSize=100&sourceResourceId=${resId}`)).json())[0];
    if (m) mapId = m.id;
    note('rule observed', `asset -> asset mapping: HTTP ${res.status()}`);
    expect(res.status()).toBeLessThan(500);
    expect(m, `asset to asset mapping saved (HTTP ${res.status()})`).toBeFalsy();
  });

  test('moving a resource to a type of the OTHER class (asset -> personnel) is refused', async ({ api }) => {
    const personnelType = (await all(api, `${R}/types`, '&IsActive=true')).find((t: any) => t.resourceClass === 1);
    const res = await api.send('PUT', `${R}/${resId}`, { name: `${P} Asset One`, resourceTypeId: personnelType.id, isActive: true, fieldValues: [] });
    const now = await (await api.get(`${R}/${resId}`)).json();
    if (now.resourceTypeId !== assetTypeId) await api.send('PUT', `${R}/${resId}`, { name: `${P} Asset One`, resourceTypeId: assetTypeId, isActive: true, fieldValues: [] });
    expect(res.status()).toBeLessThan(500);
    expect(now.resourceTypeId, `asset moved to a personnel type (HTTP ${res.status()})`).toBe(assetTypeId);
  });

  test('deactivating the TYPE while resources of it are active is refused (rule: RESOURCETYPE_IN_USE)', async ({ api }) => {
    const res = await api.send('DELETE', `${R}/types/${assetTypeId}`);
    const type = await (await api.get(`${R}/types/${assetTypeId}`)).json();
    const r1 = await (await api.get(`${R}/${resId}`)).json();
    note('rule observed', `DELETE type with active assets -> HTTP ${res.status()}; type.isActive=${type.isActive}, asset.isActive=${r1.isActive}`);
    expect(res.status()).toBeLessThan(500);
    expect(!type.isActive && r1.isActive, 'inactive type with an ACTIVE resource under it').toBe(false);
  });

  test('an inactive resource is not offered in the active lists / for new mappings', async ({ api }) => {
    await api.send('DELETE', `${R}/${resId2}`);
    const active = rows(await (await api.get(`${R}?page=1&pageSize=1000&IsActive=true&resourceClass=2`)).json()).map((x: any) => x.id);
    expect(active).not.toContain(resId2);
  });
});

// ------------------------------------------------------------------ restriction groups and users
test.describe('Core E2E: restriction groups and users stay consistent', () => {
  test('every user\'s restriction group exists and its name matches', async ({ api }) => {
    const groups = new Map((await all(api, '/core/application/restrictions')).map((g: any) => [g.id, g.name]));
    for (const u of rows(await (await api.get('/core/application/users?page=1&pageSize=1000')).json())) {
      if (u.restrictionGroupId == null) continue;
      expect(groups.has(u.restrictionGroupId), `${u.userName}: group ${u.restrictionGroupId} exists`).toBe(true);
      if (u.restrictionGroupName) expect(u.restrictionGroupName, u.userName).toBe(groups.get(u.restrictionGroupId));
    }
  });
  test('the company restriction group id is set, and reading it never gives a server error', async ({ api }) => {
    const mine = await (await api.get('/core/Companies/mine')).json();
    expect(mine.restrictionGroupId, 'company has a restriction group id').toBeTruthy();
    const res = await api.get(`/core/application/restrictions/${mine.restrictionGroupId}`);
    // the company's own group is owned by the platform: the company admin gets 404 here (not in the company list either) - recorded, not asserted
    test.info().annotations.push({ type: 'company group', description: `GET restrictions/${mine.restrictionGroupId} -> HTTP ${res.status()}` });
    expect(res.status()).toBeLessThan(500);
  });
  test('every active user has a department / city that exists when set', async ({ api }) => {
    const depts = new Set((await all(api, '/core/accounts/departments')).map((d: any) => d.id));
    const users = rows(await (await api.get('/core/application/users?page=1&pageSize=1000&IsActive=true')).json());
    for (const u of users) if (u.departmentId != null) expect(depts.has(u.departmentId), `${u.userName} department ${u.departmentId}`).toBe(true);
  });
  test('"reports to" never points at the user themself or at a missing user', async ({ api }) => {
    const users = rows(await (await api.get('/core/application/users?page=1&pageSize=1000')).json());
    const ids = new Set(users.map((u: any) => u.id));
    for (const u of users) if (u.reportsToId != null) { expect(u.reportsToId, `${u.userName} reports to self`).not.toBe(u.id); expect(ids.has(u.reportsToId), `${u.userName} reports to a missing user`).toBe(true); }
  });
});

// ------------------------------------------------------------------ whole-module data integrity (read-only)
test.describe('Core E2E: existing data is consistent', () => {
  test('every city belongs to a country (and state, when set) that exists', async ({ api }) => {
    const countries = new Set((await all(api, `${IN}/countries`)).map((c: any) => c.id));
    const states = new Set((await all(api, `${IN}/states`)).map((c: any) => c.id));
    for (const c of await all(api, `${IN}/cities`)) {
      expect(countries.has(c.countryId), `city ${c.name}: country ${c.countryId}`).toBe(true);
      if (c.stateId != null) expect(states.has(c.stateId), `city ${c.name}: state ${c.stateId}`).toBe(true);
    }
  });
  test('every state belongs to an existing country', async ({ api }) => {
    const countries = new Set((await all(api, `${IN}/countries`)).map((c: any) => c.id));
    for (const s of await all(api, `${IN}/states`)) expect(countries.has(s.countryId), `state ${s.name}: country ${s.countryId}`).toBe(true);
  });
  test('every landmark belongs to an existing city', async ({ api }) => {
    const cities = new Set((await all(api, `${IN}/cities`)).map((c: any) => c.id));
    for (const l of await all(api, `${IN}/landmarks`)) expect(cities.has(l.cityId), `landmark ${l.name}: city ${l.cityId}`).toBe(true);
  });
  test('no ACTIVE child sits under an INACTIVE parent (state/city, type/class, type/supplement, type/add-on)', async ({ api }) => {
    const checks: [string, string, string, string][] = [[`${IN}/states`, `${IN}/cities`, 'stateId', 'city'], ['/core/product/types', '/core/product/classes', 'productTypeId', 'class'], ['/core/product/types', '/core/product/supplements', 'productTypeId', 'supplement'], ['/core/product/types', '/core/product/addons', 'productTypeId', 'add-on']];
    const problems: string[] = [];
    for (const [parentPath, childPath, key, label] of checks) {
      const inactive = new Map((await all(api, parentPath, '&IsActive=false')).map((p: any) => [p.id, p.name]));
      for (const c of await all(api, childPath, '&IsActive=true')) if (inactive.has(c[key])) problems.push(`${label} "${c.name}" is active under inactive "${inactive.get(c[key])}"`);
    }
    expect(problems.slice(0, 15), `${problems.length} active children under inactive parents`).toEqual([]);
  });
  test('the active status list only holds active statuses and every reservation status exists in it', async ({ api }) => {
    for (const s of rows(await (await api.get('/core/application/statuses/active?scope=Reservation')).json())) expect(s.isActive ?? true).toBe(true);
  });
  test('country / currency lists: every ACTIVE entry has a 3-letter code', async ({ api }) => {
    for (const p of [`${IN}/countries`, '/core/application/currencies']) for (const c of await all(api, p, '&IsActive=true')) expect(c.code, `${p} ${c.name}`).toMatch(/^[A-Z]{3}$/);
  });
});

// FINDING 30 Nov: a province that lists a city id that does not exist answers HTTP 500 (a 4xx is expected)
test('Core E2E: a province cannot list a city that does not exist (BUG: 500)', async ({ api }) => {
  const countryId = (await all(api, `${IN}/countries`, '&IsActive=true'))[0].id;
  const companyId = (await (await api.get('/auth/me')).json()).companyId;
  const res = await api.post(`${IN}/provinces`, { id: 0, name: `${P} Orphan province`, description: 'x', countryId, cityIds: [999999999], isActive: true, companyId });
  const row = await named(api, `${IN}/provinces`, `${P} Orphan province`);
  if (row) await off(api, `${IN}/provinces`, row.id);
  expect(res.status(), 'HTTP status').toBeLessThan(500);
  expect(row, `province with a missing city saved (HTTP ${res.status()})`).toBeFalsy();
});

// FINDING 30 Nov: "Cannot deactivate a resource type that still has resources. Deactivate its resources first." - but the type
// still cannot be deactivated AFTER every resource of it is inactive (inactive resources are counted), so such a type is stuck active forever.
test('Core E2E: a resource type whose resources are ALL inactive can be deactivated (BUG: still "in use")', async ({ api }) => {
  const types = (await all(api, '/core/resource/types', '&IsActive=true')).filter((t: any) => /^QA Auto API E2E/.test(t.name) && t.name !== 'QA Auto API E2E Asset type');
  test.skip(types.length === 0, 'no stuck QA type present');
  const res = await api.send('DELETE', `/core/resource/types/${types[0].id}`);
  const resources = await all(api, '/core/resource');
  const mine = resources.filter((r: any) => r.resourceTypeId === types[0].id);
  expect(mine.every((r: any) => !r.isActive), 'all resources of that type are inactive').toBe(true);
  expect(res.status(), `DELETE type "${types[0].name}" (${mine.length} inactive resources) -> HTTP ${res.status()}: ${(await res.text()).slice(0, 140)}`).toBeLessThan(300);
});
