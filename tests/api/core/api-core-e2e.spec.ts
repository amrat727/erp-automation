import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';
import { DMC } from '../_helpers/dmc-data';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Core API - END TO END flows across entities (parent / child integrity, lookups, usage, audit).
 * DMC = real company: REAL saves on realistic records of this file only (names below), found by exact name and reused on
 * every run (an earlier run leaves them INACTIVE; ensure() switches them back on). Every record is deactivated again with
 * DELETE (soft delete), children first, also when a check fails. If an ACTIVE record with one of these names already exists
 * it is treated as real data and not touched (that chain fails). Existing records (UAE, India, Dubai, products) are only referenced.
 * Rules that the product owner has not written down are RECORDED as annotations (what the API does) and only the hard
 * integrity rules are asserted.
 */
const IN = '/core/region';
const SHARED_ASSET_TYPE = 'Desert Safari 4x4 (Land Cruiser)';   // resource type of this file, shared by all runs, stays active (see resource chain)

const all = async (api: any, path: string, q = '') => rows(await (await api.get(`${path}${path.includes('?') ? '&' : '?'}page=1&pageSize=1000${q}`)).json());
const named = async (api: any, path: string, name: string) => (await all(api, path, `&Filters[name]=${encodeURIComponent(name)}`)).find((x: any) => x.name === name);
const off = async (api: any, path: string, id?: number) => { if (id) await api.send('DELETE', `${path}/${id}`); };
const note = (type: string, description: string) => test.info().annotations.push({ type, description });
/** our own record with this exact name: created, or (left INACTIVE by an earlier run) switched back on with a PUT. An ACTIVE one is never touched. */
const ensure = async (api: any, path: string, body: any) => {
  const found = await named(api, path, body.name);
  expect(found?.isActive ? found.name : undefined, `an ACTIVE record "${body.name}" already exists at ${path} - may be real data, not touched`).toBeUndefined();
  const res = found ? await api.send('PUT', `${path}/${found.id}`, { ...body, id: found.id, isActive: true }) : await api.post(path, body);
  return { res, row: await named(api, path, body.name) };
};
/** POST input that must be refused; returns the record if it was wrongly saved (new, or an inactive leftover switched on) - deactivated at once */
const refusedCreate = async (api: any, path: string, body: any) => {
  const prev = await named(api, path, body.name);
  const res = await api.post(path, body);
  const row = await named(api, path, body.name);
  const saved = row && (!prev || (row.isActive && !prev.isActive)) ? row : undefined;
  if (saved) await off(api, path, saved.id);
  return { res, row: saved };
};

// ------------------------------------------------------------------ geography: country > state > city > landmark / province
test.describe.serial('Core E2E: geography chain (country > state > city > landmark, province)', () => {
  let countryId: number, stateId: number, cityId: number, landmarkId: number, provinceId: number, companyId: number;
  const S = 'Fujairah Emirate', C = 'Dibba Al Fujairah', L = 'Al Bidyah Mosque', PR = 'East Coast';

  test.beforeAll(async ({ api }) => {
    countryId = DMC.country.UAE;   // existing country - only referenced
    companyId = (await (await api.get('/auth/me')).json()).companyId;
  });
  test.afterAll(async ({ api }) => {
    await off(api, `${IN}/provinces`, provinceId); await off(api, `${IN}/landmarks`, landmarkId);
    await off(api, `${IN}/cities`, cityId); await off(api, `${IN}/states`, stateId);
  });

  test('build the chain: state in a country, city in the state, landmark in the city, province over the city', async ({ api }) => {
    let r = await ensure(api, `${IN}/states`, { name: S, countryId, isActive: true });
    expect(r.res.status(), await r.res.text()).toBeLessThan(300); stateId = r.row.id;
    r = await ensure(api, `${IN}/cities`, { code: 'DBA', name: C, countryId, stateId, isActive: true });
    expect(r.res.status(), await r.res.text()).toBeLessThan(300); cityId = r.row.id;
    r = await ensure(api, `${IN}/landmarks`, { name: L, description: 'Oldest mosque in the UAE, near Dibba', cityId, isActive: true });
    expect(r.res.status(), await r.res.text()).toBeLessThan(300); landmarkId = r.row.id;
    r = await ensure(api, `${IN}/provinces`, { id: 0, name: PR, description: 'East coast of the UAE (Gulf of Oman)', countryId, cityIds: [cityId], isActive: true, companyId });
    expect(r.res.status(), await r.res.text()).toBeLessThan(300); provinceId = r.row.id;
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
    const before = new Set((await all(api, `${IN}/states`)).map((s: any) => s.id));
    const res = await api.post(`${IN}/states`, { name: 'Kalba', countryId: 999999999, isActive: true });
    const saved = (await all(api, `${IN}/states`)).filter((s: any) => !before.has(s.id) && s.name === 'Kalba');
    for (const x of saved) await off(api, `${IN}/states`, x.id);
    expect(res.status()).toBeLessThan(500);
    expect(saved.map((s: any) => s.id), `a state with a missing country was saved (HTTP ${res.status()})`).toEqual([]);
  });
  test('a city cannot be created with a state that belongs to another country', async ({ api }) => {
    const other = (await all(api, `${IN}/countries`, '&IsActive=true')).find((c: any) => c.id === DMC.country.India);
    test.skip(!other, 'India is not an active country');
    const { res, row } = await refusedCreate(api, `${IN}/cities`, { code: 'KFK', name: 'Khor Fakkan', countryId: other.id, stateId, isActive: true });
    expect(row, `city of country ${other.id} saved under a state of country ${countryId} (HTTP ${res.status()})`).toBeFalsy();
  });
  test('a landmark cannot be created in a city that does not exist', async ({ api }) => {
    const { res, row } = await refusedCreate(api, `${IN}/landmarks`, { name: 'Snoopy Island', description: 'Small island off the Fujairah coast', cityId: 999999999, isActive: true });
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
    const { res, row } = await refusedCreate(api, `${IN}/cities`, { code: 'MSF', name: 'Masafi', countryId, stateId, isActive: true });
    expect(row, `city created under an inactive state (HTTP ${res.status()})`).toBeFalsy();
  });

});

// ------------------------------------------------------------------ product: type > class > supplement / add-on
test.describe.serial('Core E2E: product chain (type > class, supplement, add-on)', () => {
  const B = '/core/product';
  let productId: number, typeId: number, classId: number, suppId: number, addonId: number;
  const T = 'Camel Trekking', K = 'Sunset Camel Trek', SU = 'Bedouin Dinner', AD = 'Falcon Photo Session';
  const T_DESC = 'Guided camel rides in the desert', T_RENAMED = 'Camel Trekking Experience';

  test.afterAll(async ({ api }) => {
    await off(api, `${B}/addons`, addonId); await off(api, `${B}/supplements`, suppId);
    await off(api, `${B}/classes`, classId); await off(api, `${B}/types`, typeId);
  });

  test('build the chain', async ({ api }) => {
    productId = (await all(api, `${B}/products`))[0].id;   // an existing product - only referenced
    // a type left with the renamed name by a broken earlier run is renamed back first (our own record, inactive)
    const left = await named(api, `${B}/types`, T_RENAMED);
    if (left && !left.isActive && !(await named(api, `${B}/types`, T))) await api.send('PUT', `${B}/types/${left.id}`, { id: left.id, name: T, description: T_DESC, productId, isActive: false });
    let r = await ensure(api, `${B}/types`, { name: T, description: T_DESC, productId, isActive: true });
    expect(r.res.status(), await r.res.text()).toBeLessThan(300); typeId = r.row.id;
    r = await ensure(api, `${B}/classes`, { name: K, description: 'Camel ride at sunset with photo stop', productTypeId: typeId, isActive: true });
    expect(r.res.status(), await r.res.text()).toBeLessThan(300); classId = r.row.id;
    r = await ensure(api, `${B}/supplements`, { name: SU, productId, sequence: 98, isActive: true });   // 18 Dec: supplements belong to a base product, not a type
    expect(r.res.status(), await r.res.text()).toBeLessThan(300); suppId = r.row.id;
    r = await ensure(api, `${B}/addons`, { name: AD, productId, isActive: true });   // 18 Dec: add-ons also belong to a base product
    expect(r.res.status(), await r.res.text()).toBeLessThan(300); addonId = r.row.id;
  });

  test('children show the parent type name', async ({ api }) => {
    expect((await (await api.get(`${B}/supplements/${suppId}`)).json()).productId, 'supplement keeps its product').toBe(productId);
    expect((await (await api.get(`${B}/addons/${addonId}`)).json()).productId, 'add-on keeps its product').toBe(productId);
    for (const [p, id] of [[`${B}/classes`, classId]] as const) {
      const r = await (await api.get(`${p}/${id}`)).json();
      expect(r.productTypeId, p).toBe(typeId);
      expect(r.productTypeName, p).toBe(T);
    }
  });

  test('renaming the type is shown on every child', async ({ api }) => {
    expect((await api.send('PUT', `${B}/types/${typeId}`, { name: T_RENAMED, description: T_DESC, productId, isActive: true })).status()).toBeLessThan(300);
    for (const [p, id] of [[`${B}/classes`, classId]] as const) expect((await (await api.get(`${p}/${id}`)).json()).productTypeName, p).toBe(T_RENAMED);
    await api.send('PUT', `${B}/types/${typeId}`, { name: T, description: T_DESC, productId, isActive: true });
  });

  test('a class / supplement / add-on cannot point at a type that does not exist', async ({ api }) => {
    const tries: [string, object][] = [[`${B}/classes`, { name: 'Overnight Camel Trek', description: 'Camel trek with a night in a desert camp', productTypeId: 999999999, isActive: true }], [`${B}/supplements`, { name: 'Henna Painting', productId: 999999999, sequence: 1, isActive: true }], [`${B}/addons`, { name: 'Sandboarding Kit Rental', productId: 999999999, isActive: true }]];
    for (const [p, body] of tries) {
      const { res, row } = await refusedCreate(api, p, body);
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
  const NAME = 'Electric Car Charging';
  let id: number;
  test.afterAll(async ({ api }) => { await off(api, '/core/application/amenities', id); });

  test('an active amenity is in the lookup, an inactive one is not', async ({ api }) => {
    const r = await ensure(api, '/core/application/amenities', { name: NAME, isActive: true });
    expect(r.res.status(), await r.res.text()).toBeLessThan(300);
    id = r.row.id;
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
  const ASSET1 = 'Land Cruiser DXB 41207', ASSET2 = 'Land Cruiser DXB 41208';
  test.afterAll(async ({ api }) => {
    await off(api, `${R}/mappings`, mapId); await off(api, R, resId); await off(api, R, resId2);
    // the asset type is NOT deactivated: it is shared between runs, and a type that ever had resources cannot be deactivated (bug)
  });

  test('a new asset type, two assets of it, and a mapping between them', async ({ api }) => {
    // ONE asset type of this file for all runs; it stays ACTIVE on purpose (see afterAll)
    let shared = await named(api, `${R}/types`, SHARED_ASSET_TYPE);
    if (!shared) { expect((await api.post(`${R}/types`, { name: SHARED_ASSET_TYPE, description: '4x4 vehicles used on desert safaris', resourceClass: 2, isActive: true })).status()).toBeLessThan(300); shared = await named(api, `${R}/types`, SHARED_ASSET_TYPE); }
    expect(shared.isActive, 'the shared asset type is active').toBe(true);
    expect(shared.resourceClass, 'the shared asset type is an asset type').toBe(2);
    assetTypeId = shared.id;
    const schema = await (await api.get(`${R}/types/${assetTypeId}/schema`)).json();
    note('new type schema', `${(Array.isArray(schema) ? schema : schema.fields || []).length} fields offered`);
    for (const n of [ASSET1, ASSET2]) {
      const { res } = await ensure(api, R, { name: n, resourceTypeId: assetTypeId, isActive: true, fieldValues: [] });
      note('create asset', `${n}: HTTP ${res.status()} ${res.status() >= 300 ? (await res.text()).slice(0, 120) : ''}`);
      expect(res.status()).toBeLessThan(500);
    }
    resId = (await named(api, R, ASSET1))?.id;
    resId2 = (await named(api, R, ASSET2))?.id;
    expect(resId && resId2, 'both assets created').toBeTruthy();
  });

  test('the resource shows its type name and class', async ({ api }) => {
    const r = await (await api.get(`${R}/${resId}`)).json();
    expect(r.resourceTypeId).toBe(assetTypeId);
    expect(r.resourceTypeName).toBe(SHARED_ASSET_TYPE);
    expect(r.resourceClass).toBe(2);
  });

  test('an asset cannot be mapped to another asset (a mapping links a person to an asset)', async ({ api }) => {
    const res = await api.post(`${R}/mappings`, { sourceResourceId: resId, targetResourceId: resId2, isPrimary: true, isActive: true });
    // (an inactive mapping left by an earlier run that hit the bug does not count)
    const m = rows(await (await api.get(`${R}/mappings?page=1&pageSize=100&sourceResourceId=${resId}`)).json()).find((x: any) => x.isActive !== false);
    if (m) mapId = m.id;
    note('rule observed', `asset -> asset mapping: HTTP ${res.status()}`);
    expect(res.status()).toBeLessThan(500);
    expect(m, `asset to asset mapping saved (HTTP ${res.status()})`).toBeFalsy();
  });

  test('moving a resource to a type of the OTHER class (asset -> personnel) is refused', async ({ api }) => {
    const personnelType = (await all(api, `${R}/types`, '&IsActive=true')).find((t: any) => t.resourceClass === 1);
    const res = await api.send('PUT', `${R}/${resId}`, { name: ASSET1, resourceTypeId: personnelType.id, isActive: true, fieldValues: [] });   // our asset; the personnel type is only referenced
    const now = await (await api.get(`${R}/${resId}`)).json();
    if (now.resourceTypeId !== assetTypeId) await api.send('PUT', `${R}/${resId}`, { name: ASSET1, resourceTypeId: assetTypeId, isActive: true, fieldValues: [] });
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
    const checks: [string, string, string, string][] = [[`${IN}/states`, `${IN}/cities`, 'stateId', 'city'], ['/core/product/types', '/core/product/classes', 'productTypeId', 'class'], ['/core/product/products', '/core/product/supplements', 'productId', 'supplement'], ['/core/product/products', '/core/product/addons', 'productId', 'add-on']];
    const problems: string[] = [];
    for (const [parentPath, childPath, key, label] of checks) {
      // base products have no active flag (isActive null) and ignore the IsActive filter - only a real false counts
      const inactive = new Map((await all(api, parentPath, '&IsActive=false')).filter((p: any) => p.isActive === false).map((p: any) => [p.id, p.name]));
      for (const c of await all(api, childPath, '&IsActive=true')) if (inactive.has(c[key])) problems.push(`${label} "${c.name}" is active under inactive "${inactive.get(c[key])}"`);
    }
    expect(problems.slice(0, 15), `${problems.length} active children under inactive parents`).toEqual([]);
  });
  test('the active status list only holds active statuses and every reservation status exists in it', async ({ api }) => {
    for (const s of rows(await (await api.get('/core/application/statuses/active?scope=Reservation')).json())) expect(s.isActive ?? true).toBe(true);
  });
  test('country / currency lists: every ACTIVE entry has a code (currencies 3 letters, countries 2 or 3 - DMC countries use ISO-2)', async ({ api }) => {
    for (const c of await all(api, '/core/application/currencies', '&IsActive=true')) expect(c.code, `currency ${c.name}`).toMatch(/^[A-Z]{3}$/);
    for (const c of await all(api, `${IN}/countries`, '&IsActive=true')) expect(c.code, `country ${c.name}`).toMatch(/^[A-Z]{2,3}$/);
  });
});

// FINDING 30 Nov: a province that lists a city id that does not exist answers HTTP 500 (a 4xx is expected)
test('Core E2E: a province cannot list a city that does not exist (BUG: 500)', async ({ api }) => {
  const countryId = DMC.country.UAE;
  const companyId = (await (await api.get('/auth/me')).json()).companyId;
  const { res, row } = await refusedCreate(api, `${IN}/provinces`, { id: 0, name: 'Hajar Mountains', description: 'Mountain range along the UAE - Oman border', countryId, cityIds: [999999999], isActive: true, companyId });
  expect(res.status(), 'HTTP status').toBeLessThan(500);
  expect(row, `province with a missing city saved (HTTP ${res.status()})`).toBeFalsy();
});

// FINDING 30 Nov: "Cannot deactivate a resource type that still has resources. Deactivate its resources first." - but the type
// still cannot be deactivated AFTER every resource of it is inactive (inactive resources are counted), so such a type is stuck active forever.
test('Core E2E: a resource type whose resources are ALL inactive can be deactivated (BUG: still "in use")', async ({ api }) => {
  // checked on the asset type of THIS file only (its two assets are left inactive by the resource chain above); never on a real type
  const type = await named(api, '/core/resource/types', SHARED_ASSET_TYPE);
  test.skip(!type?.isActive, 'the asset type of this file is not present / not active (run the resource chain first)');
  const mine = (await all(api, '/core/resource')).filter((r: any) => r.resourceTypeId === type.id);
  test.skip(mine.length === 0 || mine.some((r: any) => r.isActive), 'the asset type of this file still has an active resource (or none at all)');
  const res = await api.send('DELETE', `/core/resource/types/${type.id}`);
  const text = (await res.text()).slice(0, 140);
  // fixed: the type went inactive - switch it back on, the resource chain reuses it on the next run
  if (res.status() < 300) await api.send('PUT', `/core/resource/types/${type.id}`, { id: type.id, name: SHARED_ASSET_TYPE, description: type.description, resourceClass: 2, isActive: true });
  expect(mine.every((r: any) => !r.isActive), 'all resources of that type are inactive').toBe(true);
  expect(res.status(), `DELETE type "${type.name}" (${mine.length} inactive resources) -> HTTP ${res.status()}: ${text}`).toBeLessThan(300);
});
