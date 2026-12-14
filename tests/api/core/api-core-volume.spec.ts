import { test, expect, rows } from '../_helpers/api-fixtures';
import { BULK, pool, timed, walk } from '../_helpers/api-helpers';
import { skipUnlessWritesAllowed, skipUnlessBulkRecordsAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();
skipUnlessBulkRecordsAllowed();   // not on DMC: many permanent test-named records (14 Dec)

/*
 * Core API - VOLUME. Creates BULK rows (default 60, set API_BULK=200 for heavier) in two masters, then checks the lists under load:
 *   counts add up, every page of every page size shows each row exactly once, sorting is right, search finds each row,
 *   Active / Inactive filters add up to the total, response times stay reasonable, and everything is deactivated again.
 * Also pages through the BIG EXISTING lists (cities, countries, users, ...) with many page sizes and compares the results.
 * REAL saves on "QA Auto API Vol <stamp>" records only; all end INACTIVE (DELETE = soft delete), also if a check fails.
 */
const STAMP = process.env.RUN_STAMP || 'KLMNPQ';
const PREFIX = `QA Auto API Vol ${STAMP}`;
const MASTERS: [string, string][] = [['Amenity', '/core/application/amenities'], ['Room Category', '/core/product/roomcategories']];
const pad = (i: number) => String(i).padStart(4, '0');

for (const [entity, base] of MASTERS) {
  test.describe.serial(`Core API volume: ${entity} x ${BULK}`, () => {
    test.setTimeout(600_000);
    const names = Array.from({ length: BULK }, (_, i) => `${PREFIX} ${pad(i)}`);
    let totalBefore = 0;
    const mine = async (api: any, q = '') => rows(await (await api.get(`${base}?page=1&pageSize=1000&Filters[name]=${encodeURIComponent(PREFIX)}${q}`)).json());

    test.afterAll(async ({ api }) => {
      test.setTimeout(300_000);
      const active = (await mine(api)).filter((x: any) => x.isActive);
      await pool(active, 6, (x: any) => api.send('DELETE', `${base}/${x.id}`));
    });

    test(`create ${BULK} records (6 at a time): all saved, none refused`, async ({ api }) => {
      totalBefore = (await (await api.get(`${base}?page=1&pageSize=1`)).json()).totalCount;
      const t = Date.now();
      const results = await pool(names, 6, n => api.post(base, { name: n, isActive: true }));
      const bad = results.map((r: any, i: number) => [i, r.status()]).filter(([, s]) => s >= 300);
      test.info().annotations.push({ type: 'speed', description: `${BULK} creates in ${Date.now() - t} ms` });
      expect(bad, 'creates that were refused or failed (index, status)').toEqual([]);
    });

    test('the filtered list total is exactly the number created (and the whole list grew by at least that)', async ({ api }) => {
      const mineTotal = (await (await api.get(`${base}?page=1&pageSize=1&Filters[name]=${encodeURIComponent(PREFIX)}`)).json()).totalCount;
      expect(mineTotal).toBe(BULK);
      const total = (await (await api.get(`${base}?page=1&pageSize=1`)).json()).totalCount;
      expect(total - totalBefore, 'whole list growth (other specs may add rows at the same time)').toBeGreaterThanOrEqual(BULK);
    });

    test('search by the shared prefix finds all of them, once each', async ({ api }) => {
      const found = await walk(api, `${base}?Filters[name]=${encodeURIComponent(PREFIX)}`, 25);
      expect(found.map((x: any) => x.name).sort()).toEqual([...names].sort());
    });

    for (const size of [1, 7, 10, 25, 50, 99, 100, 250]) {
      test(`walking every page with page size ${size} shows each of the rows exactly once`, async ({ api }) => {
        const all = await walk(api, `${base}?Filters[name]=${encodeURIComponent(PREFIX)}`, size);
        const ids = all.map((x: any) => x.id);
        expect(new Set(ids).size, `doubled rows with page size ${size}`).toBe(ids.length);
        expect(ids.length, `missing rows with page size ${size}`).toBe(BULK);
      });
    }

    test('page size 1000 returns all of them in one call, quickly', async ({ api }) => {
      const { value, ms } = await timed(() => api.get(`${base}?page=1&pageSize=1000&Filters[name]=${encodeURIComponent(PREFIX)}`));
      expect(value.status()).toBe(200);
      expect(rows(await value.json())).toHaveLength(BULK);
      expect(ms, `${ms} ms`).toBeLessThan(8000);
    });

    test('sorting by name ascending and descending is correct across pages', async ({ api }) => {
      for (const [dir, expected] of [['false', [...names].sort()], ['true', [...names].sort().reverse()]] as const) {
        const all = await walk(api, `${base}?Filters[name]=${encodeURIComponent(PREFIX)}&SortBy=name&SortDescending=${dir}`, 17);
        expect(all.map((x: any) => x.name), `SortDescending=${dir}`).toEqual(expected);
      }
    });

    test('the totalCount is the same on every page', async ({ api }) => {
      const counts = new Set<number>();
      for (const page of [1, 2, 3]) counts.add((await (await api.get(`${base}?page=${page}&pageSize=10&Filters[name]=${encodeURIComponent(PREFIX)}`)).json()).totalCount);
      expect([...counts]).toEqual([BULK]);
    });

    test('search finds a single row by its full name, by a part of it, and in other capitals', async ({ api }) => {
      for (const i of [0, Math.floor(BULK / 2), BULK - 1]) {
        for (const q of [names[i], names[i].toUpperCase(), names[i].toLowerCase(), pad(i)]) {
          const found = rows(await (await api.get(`${base}?page=1&pageSize=100&Filters[name]=${encodeURIComponent(q)}`)).json()).filter((x: any) => x.name === names[i]);
          expect(found, `Search=${q}`).toHaveLength(1);
        }
      }
    });

    test('a second create of every 5th name is refused - no doubled record appears', async ({ api }) => {
      const sample = names.filter((_, i) => i % 5 === 0);
      const results = await pool(sample, 6, n => api.post(base, { name: n, isActive: true }));
      expect(results.map((r: any) => r.status()).filter((s: number) => s < 400 || s >= 500), 'statuses that are not 4xx').toEqual([]);
      expect(await walk(api, `${base}?Filters[name]=${encodeURIComponent(PREFIX)}`, 100)).toHaveLength(BULK);
    });

    test('edit every record (6 at a time): all edits saved and readable', async ({ api }) => {
      const all = await mine(api);
      const results = await pool(all, 6, (x: any) => api.send('PUT', `${base}/${x.id}`, { name: `${x.name} e`, isActive: true }));
      expect(results.map((r: any, i: number) => [i, r.status()]).filter(([, s]) => s >= 300), 'failed edits').toEqual([]);
      const again = await walk(api, `${base}?Filters[name]=${encodeURIComponent(PREFIX)}`, 100);
      expect(again.map((x: any) => x.name).sort()).toEqual(names.map(n => `${n} e`).sort());
    });

    test('deactivate every second record: Active + Inactive filters add up to the total', async ({ api }) => {
      const all = await mine(api);
      const odd = all.filter((_: any, i: number) => i % 2 === 1);
      const results = await pool(odd, 6, (x: any) => api.send('DELETE', `${base}/${x.id}`));
      expect(results.map((r: any) => r.status()).filter((s: number) => s >= 300), 'failed deactivations').toEqual([]);
      const active = await walk(api, `${base}?Filters[name]=${encodeURIComponent(PREFIX)}&IsActive=true`, 20);
      const inactive = await walk(api, `${base}?Filters[name]=${encodeURIComponent(PREFIX)}&IsActive=false`, 20);
      expect(active.length).toBe(BULK - odd.length);
      expect(inactive.length).toBe(odd.length);
      expect(active.length + inactive.length).toBe(BULK);
      for (const x of active) expect(x.isActive).toBe(true);
      for (const x of inactive) expect(x.isActive).toBe(false);
    });

    test('mixed load: 30 reads and 10 edits at the same moment all answer correctly', async ({ api }) => {
      const all = await mine(api, '&IsActive=true');
      const jobs: Promise<any>[] = [];
      for (let i = 0; i < 30; i++) jobs.push(api.get(`${base}?page=${(i % 5) + 1}&pageSize=10&Filters[name]=${encodeURIComponent(PREFIX)}`));
      for (const x of all.slice(0, 10)) jobs.push(api.send('PUT', `${base}/${x.id}`, { name: x.name, isActive: true }));
      const res = await Promise.all(jobs);
      expect(res.map(r => r.status()).filter(s => s >= 400), 'failed calls').toEqual([]);
    });

    test('every row can still be read by id', async ({ api }) => {
      const all = await mine(api);
      const results = await pool(all, 8, async (x: any) => (await api.get(`${base}/${x.id}`)).status());
      expect(results.filter(s => s !== 200)).toEqual([]);
    });
  });
}

// ------------------------------------------------------------ the big EXISTING lists (read-only)
const BIG: [string, string][] = [
  ['Countries', '/core/region/countries'], ['Cities', '/core/region/cities'], ['Currencies', '/core/application/currencies'], ['Statuses', '/core/application/statuses'],
  ['Users', '/core/application/users'], ['Product Types', '/core/product/types'], ['Resource Types', '/core/resource/types'], ['Resources', '/core/resource'],
  ['Amenities', '/core/application/amenities'], ['Departments', '/core/accounts/departments'], ['Restriction Groups', '/core/application/restrictions'], ['Provinces', '/core/region/provinces'],
];
for (const [name, base] of BIG) {
  test.describe(`Core API volume (existing data): ${name}`, () => {
    test.setTimeout(300_000);
    test('every page size gives the same set of rows, totalCount matches, and no id is doubled', async ({ api }) => {
      const total = (await (await api.get(`${base}?page=1&pageSize=1`)).json()).totalCount;
      const reference = (await walk(api, base, 1000)).map((x: any) => x.id).sort((a: number, b: number) => a - b);
      expect(reference.length, 'rows in one big page vs totalCount').toBe(total);
      expect(new Set(reference).size, 'doubled ids').toBe(reference.length);
      for (const size of [3, 10, 37, 100]) {
        const ids = (await walk(api, base, size)).map((x: any) => x.id).sort((a: number, b: number) => a - b);
        expect(ids, `page size ${size}`).toEqual(reference);
      }
    });
    test('the first page answers in under 3 seconds, a 1000 page in under 8 (10 tries, slowest counts)', async ({ api }) => {
      const small: number[] = [], big: number[] = [];
      for (let i = 0; i < 10; i++) { small.push((await timed(() => api.get(`${base}?page=1&pageSize=10`))).ms); big.push((await timed(() => api.get(`${base}?page=1&pageSize=1000`))).ms); }
      expect(Math.max(...small), `page of 10: ${small.join(', ')} ms`).toBeLessThan(3000);
      expect(Math.max(...big), `page of 1000: ${big.join(', ')} ms`).toBeLessThan(8000);
    });
    test('20 reads at the same moment all answer 200 with the same rows', async ({ api }) => {
      const res = await Promise.all(Array.from({ length: 20 }, () => api.get(`${base}?page=1&pageSize=25`)));
      expect(res.map(r => r.status()).filter(s => s !== 200)).toEqual([]);
      const bodies = await Promise.all(res.map(r => r.json()));
      const first = JSON.stringify(rows(bodies[0]).map((x: any) => x.id));
      for (const b of bodies) expect(JSON.stringify(rows(b).map((x: any) => x.id))).toBe(first);
    });
  });
}
