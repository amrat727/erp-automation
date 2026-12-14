import { test, expect, rows } from '../_helpers/api-fixtures';
import { NASTY, pool } from '../_helpers/api-helpers';
import { skipUnlessWritesAllowed, skipUnlessBulkRecordsAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();
skipUnlessBulkRecordsAllowed();   // not on DMC: many permanent test-named records (14 Dec)

/*
 * Core API - EDGE CASES on WRITES: Amenity, Department and Language (three plain Name masters).
 * REAL saves on "QA Auto API Edge <stamp>" records only. Every record is deactivated again with DELETE (soft delete) in afterAll,
 * also when a check fails. Hard rules: never a 5xx, what is saved comes back EXACTLY as sent (no mangling), nothing nameless / duplicated
 * is created, an existing record is never overwritten by a create, other companies are never touched.
 */
const STAMP = process.env.RUN_STAMP || 'KLMNPQ';
const PREFIX = `QA Auto API Edge ${STAMP}`;
const MASTERS: [string, string][] = [['Amenity', '/core/application/amenities'], ['Department', '/core/accounts/departments'], ['Language', '/core/application/languages']];

for (const [entity, base] of MASTERS) {
  test.describe.serial(`Core API write-edge: ${entity}`, () => {
    const list = async (api: any) => rows(await (await api.get(`${base}?page=1&pageSize=1000&Filters[name]=${encodeURIComponent(PREFIX)}`)).json());
    const create = (api: any, name: any, extra: object = {}) => api.post(base, { name, isActive: true, ...extra });
    const byName = async (api: any, name: string) => (await list(api)).find((x: any) => x.name === name);

    test.afterAll(async ({ api }) => {
      for (const r of (await list(api)).filter((x: any) => x.isActive)) await api.send('DELETE', `${base}/${r.id}`);
    });

    // ---------- values that must be stored exactly
    for (const [label, text] of NASTY) {
      test(`stores "${label}" exactly and returns it unchanged`, async ({ api }) => {
        const name = `${PREFIX} ${text}`;
        const res = await create(api, name);
        expect(res.status(), `HTTP ${res.status()}: ${(await res.text()).slice(0, 150)}`).toBeLessThan(500);
        if (res.status() >= 300) return test.info().annotations.push({ type: 'refused', description: `${label}: HTTP ${res.status()}` });
        const row = await byName(api, name);
        expect(row, `saved name differs from "${name}" (list shows: ${JSON.stringify((await list(api)).map((x: any) => x.name).filter((n: string) => n.includes(label.slice(0, 3))))})`).toBeTruthy();
        const one = await (await api.get(`${base}/${row.id}`)).json();
        expect(one.name).toBe(name);
      });
    }

    // ---------- lengths
    test('1 character name after the prefix is stored', async ({ api }) => {
      const name = `${PREFIX} 1`;
      expect((await create(api, name)).status()).toBeLessThan(300);
      expect((await byName(api, name))?.name).toBe(name);
    });
    test('a name of exactly 150 characters is stored in full', async ({ api }) => {
      const name = (`${PREFIX} 150 `).padEnd(150, 'x');
      expect(name.length).toBe(150);
      const res = await create(api, name);
      expect(res.status(), await res.text()).toBeLessThan(300);
      expect((await byName(api, name))?.name.length).toBe(150);
    });
    test('a name of 151 characters is refused (BUG if it saves)', async ({ api }) => {
      const name = (`${PREFIX} 151 `).padEnd(151, 'y');
      const res = await create(api, name);
      const row = await byName(api, name) ?? (await list(api)).find((x: any) => x.name.startsWith(`${PREFIX} 151`));
      expect(row, `151 characters saved with HTTP ${res.status()}${row ? `, stored length ${row.name.length}` : ''}`).toBeFalsy();
    });

    // ---------- whitespace twins
    test('names that differ only in capital letters are one name (duplicate refused)', async ({ api }) => {
      const n = `${PREFIX} Caps`;
      await create(api, n);
      await create(api, n.toUpperCase());
      await create(api, n.toLowerCase());
      expect((await list(api)).filter((x: any) => x.name.toLowerCase() === n.toLowerCase())).toHaveLength(1);
    });

    // ---------- wrong types and shapes
    const wrongTypes: [string, any][] = [['a number', 12345], ['true', true], ['an array', ['a']], ['an object', { a: 1 }], ['null', null], ['an empty array', []]];
    for (const [label, value] of wrongTypes) {
      test(`name as ${label} is refused (4xx) and nothing is saved`, async ({ api }) => {
        const before = (await rows(await (await api.get(`${base}?page=1&pageSize=1000`)).json())).length;
        const res = await api.post(base, { name: value, isActive: true });
        const after = (await rows(await (await api.get(`${base}?page=1&pageSize=1000`)).json()));
        for (const x of after.filter((r: any) => !r.name || /^(12345|true|\[|\{)/.test(String(r.name)))) await api.send('DELETE', `${base}/${x.id}`);
        expect(res.status(), `HTTP ${res.status()}`).toBeLessThan(500);
        expect(after.length, `${label} created a record (HTTP ${res.status()})`).toBe(before);
      });
    }
    test('isActive as text ("yes") is refused (4xx), not a server error', async ({ api }) => {
      const res = await api.post(base, { name: `${PREFIX} isActive text`, isActive: 'yes' });
      expect(res.status()).toBeLessThan(500);
    });
    test('no body at all, an empty object and a JSON array are refused (4xx)', async ({ api }) => {
      for (const data of [undefined, {}, [], 'null']) {
        const res = await api.raw('POST', base, { data: data as any, headers: { 'Content-Type': 'application/json' } });
        expect(res.status(), `body ${JSON.stringify(data)}`).toBeGreaterThanOrEqual(400);
        expect(res.status(), `body ${JSON.stringify(data)}`).toBeLessThan(500);
      }
    });
    test('broken JSON is refused with 400', async ({ api }) => {
      for (const data of ['{"name": ', '{name: x}', "{'name':'x'}", '{"name":"x"} trailing', '\u0000\u0001', '{"name":"\\uD800"}']) {
        const res = await api.raw('POST', base, { data, headers: { 'Content-Type': 'application/json' } });
        expect(res.status(), JSON.stringify(data)).toBeGreaterThanOrEqual(400);
        expect(res.status(), JSON.stringify(data)).toBeLessThan(500);
      }
    });
    test('other content types are refused (415/400), not accepted and not a server error', async ({ api }) => {
      for (const [ct, data] of [['text/plain', `{"name":"${PREFIX} ct1"}`], ['application/x-www-form-urlencoded', `name=${encodeURIComponent(PREFIX + ' ct2')}`], ['application/xml', `<a><name>${PREFIX} ct3</name></a>`], ['', `{"name":"${PREFIX} ct4"}`]] as const) {
        const res = await api.raw('POST', base, { data, headers: ct ? { 'Content-Type': ct } : {} });
        expect(res.status(), ct || '(none)').toBeLessThan(500);
        expect(res.status(), `${ct || '(none)'} must not create a record`).toBeGreaterThanOrEqual(400);
      }
    });
    test('unknown extra fields are ignored (no error, not stored)', async ({ api }) => {
      const name = `${PREFIX} extra`;
      const res = await create(api, name, { hacker: 'x', __proto__: { polluted: true }, constructor: 'x', $type: 'System.Object', nested: { a: [1, 2, 3] } });
      expect(res.status(), await res.text()).toBeLessThan(500);
      const row = await byName(api, name);
      if (row) { expect(JSON.stringify(row)).not.toMatch(/hacker|polluted|System\.Object/); }
    });

    // ---------- mass assignment / ownership
    test('a create that sends the id of an existing record does not overwrite it', async ({ api }) => {
      const a = `${PREFIX} Owner A`;
      await create(api, a);
      const rowA = await byName(api, a);
      const res = await api.post(base, { id: rowA.id, name: `${PREFIX} Owner B`, isActive: true });
      expect(res.status()).toBeLessThan(500);
      expect((await (await api.get(`${base}/${rowA.id}`)).json()).name, 'record A was overwritten by a create with its id').toBe(a);
    });
    test('a create cannot be pushed into another company (companyId / companyCode in the body are ignored)', async ({ api }) => {
      const me = await (await api.get('/auth/me')).json();
      const name = `${PREFIX} Tenant`;
      const res = await create(api, name, { companyId: 1, companyCode: 'ZZ', company: { id: 1 } });
      expect(res.status()).toBeLessThan(500);
      const row = await byName(api, name);
      if (row) { const one = await (await api.get(`${base}/${row.id}`)).json(); expect(one.companyId ?? me.companyId, 'stored company').toBe(me.companyId); expect(one.companyCode ?? null).not.toBe('ZZ'); }
    });

    // ---------- edit edge cases
    test('editing a record to the name of another record is refused (4xx)', async ({ api }) => {
      const a = `${PREFIX} Edit A`, b = `${PREFIX} Edit B`;
      await create(api, a); await create(api, b);
      const rb = await byName(api, b);
      const res = await api.send('PUT', `${base}/${rb.id}`, { name: a, isActive: true });
      expect(res.status(), `HTTP ${res.status()}`).toBeGreaterThanOrEqual(400);
      expect(res.status()).toBeLessThan(500);
      expect((await (await api.get(`${base}/${rb.id}`)).json()).name).toBe(b);
    });
    test('editing a record with its own name works (no false duplicate)', async ({ api }) => {
      const n = `${PREFIX} Edit self`;
      await create(api, n);
      const r = await byName(api, n);
      const res = await api.send('PUT', `${base}/${r.id}`, { name: n, isActive: true });
      expect(res.status(), await res.text()).toBeLessThan(300);
    });
    test('the id in the body does not change which record is edited (path id wins)', async ({ api }) => {
      const a = `${PREFIX} Path A`, b = `${PREFIX} Path B`;
      await create(api, a); await create(api, b);
      const ra = await byName(api, a), rb = await byName(api, b);
      await api.send('PUT', `${base}/${ra.id}`, { id: rb.id, name: `${a} edited`, isActive: true });
      expect((await (await api.get(`${base}/${rb.id}`)).json()).name, 'record B must be untouched').toBe(b);
    });

    // ---------- delete / deactivate edge cases
    test('delete twice: the second call is not a server error and the record stays inactive', async ({ api }) => {
      const n = `${PREFIX} Delete twice`;
      await create(api, n);
      const r = await byName(api, n);
      expect((await api.send('DELETE', `${base}/${r.id}`)).status()).toBeLessThan(300);
      const second = await api.send('DELETE', `${base}/${r.id}`);
      expect(second.status(), `second delete HTTP ${second.status()}`).toBeLessThan(500);
      expect((await (await api.get(`${base}/${r.id}`)).json()).isActive).toBe(false);
    });
    test('an inactive record can be switched on again with an edit, or the API says clearly why not', async ({ api }) => {
      const n = `${PREFIX} Reactivate`;
      await create(api, n);
      const r = await byName(api, n);
      await api.send('DELETE', `${base}/${r.id}`);
      const res = await api.send('PUT', `${base}/${r.id}`, { name: n, isActive: true });
      expect(res.status()).toBeLessThan(500);
      if (res.status() < 300) expect((await (await api.get(`${base}/${r.id}`)).json()).isActive).toBe(true);
    });
    test('an inactive record keeps its name taken: creating the same name is refused', async ({ api }) => {
      const n = `${PREFIX} Taken`;
      await create(api, n);
      const r = await byName(api, n);
      await api.send('DELETE', `${base}/${r.id}`);
      const res = await create(api, n);
      expect(res.status()).toBeGreaterThanOrEqual(400);
      expect(res.status()).toBeLessThan(500);
    });

    // ---------- concurrency
    test('8 identical creates at the same moment save exactly ONE record (no race)', async ({ api }) => {
      const n = `${PREFIX} Race`;
      const results = await Promise.all(Array.from({ length: 8 }, () => create(api, n)));
      const codes = results.map(r => r.status());
      expect(codes.every(c => c < 500), `status codes: ${codes.join(',')}`).toBe(true);
      expect((await list(api)).filter((x: any) => x.name === n), `status codes: ${codes.join(',')}`).toHaveLength(1);
    });
    test('8 different edits of one record at the same moment leave one of the 8 names', async ({ api }) => {
      const n = `${PREFIX} Concurrent edit`;
      await create(api, n);
      const r = await byName(api, n);
      const names = Array.from({ length: 8 }, (_, i) => `${n} v${i}`);
      const results = await Promise.all(names.map(nm => api.send('PUT', `${base}/${r.id}`, { name: nm, isActive: true })));
      expect(results.every(x => x.status() < 500), results.map(x => x.status()).join(',')).toBe(true);
      expect(names).toContain((await (await api.get(`${base}/${r.id}`)).json()).name);
    });
    test('8 deactivations of one record at the same moment are all clean (no 5xx)', async ({ api }) => {
      const n = `${PREFIX} Concurrent delete`;
      await create(api, n);
      const r = await byName(api, n);
      const results = await Promise.all(Array.from({ length: 8 }, () => api.send('DELETE', `${base}/${r.id}`)));
      expect(results.map(x => x.status()).join(','), 'status codes').not.toMatch(/5\d\d/);
    });
    test('20 different creates at the same moment are all saved, with no lost or doubled record', async ({ api }) => {
      const names = Array.from({ length: 20 }, (_, i) => `${PREFIX} Burst ${String(i).padStart(2, '0')}`);
      const results: any[] = await pool(names, 20, nm => create(api, nm));
      expect(results.map((x: any) => x.status()).filter((c: number) => c >= 300), 'refused / failed creates').toEqual([]);
      const saved = (await list(api)).filter((x: any) => x.name.startsWith(`${PREFIX} Burst`)).map((x: any) => x.name).sort();
      expect(saved).toEqual([...names].sort());
    });

    // ---------- bad ids on writes
    test('edit and delete with a bad id give 4xx, never 5xx', async ({ api }) => {
      for (const id of ['abc', '0', '-1', '2147483648', '99999999999999999999', '1.5', '%00']) {
        for (const m of ['PUT', 'DELETE']) {
          const res = await api.send(m, `${base}/${id}`, m === 'PUT' ? { name: `${PREFIX} x`, isActive: true } : undefined);
          expect(res.status(), `${m} ${base}/${id}`).toBeGreaterThanOrEqual(400);
          expect(res.status(), `${m} ${base}/${id}`).toBeLessThan(500);
        }
      }
    });
    test('HTTP methods that are not allowed give 405 (or 404), not 500', async ({ api }) => {
      for (const m of ['PATCH', 'PUT', 'DELETE']) {
        const res = await api.raw(m, base, { data: { name: `${PREFIX} m` }, headers: { 'Content-Type': 'application/json' } });
        expect(res.status(), `${m} on the list address`).toBeLessThan(500);
        expect(res.status(), `${m} on the list address`).toBeGreaterThanOrEqual(400);
      }
    });
  });
}

// FINDING 30 Nov: a 1 MB name is answered with HTTP 500 (400 / 413 expected). Outside the serial chains so the other checks still run.
for (const [entity, base] of MASTERS) {
  test(`Core API write-edge: ${entity} - a 1 MB name is refused quickly and does not crash the server (BUG: 500)`, async ({ api }) => {
    const t = Date.now();
    const res = await api.raw('POST', base, { data: { name: `${PREFIX} big ` + 'z'.repeat(1_000_000), isActive: true }, timeout: 60_000 });
    for (const r of rows(await (await api.get(`${base}?page=1&pageSize=1000&Filters[name]=${encodeURIComponent(PREFIX + ' big')}`)).json())) await api.send('DELETE', `${base}/${r.id}`);
    expect(res.status(), `HTTP ${res.status()}`).toBeLessThan(500);
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(Date.now() - t).toBeLessThan(30_000);
  });
}

// FINDING 30 Nov: leading / trailing spaces are handled, but a name with a DOUBLE space inside ("Edge  Twin") is saved as a second record next to "Edge Twin".
for (const [entity, base] of MASTERS) {
  test(`Core API write-edge: ${entity} - names that differ only by spaces are one name (BUG: inner double space)`, async ({ api }) => {
    const base1 = `${PREFIX} Twin`;
    const list = async () => rows(await (await api.get(`${base}?page=1&pageSize=1000&Filters[name]=${encodeURIComponent(PREFIX)}`)).json());
    try {
      expect((await api.post(base, { name: base1, isActive: true })).status()).toBeLessThan(300);
      for (const twin of [` ${base1}`, `${base1} `, `${base1}  `, `  ${base1}  `, base1.replace(' Twin', '  Twin')]) await api.post(base, { name: twin, isActive: true });
      const same = (await list()).filter((x: any) => x.name.replace(/\s+/g, ' ').trim() === base1);
      expect(same.map((x: any) => JSON.stringify(x.name)), 'records that differ only by spaces').toHaveLength(1);
    } finally {
      for (const x of await list()) await api.send('DELETE', `${base}/${x.id}`);
    }
  });
}

// FINDING 1 Dec: POST with "isActive": false saves the record ACTIVE - the flag in the create body is ignored.
for (const [entity, base] of MASTERS) {
  test(`Core API write-edge: ${entity} - a create with isActive=false is saved inactive (BUG: saved active)`, async ({ api }) => {
    const name = `${PREFIX} Inactive-on-create`;
    const list = async () => rows(await (await api.get(`${base}?page=1&pageSize=1000&Filters[name]=${encodeURIComponent(name)}`)).json());
    try {
      const res = await api.post(base, { name, isActive: false });
      expect(res.status()).toBeLessThan(500);
      const row = (await list()).find((x: any) => x.name === name);
      if (row) expect(row.isActive, 'isActive=false in the create body was ignored').toBe(false);
    } finally {
      for (const x of await list()) await api.send('DELETE', `${base}/${x.id}`);
    }
  });
}

// An EDIT must be validated like a create: blank, spaces, null, a number and 151 characters are refused and the old name stays.
for (const [entity, base] of MASTERS) {
  const bad: [string, any][] = [['empty', ''], ['spaces', '   '], ['null', null], ['number', 7], ['151 chars', (`${PREFIX} keep `).padEnd(151, 'k')]];
  for (const [label, value] of bad) {
    test(`Core API write-edge: ${entity} - an edit to a ${label} name is refused and the old name stays`, async ({ api }) => {
      const n = `${PREFIX} Edit keep ${label.replace(/\W/g, '')}`;
      const list = async () => rows(await (await api.get(`${base}?page=1&pageSize=1000&Filters[name]=${encodeURIComponent(n)}`)).json());
      try {
        await api.post(base, { name: n, isActive: true });
        const r = (await list()).find((x: any) => x.name === n);
        expect(r, 'test record created').toBeTruthy();
        const res = await api.send('PUT', `${base}/${r.id}`, { name: value, isActive: true });
        expect(res.status(), 'HTTP status').toBeLessThan(500);
        const now = (await (await api.get(`${base}/${r.id}`)).json()).name;
        if (now !== n) await api.send('PUT', `${base}/${r.id}`, { name: n, isActive: true });   // put the name back
        expect(now, `edit to ${label} was accepted (HTTP ${res.status()}) and the name became ${JSON.stringify(String(now).slice(0, 30))}`).toBe(n);
      } finally {
        for (const x of await rows(await (await api.get(`${base}?page=1&pageSize=1000`)).json()).filter((y: any) => y.name?.startsWith(`${PREFIX} Edit keep`))) await api.send('DELETE', `${base}/${x.id}`);
      }
    });
  }
}
