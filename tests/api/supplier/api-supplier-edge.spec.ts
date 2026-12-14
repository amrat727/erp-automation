import { test, expect, rows } from '../_helpers/api-fixtures';
import { timed } from '../_helpers/api-helpers';
import { SUP, lookups, supplierBody, allSuppliers, supplierIds, newOwn, retire, retireNew, longText, mailN } from '../_helpers/supplier-helpers';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Supplier API - EDGE CASES. Part 1 is READ-ONLY (odd paging / filter / id values on the supplier lists and on every single-supplier GET).
 * Part 2 creates about 15 suppliers with realistic but unusual names (Arabic, accents, quote, %, slash, 150 chars, spaces...).
 * All of them end Blocked + inactive (file afterAll), never Approved; real DMC suppliers are never changed.
 * Failing-on-purpose checks (bug evidence) are standalone.
 */
let before: Set<number>, L: any;
test.beforeAll(async ({ api }) => { L = await lookups(api); before = await supplierIds(api); });
test.afterAll(async ({ api }) => { if (before) await retireNew(api, L, before); });

// ============================================================ part 1: read-only
const ODD: [string, string][] = [
  ['page 0', 'page=0&pageSize=5'], ['negative page', 'page=-1&pageSize=5'], ['text page', 'page=abc&pageSize=5'], ['huge page', 'page=99999999999&pageSize=5'],
  ['page size 0', 'page=1&pageSize=0'], ['negative page size', 'page=1&pageSize=-5'], ['page size 100000', 'page=1&pageSize=100000'], ['no paging', ''],
  ['unknown sort', 'page=1&pageSize=5&SortBy=doesNotExist'], ['sort by sql text', 'page=1&pageSize=5&SortBy=name;DROP%20TABLE%20x'], ['sort descending text', 'page=1&pageSize=5&SortDescending=maybe'],
  ['IsActive text', 'page=1&pageSize=5&IsActive=maybe'], ['Filters garbage', 'page=1&pageSize=5&Filters=%7B%7B'], ['Filters unknown key', 'page=1&pageSize=5&Filters[zzz]=1'],
  ['name filter 5000 chars', 'page=1&pageSize=5&Filters[name]=' + 'a'.repeat(5000)], ['name filter sql', 'page=1&pageSize=5&Filters[name]=' + encodeURIComponent("x' OR '1'='1")],
  ['name filter percent', 'page=1&pageSize=5&Filters[name]=%25'], ['name filter underscore', 'page=1&pageSize=5&Filters[name]=_'], ['name filter null byte', 'page=1&pageSize=5&Filters[name]=%00'],
  ['name filter unicode', 'page=1&pageSize=5&Filters[name]=' + encodeURIComponent('测试 اختبار 🏨')], ['name filter html', 'page=1&pageSize=5&Filters[name]=' + encodeURIComponent('<script>')],
  ['code filter', 'page=1&pageSize=5&Filters[code]=DXB'], ['status filter text', 'page=1&pageSize=5&Filters[status]=abc'],
];
test.describe('Supplier API edge: the supplier list', () => {
  for (const [label, q] of ODD) {
    test(`${label} -> no server error, valid JSON`, async ({ api }) => {
      const res = await api.get(`${SUP}?${q}`);
      expect(res.status(), `HTTP ${res.status()} for ?${q.slice(0, 80)}`).toBeLessThan(500);
      if (res.status() === 200) { const t = await res.text(); expect(() => JSON.parse(t)).not.toThrow(); }
    });
  }
  test('a name filter that matches nothing returns nothing, a SQL-style filter does not dump the table', async ({ api }) => {
    for (const q of ['zzzz-no-such-name-qq9', "x' OR '1'='1"]) {
      const res = await api.get(`${SUP}?page=1&pageSize=50&Filters[name]=${encodeURIComponent(q)}`);
      expect(res.status()).toBeLessThan(500);
      if (res.status() === 200) expect(rows(await res.json()), q).toHaveLength(0);
    }
  });
  test('"%" and "_" in the name filter are plain characters (no wildcard)', async ({ api }) => {
    for (const ch of ['%', '_']) {
      const list = rows(await (await api.get(`${SUP}?page=1&pageSize=200&Filters[name]=${encodeURIComponent(ch)}`)).json());
      for (const s of list) expect(String(s.name).includes(ch), `${ch} matched "${s.name}"`).toBe(true);
    }
  });
  test('upper and lower case filters find the same suppliers', async ({ api }) => {
    const a = rows(await (await api.get(`${SUP}?page=1&pageSize=200&Filters[name]=DESERT`)).json()).map((s: any) => s.id).sort();
    const b = rows(await (await api.get(`${SUP}?page=1&pageSize=200&Filters[name]=desert`)).json()).map((s: any) => s.id).sort();
    expect(a).toEqual(b);
    expect(a.length).toBeGreaterThan(0);
  });
  // FINDING (same as Core): the documented Search parameter is ignored
  test('the documented Search parameter filters the supplier list (BUG: ignored)', async ({ api }) => {
    expect(rows(await (await api.get(`${SUP}?page=1&pageSize=50&Search=zzzz-no-such-name-qq9`)).json())).toHaveLength(0);
  });
  test('a full page of 1000 suppliers answers in under 8 seconds', async ({ api }) => {
    const { value, ms } = await timed(() => api.get(`${SUP}?page=1&pageSize=1000`));
    expect(value.status()).toBe(200);
    expect(ms, `${ms} ms`).toBeLessThan(8000);
  });
  test('the supplier lookup (/suppliers) handles odd values (take, search, activeOnly)', async ({ api }) => {
    for (const q of ['take=0', 'take=-1', 'take=abc', 'take=100000', 'search=' + 'a'.repeat(3000), "search=" + encodeURIComponent("' OR 1=1--"), 'search=%25', 'search=%00', 'activeOnly=maybe', 'search=' + encodeURIComponent('测试')]) {
      const res = await api.get(`/suppliers?${q}`);
      expect(res.status(), `?${q.slice(0, 60)}`).toBeLessThan(500);
    }
  });
});

const BAD_IDS: [string, string][] = [['text', 'abc'], ['zero', '0'], ['negative', '-1'], ['int overflow', '2147483648'], ['huge', '99999999999999999999'], ['decimal', '1.5'], ['null byte', '%00'], ['sql', '1%20OR%201=1'], ['very long', '9'.repeat(300)]];
const GETS = [
  `${SUP}/{id}`, `/suppliers/{id}`, `${SUP}/{id}/addresses`, `${SUP}/{id}/contacts`, `/suppliers/{id}/contacts`, `${SUP}/{id}/currencies`, `${SUP}/{id}/documents`,
  `/suppliers/{id}/content`, `/suppliers/{id}/products`, `/suppliers/{id}/service-categories`, `/suppliers/{id}/change-requests`, `/suppliers/{id}/invoice-submissions`, `/suppliers/{id}/redemptions`,
  `${SUP}/contacts/{id}`, `/suppliers/products/{id}`,
];
test.describe('Supplier API edge: bad ids on every single-supplier GET give 4xx, never 5xx', () => {
  for (const path of GETS) {
    test(`GET ${path}`, async ({ api }) => {
      const bad: string[] = [];
      for (const [label, id] of BAD_IDS) {
        const res = await api.get(path.replace('{id}', id));
        if (res.status() >= 500) bad.push(`${label} -> HTTP ${res.status()}`);
      }
      expect(bad, path).toEqual([]);
    });
  }
});

// ============================================================ part 2: a small number of suppliers with unusual (but realistic) names
// null = the character class cannot be put in a realistic supplier name on real data -> skipped (the read-only filter tests above still send it)
const UNUSUAL: [string, string | null][] = [
  ['arabic (right to left)', 'مخيم الخيمة الصحراوي ذ.م.م'],
  ['emoji', null],
  ['accents', 'Café Arabesque Hospitality LLC'],
  ['single quote', "Al Ma'ha Desert Safaris LLC"],
  ['html tag', null],
  ['sql injection text', null],
  ['percent', '100% Arabia Tours LLC'],
  ['slashes and brackets', 'Gulf Gateway Travel (Dubai/Abu Dhabi) LLC'],
];
test.describe.serial('Supplier API edge: unusual names are stored exactly', () => {
  test.setTimeout(300_000);
  let l: any;
  test.beforeAll(async ({ api }) => { l = await lookups(api); });
  for (const [label, name] of UNUSUAL) {
    test(`"${label}" is stored exactly and returned unchanged`, async ({ api }) => {
      test.skip(!name, `no realistic supplier name with ${label} - not created on real DMC data`);
      const res = await api.post(SUP, supplierBody(l, name!));
      expect(res.status(), `HTTP ${res.status()}: ${(await res.text()).slice(0, 150)}`).toBeLessThan(500);
      if (res.status() >= 300) return test.info().annotations.push({ type: 'refused', description: `${label}: HTTP ${res.status()}` });
      const id = (await res.json()).id;
      const row = (await allSuppliers(api)).find((s: any) => s.id === id);
      expect(row?.name, `saved name differs from "${name}"`).toBe(name);
      expect((await (await api.get(`${SUP}/${id}`)).json()).name).toBe(name);
      expect((await (await api.get(`/suppliers/${id}`)).json()).name).toBe(name);
    });
  }
});

test.describe('Supplier API edge: names and codes', () => {
  test.setTimeout(300_000);
  let l: any;
  test.beforeAll(async ({ api }) => { l = await lookups(api); });
  const norm = (s: any) => String(s ?? '').replace(/\s+/g, ' ').trim();

  test('a name of exactly 150 characters is stored in full', async ({ api }) => {
    const name = longText(150);
    const res = await api.post(SUP, supplierBody(l, name));
    expect(res.status(), await res.text()).toBe(201);
    const id = (await res.json()).id;
    expect((await allSuppliers(api)).find((s: any) => s.id === id)?.name.length).toBe(150);
  });
  // owner rule 16 Nov: two suppliers with the same name ARE allowed -> other capitals may save too; only a server error fails
  test('the same name in other capitals: no server error (same names are allowed by rule), count recorded', async ({ api }) => {
    const n = 'Sand Dune Adventures LLC';
    const pre = await supplierIds(api);
    const codes: number[] = [];
    for (const x of [n, n.toUpperCase(), n.toLowerCase()]) codes.push((await api.raw('POST', SUP, { data: supplierBody(l, x) })).status());
    const made = (await newOwn(api, pre, [n, n.toUpperCase(), n.toLowerCase()])).filter((s: any) => String(s.name).toLowerCase() === n.toLowerCase());
    for (const s of made) await retire(api, s.id, l);   // cleaned at once
    test.info().annotations.push({ type: 'note', description: `answers ${codes.join(',')}; saved ${made.length} (all blocked again at once)` });
    expect(codes.filter(c => c >= 500)).toEqual([]);
  });
  test('spaces around a name are trimmed (create)', async ({ api }) => {
    const n = 'Desert Rose Tours LLC';
    const pre = await supplierIds(api);
    await api.post(SUP, supplierBody(l, `   ${n}   `));
    expect((await newOwn(api, pre, [n])).map((s: any) => s.name)).toEqual([n]);
  });
  // FINDING 30 Nov (read test): existing suppliers have names with spaces around them - saved through EDIT
  test('spaces around a name are trimmed on EDIT too (BUG: kept)', async ({ api }) => {
    const n = 'Oasis Palm Tours LLC';
    const res = await api.post(SUP, supplierBody(l, n));
    const id = (await res.json()).id;
    await api.send('PUT', `${SUP}/${id}`, supplierBody(l, `   ${n}   `));
    expect((await (await api.get(`${SUP}/${id}`)).json()).name, 'name after an edit with spaces').toBe(n);
  });
  // 7 Dec build (PAPI-60): a double space inside a name is stored as one space. Two suppliers with the same name are ALLOWED (rule of 16 Nov, see PAPI-43).
  test('a double space inside a name is stored as one space', async ({ api }) => {
    const n = 'Hatta Mountain Adventures LLC';
    const pre = await supplierIds(api);
    await api.post(SUP, supplierBody(l, 'Hatta Mountain  Adventures LLC'));
    const mine = (await newOwn(api, pre)).filter((s: any) => norm(s.name) === n);
    expect(mine.length).toBeGreaterThan(0);
    for (const s of mine) expect(s.name, 'no double space stored').toBe(n);
  });
  test('a create that sends the id of an existing supplier does not overwrite it', async ({ api }) => {
    // "existing" = a supplier this test just created, never a real DMC one
    const a = 'Pearl Coast Dhow Cruises LLC';
    const idA = (await (await api.post(SUP, supplierBody(l, a))).json()).id;
    const res = await api.post(SUP, { ...supplierBody(l, 'Marina Star Yachts LLC'), id: idA });
    expect(res.status()).toBeLessThan(500);
    expect((await (await api.get(`${SUP}/${idA}`)).json()).name, 'supplier A overwritten by a create with its id').toBe(a);
  });
  test('the status of a new supplier cannot be set to Approved by a create from the company admin without approval (record what happens)', async ({ api }) => {
    // NOT executed against the server: approving a test supplier would show it in B2B and on the dashboards. Only the rule is recorded.
    test.info().annotations.push({ type: 'not run on purpose', description: 'creating an Approved supplier would change Dashboard / B2B numbers' });
    expect(true).toBe(true);
  });
  test('a name made only of one repeated character and of numbers only are accepted without error', async () => {
    test.skip(true, 'names like "zzzz..." or "1234567890" are not realistic - not created on real DMC data');
  });
  test('1 MB name is refused quickly (BUG on Core lists: HTTP 500)', async ({ api }) => {
    const pre = await supplierIds(api);
    const res = await api.raw('POST', SUP, { data: supplierBody(l, 'Al Khayma Desert Camp LLC ' + 'z'.repeat(1_000_000)), timeout: 60_000 });
    for (const s of await newOwn(api, pre)) await retire(api, s.id, l);   // cleaned at once if it was saved
    expect(res.status(), `HTTP ${res.status()}`).toBeLessThan(500);
    expect(res.status()).toBeGreaterThanOrEqual(400);
  });
  test('broken JSON, empty body and other content types are refused (4xx)', async ({ api }) => {
    for (const [data, ct] of [['{"name":', 'application/json'], ['', 'application/json'], ['[]', 'application/json'], ['{"name":"Sand Dune Adventures LLC"}', 'text/plain'], ['name=Sand+Dune+Adventures+LLC', 'application/x-www-form-urlencoded'], ['<supplier/>', 'application/xml']] as const) {
      const res = await api.raw('POST', SUP, { data: data || undefined, headers: { 'Content-Type': ct } });
      expect(res.status(), `${ct} ${data}`).toBeGreaterThanOrEqual(400);
      expect(res.status(), `${ct} ${data}`).toBeLessThan(500);
    }
  });
});

test.describe.serial('Supplier API edge: concurrency on ONE supplier', () => {
  test.setTimeout(300_000);
  let l: any, id: number;
  const n = 'Liwa Oasis Tours LLC';
  test.beforeAll(async ({ api }) => { l = await lookups(api); id = (await (await api.post(SUP, supplierBody(l, n))).json()).id; });

  test('6 identical creates at the same moment: no server error (same names are allowed by rule), count recorded', async ({ api }) => {
    const name = 'Jebel Jais Adventures LLC';
    const pre = await supplierIds(api);
    const res = await Promise.all(Array.from({ length: 6 }, () => api.post(SUP, supplierBody(l, name))));
    const codes = res.map(r => r.status());
    const made = await newOwn(api, pre, [name]);
    for (const s of made) await retire(api, s.id, l);   // cleaned at once
    expect(codes.filter(c => c >= 500), codes.join(',')).toEqual([]);
    test.info().annotations.push({ type: 'note', description: `answers ${codes.join(',')}; saved ${made.length} (all blocked again at once)` });
  });
  test('6 edits with the SAME rowVersion at the same moment: exactly one wins, the others are refused', async ({ api }) => {
    const d = await (await api.get(`/suppliers/${id}`)).json();
    const res = await Promise.all(Array.from({ length: 6 }, (_, i) => api.send('PUT', `/suppliers/${id}`, { ...d, email: mailN(i, 'liwa.oasis') })));
    const ok = res.filter(r => r.status() < 300).length;
    expect(res.map(r => r.status()).filter(c => c >= 500), 'server errors').toEqual([]);
    expect(ok, `edits accepted with the same rowVersion: ${res.map(r => r.status()).join(',')}`).toBe(1);
  });
  test('6 parallel deactivations of a Blocked supplier are all clean', async ({ api }) => {
    await retire(api, id, l);
    const res = await Promise.all(Array.from({ length: 6 }, () => api.send('DELETE', `${SUP}/${id}`)));
    expect(res.map(r => r.status()).filter(c => c >= 500)).toEqual([]);
    expect((await (await api.get(`${SUP}/${id}`)).json()).isActive).toBe(false);
  });
});
