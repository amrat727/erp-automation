import { test, expect, rows } from '../_helpers/api-fixtures';
import { pool, timed, walk } from '../_helpers/api-helpers';
import { SUP, BLOCKED, ONHOLD, STAMP, SUP_BULK, lookups, supplierBody, allSuppliers, retire, retireAll } from '../_helpers/supplier-helpers';
import { skipUnlessWritesAllowed, skipUnlessBulkRecordsAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();
skipUnlessBulkRecordsAllowed();   // not on DMC: many permanent test-named records (14 Dec)

/*
 * Supplier API - SMALL VOLUME (default 20 suppliers, API_SUPPLIER_BULK to change). Suppliers can never be removed, so the count is kept small.
 * Checks: all created, codes unique, paging / sorting / filters over the new suppliers, the summary numbers move by exactly the right amount,
 * reads and edits under load, and a clean retire (Blocked + inactive) with the summary back to where it started. Nothing is ever Approved.
 */
const PREFIX = `QA Auto API Supplier ${STAMP} Vol`;
const pad = (i: number) => String(i).padStart(3, '0');

test.describe.serial(`Supplier API volume: ${SUP_BULK} suppliers`, () => {
  test.setTimeout(600_000);
  const names = Array.from({ length: SUP_BULK }, (_, i) => `${PREFIX} ${pad(i)}`);
  let l: any;
  let before: any;
  const summary = async (api: any) => (await api.get(`${SUP}/summary`)).json();
  const mine = async (api: any) => (await allSuppliers(api)).filter((s: any) => String(s.name).startsWith(PREFIX));
  const filt = `Filters[name]=${encodeURIComponent(PREFIX)}`;

  test.beforeAll(async ({ api }) => { l = await lookups(api); before = await summary(api); });
  test.afterAll(async ({ api }) => { test.setTimeout(300_000); await retireAll(api, l, PREFIX); });

  test(`create ${SUP_BULK} suppliers (4 at a time): all saved, On hold, each with its own code`, async ({ api }) => {
    const t = Date.now();
    const res = await pool(names, 4, n => api.post(SUP, supplierBody(l, n)));
    test.info().annotations.push({ type: 'speed', description: `${SUP_BULK} creates in ${Date.now() - t} ms` });
    const failed = await Promise.all(res.map(async (r: any, i: number) => (r.status() === 201 ? null : `#${i} HTTP ${r.status()} ${(await r.text()).slice(0, 110)}`)));
    expect(failed.filter(Boolean).slice(0, 4), 'creates that did not give 201').toEqual([]);
    const created = await Promise.all(res.map((r: any) => r.json()));
    expect(new Set(created.map((c: any) => c.code)).size, 'codes are unique').toBe(SUP_BULK);
    expect(new Set(created.map((c: any) => c.id)).size, 'ids are unique').toBe(SUP_BULK);
    for (const c of created) expect(c.statusName, c.name).toBe('OnHold');
  });

  test('the summary moved by exactly the number created (total, active, on hold)', async ({ api }) => {
    const now = await summary(api);
    expect(now.total - before.total, 'total').toBe(SUP_BULK);
    expect(now.active - before.active, 'active').toBe(SUP_BULK);
    expect(now.onHold - before.onHold, 'on hold').toBe(SUP_BULK);
    expect(now.approved, 'approved must not change').toBe(before.approved);
    expect(now.blocked, 'blocked must not change yet').toBe(before.blocked);
  });

  test('the name filter finds all of them, once each, with every page size', async ({ api }) => {
    for (const size of [1, 4, 7, 10, 25]) {
      const found = await walk(api, `${SUP}?${filt}`, size);
      const ids = found.map((s: any) => s.id);
      expect(new Set(ids).size, `doubled rows with page size ${size}`).toBe(ids.length);
      expect(found.map((s: any) => s.name).sort(), `page size ${size}`).toEqual([...names].sort());
    }
  });

  test('sorting by name, ascending and descending, is right across pages', async ({ api }) => {
    for (const [dir, expected] of [['false', [...names].sort()], ['true', [...names].sort().reverse()]] as const) {
      const found = await walk(api, `${SUP}?${filt}&SortBy=name&SortDescending=${dir}`, 7);
      expect(found.map((s: any) => s.name), `SortDescending=${dir}`).toEqual(expected);
    }
  });

  test('the supplier lookup (/suppliers) finds them by part of the name and respects take', async ({ api }) => {
    const found = rows(await (await api.get(`/suppliers?search=${encodeURIComponent(PREFIX)}&take=500`)).json());
    expect(found.filter((s: any) => String(s.name).startsWith(PREFIX))).toHaveLength(SUP_BULK);
    expect(rows(await (await api.get(`/suppliers?search=${encodeURIComponent(PREFIX)}&take=5`)).json()).length).toBeLessThanOrEqual(5);
  });

  test('read every supplier by id (8 at a time) on both detail endpoints: 200 and the same name', async ({ api }) => {
    const all = await mine(api);
    const bad = await pool(all, 8, async (s: any) => {
      const a = await api.get(`${SUP}/${s.id}`), b = await api.get(`/suppliers/${s.id}`);
      return a.status() === 200 && b.status() === 200 && (await a.json()).name === s.name && (await b.json()).name === s.name ? null : s.name;
    });
    expect(bad.filter(Boolean)).toEqual([]);
  });

  test('every new supplier answers every sub-resource with 200 (contacts, currencies, ...)', async ({ api }) => {
    const all = await mine(api);
    const bad: string[] = [];
    await pool(all, 6, async (s: any) => {
      for (const p of [`${SUP}/${s.id}/currencies`, `${SUP}/${s.id}/contacts`, `${SUP}/${s.id}/addresses`, `${SUP}/${s.id}/documents`, `/suppliers/${s.id}/content`, `/suppliers/${s.id}/products`]) {
        const r = await api.get(p);
        if (r.status() !== 200) bad.push(`${s.name} ${p}: ${r.status()}`);
      }
    });
    expect(bad).toEqual([]);
  });

  test('every new supplier has exactly one default currency', async ({ api }) => {
    const bad = await pool(await mine(api), 8, async (s: any) => {
      const c = rows(await (await api.get(`${SUP}/${s.id}/currencies`)).json());
      return c.filter((x: any) => x.isDefault).length === 1 && c.length === 1 ? null : s.name;
    });
    expect(bad.filter(Boolean)).toEqual([]);
  });

  test('edit every supplier (4 at a time): all saved, names and emails readable', async ({ api }) => {
    const all = await mine(api);
    const res = await pool(all, 4, (s: any) => api.send('PUT', `${SUP}/${s.id}`, supplierBody(l, `${s.name} e`, { email: `qa.vol.${s.id}@example.com` })));
    expect(res.map((r: any, i: number) => [i, r.status()]).filter(([, c]) => c >= 300), 'failed edits').toEqual([]);
    const again = await walk(api, `${SUP}?${filt}`, 25);
    expect(again.map((s: any) => s.name).sort()).toEqual(names.map(n => `${n} e`).sort());
  });

  test('mixed load: 30 reads and 6 edits at the same moment all answer correctly', async ({ api }) => {
    const all = await mine(api);
    const jobs: Promise<any>[] = [];
    for (let i = 0; i < 30; i++) jobs.push(api.get(`${SUP}?page=${(i % 3) + 1}&pageSize=10&${filt}`));
    for (const s of all.slice(0, 6)) jobs.push(api.send('PUT', `${SUP}/${s.id}`, supplierBody(l, s.name, { email: `qa.mixed.${s.id}@example.com` })));
    const res = await Promise.all(jobs);
    expect(res.map(r => r.status()).filter(c => c >= 400), 'failed calls').toEqual([]);
  });

  test('block half of them: the summary shows them as Blocked, the others still On hold', async ({ api }) => {
    const all = await mine(api);
    const half = all.filter((_: any, i: number) => i % 2 === 0);
    const res = await pool(half, 4, async (s: any) => {
      const d = await (await api.get(`/suppliers/${s.id}`)).json();
      return api.send('PUT', `${SUP}/${s.id}`, supplierBody(l, String(d.name), { status: BLOCKED, email: d.email }));
    });
    expect(res.map((r: any) => r.status()).filter((c: number) => c >= 300), 'failed blocks').toEqual([]);
    const now = await summary(api);
    expect(now.blocked - before.blocked, 'blocked').toBe(half.length);
    expect(now.onHold - before.onHold, 'on hold').toBe(SUP_BULK - half.length);
    expect(now.active - before.active, 'active').toBe(SUP_BULK);
  });

  test('retire all (block + deactivate): the summary active / on hold / blocked are back to where they started', async ({ api }) => {
    await retireAll(api, l, PREFIX);
    const now = await summary(api);
    expect(now.active, 'active').toBe(before.active);
    expect(now.onHold, 'on hold').toBe(before.onHold);
    expect(now.blocked, 'blocked').toBe(before.blocked);
    expect(now.approved, 'approved').toBe(before.approved);
    expect(now.total - before.total, 'total grew by the suppliers made (they stay, inactive)').toBe(SUP_BULK);
    for (const s of await mine(api)) { expect(s.status, s.name).toBe(BLOCKED); expect(s.isActive, s.name).toBe(false); }
  });

  test('the list of all suppliers is still consistent: unique ids, unique codes, page walk = total', async ({ api }) => {
    const first = await (await api.get(`${SUP}?page=1&pageSize=1`)).json();
    const all = await walk(api, SUP, 100);
    expect(all.length).toBe(first.totalCount);
    expect(new Set(all.map((s: any) => s.id)).size).toBe(all.length);
    const codes = all.map((s: any) => s.code);
    expect(new Set(codes).size, 'duplicate codes: ' + codes.filter((c: string, i: number) => codes.indexOf(c) !== i).join(',')).toBe(codes.length);
  });

  test('the biggest page (1000) answers in under 8 seconds and 20 reads at the same moment all agree', async ({ api }) => {
    const { value, ms } = await timed(() => api.get(`${SUP}?page=1&pageSize=1000`));
    expect(value.status()).toBe(200);
    expect(ms, `${ms} ms`).toBeLessThan(8000);
    const res = await Promise.all(Array.from({ length: 20 }, () => api.get(`${SUP}?page=1&pageSize=25`)));
    expect(res.map(r => r.status()).filter(s => s !== 200)).toEqual([]);
    const bodies = await Promise.all(res.map(r => r.json()));
    const first = JSON.stringify(rows(bodies[0]).map((x: any) => x.id));
    for (const b of bodies) expect(JSON.stringify(rows(b).map((x: any) => x.id))).toBe(first);
  });
  void ONHOLD; void retire;
});

// FINDING 1 Dec: creates of DIFFERENT suppliers at the same moment fail - about half answer 400 DUPLICATE_KEY ("A record with the same unique value
// already exists"), most likely the generated supplier code (DXB-nnn) is handed out twice. Standalone and small (8 parallel creates).
test('Supplier API: 8 creates of DIFFERENT suppliers at the same moment are all saved (BUG: some answer DUPLICATE_KEY)', async ({ api }) => {
  test.setTimeout(300_000);
  const l = await lookups(api);
  const tag = `QA Auto API Supplier ${STAMP} Burst`;
  try {
    const res = await Promise.all(Array.from({ length: 8 }, (_, i) => api.post(SUP, supplierBody(l, `${tag} ${i}`))));
    const texts = await Promise.all(res.map(async r => (r.status() === 201 ? 'ok' : `HTTP ${r.status()} ${(await r.text()).slice(0, 90)}`)));
    expect(texts.filter(t => t !== 'ok'), 'creates that failed although every name is different').toEqual([]);
    const saved = (await allSuppliers(api)).filter((s: any) => String(s.name).startsWith(tag));
    expect(saved).toHaveLength(8);
    expect(new Set(saved.map((s: any) => s.code)).size, 'codes are unique').toBe(8);
  } finally {
    await retireAll(api, l, tag);
  }
});
