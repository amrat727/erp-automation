import { test, expect, rows } from '../_helpers/api-fixtures';
import { timed } from '../_helpers/api-helpers';

/*
 * Core API - EDGE CASES on every paged list (READ-ONLY, nothing is saved).
 * Hard rules checked for every list and every odd query: the server never answers 5xx, always sends valid JSON for a 200,
 * a search never dumps the whole table, and page / page-size / sort values are handled (clamped or refused) - not crashed on.
 */
const LISTS: [string, string][] = [
  ['Roles', '/core/application/contacttypes'], ['Amenities', '/core/application/amenities'], ['Themes', '/core/application/themes'],
  ['Languages', '/core/application/languages'], ['Currencies', '/core/application/currencies'], ['Statuses', '/core/application/statuses'],
  ['View Types', '/core/product/viewtypes'], ['Room Categories', '/core/product/roomcategories'], ['Room Types', '/core/product/roomtypes'],
  ['Product Types', '/core/product/types'], ['Product Classes', '/core/product/classes'], ['Supplements', '/core/product/supplements'], ['Add-ons', '/core/product/addons'],
  ['Departments', '/core/accounts/departments'], ['Branches', '/core/accounts/branches'],
  ['Countries', '/core/region/countries'], ['States', '/core/region/states'], ['Cities', '/core/region/cities'], ['Markets', '/core/region/markets'],
  ['Landmarks', '/core/region/landmarks'], ['Provinces', '/core/region/provinces'],
  ['Resource Types', '/core/resource/types'], ['Resources', '/core/resource'], ['Resource Mappings', '/core/resource/mappings'],
  ['Restriction Groups', '/core/application/restrictions'], ['Users', '/core/application/users'],
];

/** odd query strings: [label, query]. All of them must give < 500. */
const ODD: [string, string][] = [
  ['page 0', 'page=0&pageSize=5'], ['negative page', 'page=-1&pageSize=5'], ['text page', 'page=abc&pageSize=5'], ['decimal page', 'page=1.5&pageSize=5'],
  ['huge page', 'page=99999999999&pageSize=5'], ['int overflow page', 'page=2147483648&pageSize=5'],
  ['page size 0', 'page=1&pageSize=0'], ['negative page size', 'page=1&pageSize=-5'], ['text page size', 'page=1&pageSize=abc'],
  ['page size 100000', 'page=1&pageSize=100000'], ['page size int overflow', 'page=1&pageSize=2147483648'],
  ['empty page and size', 'page=&pageSize='], ['no paging at all', ''],
  ['unknown sort column', 'page=1&pageSize=5&SortBy=doesNotExist'], ['sort by a sql text', "page=1&pageSize=5&SortBy=name;DROP TABLE x"],
  ['sort descending text', 'page=1&pageSize=5&SortDescending=maybe'], ['sort descending true', 'page=1&pageSize=5&SortBy=name&SortDescending=true'],
  ['IsActive text', 'page=1&pageSize=5&IsActive=maybe'], ['IsActive 1', 'page=1&pageSize=5&IsActive=1'], ['IsActive empty', 'page=1&pageSize=5&IsActive='],
  ['Filters garbage', 'page=1&pageSize=5&Filters=%7B%7B%7B'], ['Filters json', 'page=1&pageSize=5&Filters[name]=x'], ['Filters unknown key', 'page=1&pageSize=5&Filters[zzz]=1'],
  ['same parameter twice', 'page=1&page=2&pageSize=5&pageSize=3'], ['unknown parameter', 'page=1&pageSize=5&zzz=1'],
  ['search 5000 characters', 'page=1&pageSize=5&Search=' + 'a'.repeat(5000)],
  ['search only spaces', 'page=1&pageSize=5&Search=%20%20%20'], ['search unicode', 'page=1&pageSize=5&Search=' + encodeURIComponent('测试 اختبار 🏨')],
  ['search quote', "page=1&pageSize=5&Search=" + encodeURIComponent("'")], ['search double quote', 'page=1&pageSize=5&Search=' + encodeURIComponent('"')],
  ['search sql comment', 'page=1&pageSize=5&Search=' + encodeURIComponent("x'--")], ['search backslash', 'page=1&pageSize=5&Search=' + encodeURIComponent('\\')],
  ['search percent', 'page=1&pageSize=5&Search=%25'], ['search underscore', 'page=1&pageSize=5&Search=_'], ['search null byte', 'page=1&pageSize=5&Search=%00'],
  ['search brackets', 'page=1&pageSize=5&Search=' + encodeURIComponent('[a-z]')], ['search html', 'page=1&pageSize=5&Search=' + encodeURIComponent('<script>')],
];

// the lists filter by column: ?Filters[name]=... (Users: userName). ?Search= is documented in Swagger but IGNORED (see the test at the bottom).
const FKEY: Record<string, string> = { Users: 'userName' };
const NO_FILTER = ['Resource Mappings'];

for (const [name, base] of LISTS) {
  const fk = FKEY[name] ?? 'name';
  test.describe(`Core API edge: ${name} list`, () => {
    for (const [label, q] of ODD) {
      test(`${label} -> no server error, valid JSON`, async ({ api }) => {
        const res = await api.get(`${base}?${q}`);
        expect(res.status(), `HTTP ${res.status()} for ?${q.slice(0, 80)}`).toBeLessThan(500);
        if (res.status() === 200) { const t = await res.text(); expect(() => JSON.parse(t)).not.toThrow(); }
      });
    }

    for (const [label, q] of ODD.filter(([l]) => l.startsWith('search'))) {
      test(`${label} (as a name filter) -> no server error`, async ({ api }) => {
        test.skip(NO_FILTER.includes(name), 'no name column');
        const res = await api.get(`${base}?${q.replace('Search=', `Filters[${fk}]=`)}`);
        expect(res.status(), `HTTP ${res.status()}`).toBeLessThan(500);
      });
    }

    test('a page size beyond the limit is clamped or refused - never a huge answer or an error', async ({ api }) => {
      const res = await api.get(`${base}?page=1&pageSize=100000`);
      expect(res.status()).toBeLessThan(500);
      if (res.status() === 200) expect(rows(await res.json()).length).toBeLessThanOrEqual(5000);
    });

    test('a name filter never dumps the whole table: "zzzz-no-such-name-qq9" finds nothing', async ({ api }) => {
      test.skip(NO_FILTER.includes(name), 'no name column');
      const res = await api.get(`${base}?page=1&pageSize=50&Filters[${fk}]=zzzz-no-such-name-qq9`);
      expect(res.status()).toBe(200);
      expect(rows(await res.json())).toHaveLength(0);
    });

    test('a SQL-style filter ("x\' OR \'1\'=\'1") returns nothing, not every row', async ({ api }) => {
      test.skip(NO_FILTER.includes(name), 'no name column');
      const res = await api.get(`${base}?page=1&pageSize=50&Filters[${fk}]=${encodeURIComponent("x' OR '1'='1")}`);
      expect(res.status()).toBeLessThan(500);
      // 7 Dec build: the filter works, so QA rows whose NAME contains this text are found - every row must contain it literally (no injection)
      if (res.status() === 200) for (const r of rows(await res.json())) expect(String(r[fk] ?? r.name ?? ''), 'row found by a literal match only').toContain("x' OR '1'='1");
    });

    test('"%" and "_" are filtered as plain characters, not as wildcards', async ({ api }) => {
      test.skip(NO_FILTER.includes(name), 'no name column');
      for (const ch of ['%', '_']) {
        const res = await api.get(`${base}?page=1&pageSize=100&Filters[${fk}]=${encodeURIComponent(ch)}`);
        expect(res.status(), ch).toBeLessThan(500);
        if (res.status() !== 200) continue;
        const list = rows(await res.json());
        const total = rows(await (await api.get(`${base}?page=1&pageSize=100`)).json());
        const hasName = list.length && ('name' in list[0] || 'code' in list[0]);
        if (hasName) for (const r of list) expect(JSON.stringify(r).includes(ch), `${ch} search returned a row without that character: ${JSON.stringify(r).slice(0, 100)}`).toBe(true);
        else expect(list.length).toBeLessThanOrEqual(total.length);
      }
    });

    test('an upper-case and a lower-case filter find the same rows', async ({ api }) => {
      test.skip(NO_FILTER.includes(name), 'no name column');
      const first = rows(await (await api.get(`${base}?page=1&pageSize=5`)).json())[0];
      const word = String(first?.name ?? first?.userName ?? first?.code ?? '').split(' ')[0];
      test.skip(word.length < 2, 'no text to search for');
      const a = rows(await (await api.get(`${base}?page=1&pageSize=100&Filters[${fk}]=${encodeURIComponent(word.toUpperCase())}`)).json()).map((r: any) => r.id).sort();
      const b = rows(await (await api.get(`${base}?page=1&pageSize=100&Filters[${fk}]=${encodeURIComponent(word.toLowerCase())}`)).json()).map((r: any) => r.id).sort();
      expect(a, `"${word}" upper vs lower case`).toEqual(b);
    });

    test('the same request twice gives the same answer (stable order)', async ({ api }) => {
      const x = rows(await (await api.get(`${base}?page=1&pageSize=20`)).json()).map((r: any) => r.id);
      const y = rows(await (await api.get(`${base}?page=1&pageSize=20`)).json()).map((r: any) => r.id);
      expect(y).toEqual(x);
    });

    test('a full page of 1000 rows answers in under 8 seconds', async ({ api }) => {
      const { value, ms } = await timed(() => api.get(`${base}?page=1&pageSize=1000`));
      expect(value.status()).toBeLessThan(500);
      expect(ms, `took ${ms} ms`).toBeLessThan(8000);
    });
  });
}

// ---------------- ids in the path (same rules for every single-record endpoint)
const ID_BASES = LISTS.filter(([n]) => !['Resource Mappings'].includes(n));
const BAD_IDS: [string, string][] = [['text', 'abc'], ['zero', '0'], ['negative', '-1'], ['int overflow', '2147483648'], ['huge number', '99999999999999999999'], ['decimal', '1.5'], ['url-encoded null', '%00'], ['empty-looking', '%20'], ['sql text', "1%20OR%201=1"], ['very long', '9'.repeat(300)]];
test.describe('Core API edge: bad ids in the path give 4xx, never 5xx', () => {
  for (const [name, base] of ID_BASES) {
    for (const [label, id] of BAD_IDS) {
      test(`${name}: GET ${label} id`, async ({ api }) => {
        const res = await api.get(`${base}/${id}`);
        expect(res.status(), `HTTP ${res.status()} for ${base}/${id.slice(0, 30)}`).toBeLessThan(500);
        expect(res.status(), 'a bad id must not return data').not.toBe(200);
      });
    }
  }
});

// FINDING 30 Nov: ?Search= is in Swagger for every list but is IGNORED - a nonsense search returns every row.
for (const [name, base] of LISTS.filter(([n]) => ['Amenities', 'Departments', 'Users'].includes(n))) {
  test(`${name}: the documented Search parameter filters the list (BUG: it is ignored)`, async ({ api }) => {
    const b = await (await api.get(`${base}?page=1&pageSize=50&Search=zzzz-no-such-name-qq9`)).json();
    expect(rows(b), 'Search=zzzz-no-such-name-qq9 should find nothing').toHaveLength(0);
  });
}
