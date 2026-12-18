import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';
import { DMC } from '../_helpers/dmc-data';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Core module - API checks for the simple master lists (same rules the Core UI tests use):
 *   create -> appears in list/search -> duplicate refused -> blank/too-long name refused -> edit -> deactivate -> unknown id 404.
 * DMC = real company: every master gets ONE realistic record of this file (names below - different from the names
 * tests/api/validation/core-validation.spec.ts keeps). It is found by name and reused on every run: the run switches its own
 * INACTIVE record back on (renamed back), tests it, and leaves it INACTIVE under its "edited" name.
 * If an ACTIVE record with one of these names already exists it is treated as real data and not touched (that master fails).
 * Anything a "must be refused" check accidentally saves is deactivated and reported as a failure.
 * Statuses drive the booking workflow: read only here (writes skipped).
 */

// Deactivate: a PUT with isActive=false, or - where the screen refuses that (Roles: "Reactivate this Role before editing it") - DELETE.
async function deactivate(api: any, base: string, id: number, body: object) {
  const put = await api.send('PUT', `${base}/${id}`, body);
  if (put.status() < 300) return put;
  return api.send('DELETE', `${base}/${id}`);
}

const firstId = async (api: any, path: string) => rows(await (await api.get(path)).json())[0]?.id;

type Master = { entity: string; base: string; name: string; edited: string; extra?: (api: any) => Promise<object>; readOnly?: string };
const MASTERS: Master[] = [
  { entity: 'Role', base: '/core/application/contacttypes', name: 'Transport Coordinator', edited: 'Senior Transport Coordinator' },
  { entity: 'Amenity', base: '/core/application/amenities', name: 'Shisha Lounge', edited: 'Shisha Terrace' },
  { entity: 'Theme', base: '/core/application/themes', name: 'Desert Glamping', edited: 'Desert Glamping & Stargazing' },
  { entity: 'Language', base: '/core/application/languages', name: 'Swahili', edited: 'Kiswahili' },
  { entity: 'View Type', base: '/core/product/viewtypes', name: 'Lagoon View', edited: 'Partial Lagoon View' },
  { entity: 'Room Category', base: '/core/product/roomcategories', name: 'Grand Deluxe', edited: 'Grand Deluxe Plus' },
  { entity: 'Department', base: '/core/accounts/departments', name: 'Corporate Events', edited: 'Corporate Events & Incentives' },
  { entity: 'Branch', base: '/core/accounts/branches', name: 'Al Quoz Operations Office', edited: 'Al Quoz Transport Depot', extra: async () => ({ cityId: DMC.city.Dubai }) },
  // Region (need a parent country / city)
  { entity: 'State', base: '/core/region/states', name: 'Umm Al Quwain', edited: 'Umm Al Quwain Emirate', extra: async () => ({ countryId: DMC.country.UAE }) },
  { entity: 'City', base: '/core/region/cities', name: 'Hatta', edited: 'Hatta Mountain Town', extra: async () => ({ code: 'HTA', countryId: DMC.country.UAE }) },
  { entity: 'Market', base: '/core/region/markets', name: 'South East Asia', edited: 'South East Asia & Pacific', extra: async () => ({ countryIds: [] }) },
  { entity: 'Landmark', base: '/core/region/landmarks', name: 'Dubai Miracle Garden', edited: 'Dubai Miracle Garden & Butterfly Garden', extra: async () => ({ description: 'Flower garden in Al Barsha South', cityId: DMC.city.Dubai }) },
  { entity: 'Province', base: '/core/region/provinces', name: 'Al Gharbia', edited: 'Al Dhafra Region', extra: async api => {
      const me = await (await api.get('/auth/me')).json();
      return { id: 0, description: 'Western region of Abu Dhabi emirate', countryId: DMC.country.UAE, cityIds: [], companyId: me.companyId /* DMC: no real city is linked to a test province */ };
    } },
  // Statuses drive the booking workflow on DMC: never created / edited by tests
  { entity: 'Status', base: '/core/application/statuses', name: 'On Request - Awaiting Supplier', edited: 'On Request - Supplier Chased', readOnly: 'DMC: statuses drive the booking workflow - read only (no create / edit / deactivate)',
    extra: async () => ({ service: false, reservation: false, quote: false, quoteReserve: false, liability: false, revenue: false, allotment: false, autoEmail: false, isChangeable: false, stage: 0, statusColour: '#808080' }) },
  // Resource (class 1 = Personnel, 2 = Asset)
  { entity: 'Resource Type', base: '/core/resource/types', name: 'Desert Safari Driver', edited: 'Desert Safari Marshal', extra: async () => ({ description: 'Licensed 4x4 dune driver', resourceClass: 1 }) },
  // Product (need a parent product / product type)
  { entity: 'Product Type', base: '/core/product/types', name: 'Hot Air Balloon', edited: 'Hot Air Balloon Ride', extra: async api => ({ description: 'Sunrise balloon flight over the desert', productId: await firstId(api, '/core/product/products') }) },
  { entity: 'Product Class', base: '/core/product/classes', name: 'Serviced Residence', edited: 'Serviced Residence Deluxe', extra: async () => ({ description: 'Hotel with serviced residences', productTypeId: DMC.productType.Hotel }) },
  { entity: 'Room Type', base: '/core/product/roomtypes', name: 'Twin Sharing', edited: 'Twin Sharing with Extra Bed' },
  { entity: 'Supplement', base: '/core/product/supplements', name: 'Iftar Buffet - Ramadan', edited: 'Iftar and Suhoor - Ramadan', extra: async () => ({ sequence: 99, productId: 1 /* 18 Dec: supplements belong to a base product, 1 = Accommodation */ }) },
  { entity: 'Add-on', base: '/core/product/addons', name: 'Sandboarding Lesson', edited: 'Private Sandboarding Lesson', extra: async () => ({ productId: 5 /* 18 Dec: add-ons belong to a base product, 5 = Excursion */ }) },
];

for (const m of MASTERS) {
  const NAME = m.name, EDITED = m.edited;
  const list = async (api: any, q = '') => rows(await (await api.get(`${m.base}?page=1&pageSize=1000${q}`)).json());
  const ids = async (api: any) => new Set((await list(api)).map((x: any) => x.id));
  const ours = (x: any) => [NAME, EDITED, NAME.toUpperCase()].includes(x.name);

  test.describe.serial(`Core API: ${m.entity} (${m.base})`, () => {
    let id: number;
    let extra: object = {};
    let before: Set<number>;
    const body = (name: string, isActive = true) => ({ name, isActive, ...extra });

    test.beforeAll(async ({ api }) => { extra = m.extra ? await m.extra(api) : {}; before = await ids(api); });
    test.afterAll(async ({ api }) => {
      if (m.readOnly) return;
      // deactivate our own record and any copy of our names this run saved (also when a check above failed)
      for (const x of await list(api)) if (x.isActive && (x.id === id || (!before.has(x.id) && ours(x)))) await deactivate(api, m.base, x.id, body(x.name, false));
    });

    test('list answers 200 with the standard fields', async ({ api }) => {
      const res = await api.get(`${m.base}?page=1&pageSize=5`);
      expect(res.status()).toBe(200);
      const r = rows(await res.json());
      expect(r.length).toBeGreaterThan(0);
      for (const k of ['id', 'name', 'isActive']) expect(r[0], k).toHaveProperty(k);
    });

    test('create (or switch our own inactive record back on) saves an active record that shows in the list and in search', async ({ api }) => {
      test.skip(!!m.readOnly, m.readOnly);
      const found = (await list(api)).filter((x: any) => x.name === NAME || x.name === EDITED);
      const active = found.find((x: any) => x.isActive);
      expect(active, `an ACTIVE ${m.entity} "${active?.name}" already exists - may be real data, not touched`).toBeFalsy();
      const res = found.length ? await api.send('PUT', `${m.base}/${found[0].id}`, { ...body(NAME), id: found[0].id }) : await api.post(m.base, body(NAME));
      expect(res.status(), await res.text()).toBeLessThan(300);
      const row = (await list(api)).find((x: any) => x.name === NAME);
      expect(row, 'in the list').toBeTruthy();
      expect(row.isActive).toBe(true);
      id = row.id;
      const found2 = rows(await (await api.get(`${m.base}?page=1&pageSize=50&Filters[name]=${encodeURIComponent(NAME)}`)).json());
      expect(found2.map((x: any) => x.id)).toContain(id);
    });

    test('get by id returns the same record', async ({ api }) => {
      test.skip(!!m.readOnly, m.readOnly);
      const res = await api.get(`${m.base}/${id}`);
      expect(res.status()).toBe(200);
      expect((await res.json()).name).toBe(NAME);
    });

    test('the same name again is refused (4xx) and not saved twice', async ({ api }) => {
      test.skip(!!m.readOnly, m.readOnly);
      const res = await api.post(m.base, body(NAME));
      expect(res.status()).toBeGreaterThanOrEqual(400);
      expect(res.status()).toBeLessThan(500);
      expect((await list(api)).filter((x: any) => x.name === NAME)).toHaveLength(1);
    });

    test('the same name in other capitals is refused too', async ({ api }) => {
      test.skip(!!m.readOnly, m.readOnly);
      const res = await api.post(m.base, body(NAME.toUpperCase()));
      expect(res.status(), 'duplicate ignoring case').toBeGreaterThanOrEqual(400);
    });

    test('edit changes the name', async ({ api }) => {
      test.skip(!!m.readOnly, m.readOnly);
      const res = await api.send('PUT', `${m.base}/${id}`, body(EDITED));
      expect(res.status(), await res.text()).toBeLessThan(300);
      expect((await (await api.get(`${m.base}/${id}`)).json()).name).toBe(EDITED);
    });

    test('deactivate marks it inactive, the record stays, and the Active filter hides it', async ({ api }) => {
      test.skip(!!m.readOnly, m.readOnly);
      const res = await deactivate(api, m.base, id, body(EDITED, false));
      expect(res.status(), await res.text()).toBeLessThan(300);
      expect((await (await api.get(`${m.base}/${id}`)).json()).isActive).toBe(false);
      const active = rows(await (await api.get(`${m.base}?page=1&pageSize=1000&IsActive=true`)).json());
      expect(active.map((x: any) => x.id)).not.toContain(id);
      const inactive = rows(await (await api.get(`${m.base}?page=1&pageSize=1000&IsActive=false`)).json());
      expect(inactive.map((x: any) => x.id)).toContain(id);
    });

    test('unknown id gives 404 (get, edit, delete) - never a server error', async ({ api }) => {
      expect((await api.get(`${m.base}/999999999`)).status()).toBe(404);
      expect((await api.send('PUT', `${m.base}/999999999`, body(EDITED))).status()).toBe(404);
      expect((await api.send('DELETE', `${m.base}/999999999`)).status()).toBe(404);
    });

    test('delete on the record is accepted and leaves it inactive', async ({ api }) => {
      test.skip(!!m.readOnly, m.readOnly);
      const res = await api.send('DELETE', `${m.base}/${id}`);
      expect(res.status(), await res.text()).toBeLessThan(300);
      const got = await api.get(`${m.base}/${id}`);
      if (got.status() === 200) expect((await got.json()).isActive).toBe(false);
      else expect(got.status()).toBe(404);
    });
  });

  // Separate (not serial) so one failure here never skips the checks above.
  // FINDING 30 Nov (Sandbox): the API SAVED blank names (HTTP 201) on these masters; the UI blocks them ("Name is required").
  // Each saved blank record is deactivated right away. Once a blank record exists, later runs may get a
  // duplicate-name refusal instead and look green - judge this check on the first run on a company.
  test.describe(`Core API: ${m.entity} - names that must be refused`, () => {
    let extra: object = {};
    const body = (name: string, isActive = true) => ({ name, isActive, ...extra });
    test.beforeAll(async ({ api }) => { extra = m.extra ? await m.extra(api) : {}; });
    test('a blank name is refused (BUG if it saves)', async ({ api }) => {
      test.skip(!!m.readOnly, m.readOnly);
      const b = await ids(api);
      const codes: string[] = [];
      for (const name of ['', '   ']) codes.push(`${JSON.stringify(name)}=>${(await api.post(m.base, body(name))).status()}`);
      const saved = (await list(api)).filter((x: any) => !b.has(x.id) && !String(x.name ?? '').trim());   // only blank records this check saved
      for (const x of saved) await deactivate(api, m.base, x.id, body(x.name, false));
      expect(saved, `blank names were saved: ${codes.join(', ')}`).toHaveLength(0);
    });

    test('a name over 150 characters is refused (BUG if it saves)', async ({ api }) => {
      test.skip(!!m.readOnly, m.readOnly);
      const long = `${NAME} `.repeat(40).slice(0, 150).trimEnd().padEnd(151, "s");   // must not end in a space: the server trims it, and 150 is allowed
      const b = await ids(api);
      const res = await api.post(m.base, body(long));
      const saved = (await list(api)).filter((x: any) => !b.has(x.id) && String(x.name ?? '').startsWith(long.slice(0, 60)));   // only the long-name record this check saved
      for (const x of saved) await deactivate(api, m.base, x.id, body(x.name.slice(0, 150), false));
      expect(saved, `151-character name saved with HTTP ${res.status()}`).toHaveLength(0);
    });

  });
}
