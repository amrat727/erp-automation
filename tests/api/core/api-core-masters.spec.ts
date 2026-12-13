import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Core module - API checks for the simple master lists (same rules the Core UI tests use):
 *   create -> appears in list/search -> duplicate refused -> blank/too-long name refused -> edit -> deactivate -> unknown id 404.
 * REAL saves on "QA Auto API ..." records only. DELETE on these screens only DEACTIVATES, so every record ends INACTIVE
 * (same as the UI tests). Anything a "must be refused" check accidentally saves is deactivated and reported as a failure.
 */
const STAMP = process.env.RUN_STAMP || 'KLMNPQ';

// Deactivate: a PUT with isActive=false, or - where the screen refuses that (Roles: "Reactivate this Role before editing it") - DELETE.
async function deactivate(api: any, base: string, id: number, body: object) {
  const put = await api.send('PUT', `${base}/${id}`, body);
  if (put.status() < 300) return put;
  return api.send('DELETE', `${base}/${id}`);
}

const firstId = async (api: any, path: string) => rows(await (await api.get(path)).json())[0]?.id;

type Master = { entity: string; base: string; extra?: (api: any) => Promise<object> };
const MASTERS: Master[] = [
  { entity: 'Role', base: '/core/application/contacttypes' },
  { entity: 'Amenity', base: '/core/application/amenities' },
  { entity: 'Theme', base: '/core/application/themes' },
  { entity: 'Language', base: '/core/application/languages' },
  { entity: 'View Type', base: '/core/product/viewtypes' },
  { entity: 'Room Category', base: '/core/product/roomcategories' },
  { entity: 'Department', base: '/core/accounts/departments' },
  { entity: 'Branch', base: '/core/accounts/branches', extra: async api => ({ cityId: rows(await (await api.get('/core/region/cities?page=1&pageSize=1')).json())[0]?.id }) },
  // Region (need a parent country / city)
  { entity: 'State', base: '/core/region/states', extra: async api => ({ countryId: await firstId(api, '/core/region/countries?page=1&pageSize=1') }) },
  { entity: 'City', base: '/core/region/cities', extra: async api => ({ code: `QA${STAMP.slice(0, 4)}`, countryId: await firstId(api, '/core/region/countries?page=1&pageSize=1') }) },
  { entity: 'Market', base: '/core/region/markets', extra: async api => ({ countryIds: [await firstId(api, '/core/region/countries?page=1&pageSize=1')] }) },
  { entity: 'Landmark', base: '/core/region/landmarks', extra: async api => ({ description: 'QA Auto API', cityId: await firstId(api, '/core/region/cities?page=1&pageSize=1') }) },
  { entity: 'Province', base: '/core/region/provinces', extra: async api => {
      const me = await (await api.get('/auth/me')).json();
      const countryId = await firstId(api, '/core/region/countries?page=1&pageSize=1');
      const cities = rows(await (await api.get('/core/region/cities?page=1&pageSize=1000')).json()).filter((c: any) => c.countryId === countryId);
      return { id: 0, description: 'QA Auto API', countryId, cityIds: cities.slice(0, 1).map((c: any) => c.id), companyId: me.companyId };
    } },
  // Status (all flags off, stage 0 - a QA status that no reservation can use)
  { entity: 'Status', base: '/core/application/statuses', extra: async () => ({ service: false, reservation: false, quote: false, quoteReserve: false, liability: false, revenue: false, allotment: false, autoEmail: false, isChangeable: false, stage: 0, statusColour: '#808080' }) },
  // Resource (class 1 = Personnel, 2 = Asset)
  { entity: 'Resource Type', base: '/core/resource/types', extra: async () => ({ description: 'QA Auto API', resourceClass: 1 }) },
  // Product (need a parent product / product type)
  { entity: 'Product Type', base: '/core/product/types', extra: async api => ({ description: 'QA Auto API', productId: await firstId(api, '/core/product/products') }) },
  { entity: 'Product Class', base: '/core/product/classes', extra: async api => ({ description: 'QA Auto API', productTypeId: await firstId(api, '/core/product/types?page=1&pageSize=1') }) },
  { entity: 'Room Type', base: '/core/product/roomtypes' },
  { entity: 'Supplement', base: '/core/product/supplements', extra: async api => ({ sequence: 99, productTypeId: await firstId(api, '/core/product/types?page=1&pageSize=1') }) },
  { entity: 'Add-on', base: '/core/product/addons', extra: async api => ({ productTypeId: await firstId(api, '/core/product/types?page=1&pageSize=1') }) },
];

for (const m of MASTERS) {
  const NAME = `QA Auto API ${m.entity} ${STAMP}`;
  const list = async (api: any, q = '') => rows(await (await api.get(`${m.base}?page=1&pageSize=1000${q}`)).json());
  const ids = async (api: any) => new Set((await list(api)).map((x: any) => x.id));

  test.describe.serial(`Core API: ${m.entity} (${m.base})`, () => {
    let id: number;
    let extra: object = {};
    let before: Set<number>;
    const body = (name: string, isActive = true) => ({ name, isActive, ...extra });

    test.beforeAll(async ({ api }) => { extra = m.extra ? await m.extra(api) : {}; before = await ids(api); });
    test.afterAll(async ({ api }) => {
      // deactivate every record this run created (also when a check above failed)
      for (const x of await list(api)) if (!before.has(x.id) && x.isActive) await deactivate(api, m.base, x.id, body(x.name, false));
    });

    test('list answers 200 with the standard fields', async ({ api }) => {
      const res = await api.get(`${m.base}?page=1&pageSize=5`);
      expect(res.status()).toBe(200);
      const r = rows(await res.json());
      expect(r.length).toBeGreaterThan(0);
      for (const k of ['id', 'name', 'isActive']) expect(r[0], k).toHaveProperty(k);
    });

    test('create saves an active record that shows in the list and in search', async ({ api }) => {
      const res = await api.post(m.base, body(NAME));
      expect(res.status(), await res.text()).toBeLessThan(300);
      const row = (await list(api)).find((x: any) => x.name === NAME);
      expect(row, 'in the list').toBeTruthy();
      expect(row.isActive).toBe(true);
      id = row.id;
      const found = rows(await (await api.get(`${m.base}?page=1&pageSize=50&Filters[name]=${encodeURIComponent(NAME)}`)).json());
      expect(found.map((x: any) => x.id)).toContain(id);
    });

    test('get by id returns the same record', async ({ api }) => {
      const res = await api.get(`${m.base}/${id}`);
      expect(res.status()).toBe(200);
      expect((await res.json()).name).toBe(NAME);
    });

    test('the same name again is refused (4xx) and not saved twice', async ({ api }) => {
      const res = await api.post(m.base, body(NAME));
      expect(res.status()).toBeGreaterThanOrEqual(400);
      expect(res.status()).toBeLessThan(500);
      expect((await list(api)).filter((x: any) => x.name === NAME)).toHaveLength(1);
    });

    test('the same name in other capitals is refused too', async ({ api }) => {
      const res = await api.post(m.base, body(NAME.toUpperCase()));
      expect(res.status(), 'duplicate ignoring case').toBeGreaterThanOrEqual(400);
    });

    test('edit changes the name', async ({ api }) => {
      const res = await api.send('PUT', `${m.base}/${id}`, body(`${NAME} edited`));
      expect(res.status(), await res.text()).toBeLessThan(300);
      expect((await (await api.get(`${m.base}/${id}`)).json()).name).toBe(`${NAME} edited`);
    });

    test('deactivate marks it inactive, the record stays, and the Active filter hides it', async ({ api }) => {
      const res = await deactivate(api, m.base, id, body(`${NAME} edited`, false));
      expect(res.status(), await res.text()).toBeLessThan(300);
      expect((await (await api.get(`${m.base}/${id}`)).json()).isActive).toBe(false);
      const active = rows(await (await api.get(`${m.base}?page=1&pageSize=1000&IsActive=true`)).json());
      expect(active.map((x: any) => x.id)).not.toContain(id);
      const inactive = rows(await (await api.get(`${m.base}?page=1&pageSize=1000&IsActive=false`)).json());
      expect(inactive.map((x: any) => x.id)).toContain(id);
    });

    test('unknown id gives 404 (get, edit, delete) - never a server error', async ({ api }) => {
      expect((await api.get(`${m.base}/999999999`)).status()).toBe(404);
      expect((await api.send('PUT', `${m.base}/999999999`, body('QA Auto API ghost'))).status()).toBe(404);
      expect((await api.send('DELETE', `${m.base}/999999999`)).status()).toBe(404);
    });

    test('delete on the record is accepted and leaves it inactive', async ({ api }) => {
      const res = await api.send('DELETE', `${m.base}/${id}`);
      expect(res.status(), await res.text()).toBeLessThan(300);
      const got = await api.get(`${m.base}/${id}`);
      if (got.status() === 200) expect((await got.json()).isActive).toBe(false);
      else expect(got.status()).toBe(404);
    });
  });

  // Separate (not serial) so one failure here never skips the checks above.
  // FINDING 30 Nov: the API SAVES blank names (HTTP 201) on these masters; the UI blocks them ("Name is required").
  // Each saved blank record is deactivated right away. After the first run a blank record exists, so later runs may get a
  // duplicate-name refusal instead and look green - judge this check on a clean data set.
  test.describe(`Core API: ${m.entity} - names that must be refused`, () => {
    let extra: object = {};
    const body = (name: string, isActive = true) => ({ name, isActive, ...extra });
    test.beforeAll(async ({ api }) => { extra = m.extra ? await m.extra(api) : {}; });
    test('a blank name is refused (BUG if it saves)', async ({ api }) => {
      const b = await ids(api);
      const codes: string[] = [];
      for (const name of ['', '   ']) codes.push(`${JSON.stringify(name)}=>${(await api.post(m.base, body(name))).status()}`);
      const saved = (await list(api)).filter((x: any) => !b.has(x.id));
      for (const x of saved) await deactivate(api, m.base, x.id, body(x.name, false));
      expect(saved, `blank names were saved: ${codes.join(', ')}`).toHaveLength(0);
    });

    test('a name over 150 characters is refused (BUG if it saves)', async ({ api }) => {
      const long = (`QA Auto API ${m.entity} ${STAMP} ` + 'x'.repeat(200)).slice(0, 151);
      const b = await ids(api);
      const res = await api.post(m.base, body(long));
      const saved = (await list(api)).filter((x: any) => !b.has(x.id));
      for (const x of saved) await deactivate(api, m.base, x.id, body(x.name.slice(0, 150), false));
      expect(saved, `151-character name saved with HTTP ${res.status()}`).toHaveLength(0);
    });

  });
}
