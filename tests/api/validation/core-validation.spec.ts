import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

/*
 * CORE VALIDATION - every Core master screen, basic to extreme (approved by the owner 14 Dec: "OK Core", on DMC, realistic data).
 * SAVES data: off unless ALLOW_DMC_WRITES=1. One screen only: $env:SCREEN='amenities'.
 *
 * Data rules (DMC is the real company):
 *  - each screen keeps two REALISTIC records (A and B), found by name and reused on every run; they stay active as real data
 *  - "must be stored exactly" values (Arabic, Hindi, <script>, SQL text, 150 chars ...) are checked by RENAMING record A and renaming it back
 *  - "must be refused" values are sent as creates; if one is wrongly saved, it is deactivated at once and the test fails (= a bug)
 *  - no hard delete exists (DELETE = deactivate); a wrongly saved record therefore stays INACTIVE
 */
skipUnlessWritesAllowed();

type Screen = { key: string; base: string; a: any; b: any; c: any; scope?: string; max?: number /* name length limit, default 150 */ };
const SCREENS: Screen[] = [
  { key: 'branches', base: '/core/accounts/branches', a: { name: 'Dubai Marina Sales Office', cityId: 61, address: 'Marina Plaza, Level 12, Dubai Marina' }, b: { name: 'Deira Visa Counter', cityId: 61, address: 'Al Rigga Road, Deira' }, c: { name: 'Jumeirah Lakes Towers Office', cityId: 61, address: 'Cluster X, JLT' } },
  { key: 'departments', base: '/core/accounts/departments', a: { name: 'Visa Services' }, b: { name: 'Ground Handling' }, c: { name: 'Groups & MICE' } },
  { key: 'roles', base: '/core/application/contacttypes', a: { name: 'Reservations Manager', isActive: true }, b: { name: 'Guest Relations', isActive: true }, c: { name: 'Contracting Manager', isActive: true } },
  { key: 'amenities', base: '/core/application/amenities', a: { name: 'Private Beach', isActive: true }, b: { name: 'Kids Club', isActive: true }, c: { name: 'Prayer Room', isActive: true } },
  { key: 'themes', base: '/core/application/themes', a: { name: 'Shopping', isActive: true }, b: { name: 'Cruise', isActive: true }, c: { name: 'Culinary', isActive: true } },
  { key: 'languages', base: '/core/application/languages', a: { name: 'Malayalam', isActive: true }, b: { name: 'Tagalog', isActive: true }, c: { name: 'Persian (Farsi)', isActive: true } },
  { key: 'markets', base: '/core/region/markets', a: { name: 'Levant', countryIds: [], isActive: true }, b: { name: 'Far East', countryIds: [], isActive: true }, c: { name: 'Africa', countryIds: [], isActive: true } },
  { key: 'landmarks', base: '/core/region/landmarks', a: { name: 'Dubai Frame', description: 'Picture-frame landmark in Zabeel Park', cityId: 61, latitude: 25.2354, longitude: 55.3003, isActive: true }, b: { name: 'Global Village', description: 'Seasonal cultural festival park', cityId: 61, latitude: 25.0716, longitude: 55.3087, isActive: true }, c: { name: 'Dubai Creek Harbour', description: 'Waterfront district on Dubai Creek', cityId: 61, latitude: 25.1972, longitude: 55.3448, isActive: true } },
  { key: 'desks', base: '/core/region/desk-locations', max: 100, a: { name: 'Dubai Marina Hospitality Desk', partnerSupplierIds: [401], isActive: true }, b: { name: 'Deira Hospitality Desk', partnerSupplierIds: [403], isActive: true }, c: { name: 'Business Bay Hospitality Desk', partnerSupplierIds: [403], isActive: true } },
  { key: 'roomtypes', base: '/core/product/roomtypes', a: { name: 'Quadruple', isActive: true, defaultAdults: 4, defaultChildren: 0, defaultInfants: 0, defaultTotal: 4 }, b: { name: 'Quintuple', isActive: true, defaultAdults: 5, defaultChildren: 0, defaultInfants: 0, defaultTotal: 5 }, c: { name: 'Double for Single Use', isActive: true, defaultAdults: 1, defaultChildren: 0, defaultInfants: 0, defaultTotal: 1 } },
  { key: 'viewtypes', base: '/core/product/viewtypes', a: { name: 'Creek View', isActive: true }, b: { name: 'Fountain View', isActive: true }, c: { name: 'Desert View', isActive: true } },
  { key: 'roomcats', base: '/core/product/roomcategories', a: { name: 'Signature', isActive: true }, b: { name: 'Penthouse', isActive: true }, c: { name: 'Villa', isActive: true } },
  // 18 Dec: supplements now belong to a base PRODUCT (productId, 1 = Accommodation), no longer to a product type
  { key: 'supplements', base: '/core/product/supplements', scope: 'productId', a: { name: 'Gala Dinner - Eid', productId: 1, sequence: 20, isActive: true }, b: { name: 'Airport Lounge Access', productId: 1, sequence: 21, isActive: true }, c: { name: 'Romantic Turndown', productId: 1, sequence: 22, isActive: true } },
  { key: 'classes', base: '/core/product/classes', scope: 'productTypeId', a: { name: '2 Star', description: 'Budget hotel', productTypeId: 68, isActive: true }, b: { name: 'Heritage Boutique', description: 'Small heritage-style hotel', productTypeId: 68, isActive: true }, c: { name: '1 Star', description: 'Basic hotel', productTypeId: 68, isActive: true } },
  { key: 'restypes', base: '/core/resource/types', scope: 'resourceClass', a: { name: 'Photographer', description: 'Tour photographer', resourceClass: 1, isActive: true }, b: { name: 'Boat', description: 'Dhow or speed boat', resourceClass: 2, isActive: true }, c: { name: 'Interpreter', description: 'Language interpreter', resourceClass: 1, isActive: true } },
];

const ONLY = process.env.SCREEN;
const U = 999999999;
const isRefused = (s: number) => s >= 400 && s < 500;
const note = (d: string) => test.info().annotations.push({ type: 'note', description: d });
const json = async (r: any) => { try { return await r.json(); } catch { return null; } };
const STORE_EXACT: [string, string][] = [
  ['Arabic', 'شاطئ خاص'], ['Hindi', 'निजी समुद्र तट'], ['Russian', 'Частный пляж'], ['Chinese', '私人海滩'],
  ['accents and apostrophe', "Café l'Été Children's"], ['ampersand and slash', 'Spa & Wellness / Hammam'], ['brackets and digits', 'Room (2) - Block B #14'],
  ['script tag as text', '<script>alert(1)</script>'], ['SQL text', "Robert'); DROP TABLE x;--"],
];
const MUST_REFUSE: [string, any][] = [
  ['an empty name', ''], ['a name of spaces only', '     '], ['a name of 5000 characters', 'D'.repeat(5000)],
  ['a name that is a number', 12345], ['a name that is true', true], ['a name that is a list', ['Dubai']], ['a name that is an object', { en: 'Dubai' }], ['a null name', null],
];

for (const S of SCREENS.filter(s => !ONLY || s.key === ONLY)) {
  test.describe(`Core validation: ${S.key}`, () => {
    let A: any, B: any;
    const all = async (api: any) => rows(await (await api.get(`${S.base}?page=1&pageSize=2000`)).json());
    const MAX = S.max ?? 150;
    /** detail by id; screens without GET /{id} (desks) fall back to the list row */
    const get = async (api: any, id: number) => { const r = await api.get(`${S.base}/${id}`); if (r.status() === 200) return json(r); return (await all(api)).find((x: any) => x.id === id) ?? null; };
    const sameScope = (x: any, body: any) => !S.scope || x[S.scope] === body[S.scope];
    const findByName = async (api: any, body: any) => (await all(api)).find((x: any) => x.name === body.name && sameScope(x, body));
    const put = (api: any, id: number, body: any) => api.raw('PUT', `${S.base}/${id}`, { data: { ...body, id } });
    /** make sure a realistic record exists and is active; returns its row */
    const ensure = async (api: any, body: any) => {
      let r = await findByName(api, body);
      if (!r) { const p = await api.raw('POST', S.base, { data: body }); expect(p.status(), `create ${body.name}: ${(await p.text()).slice(0, 200)}`).toBeLessThan(300); r = await findByName(api, body); }
      if (r && r.isActive === false) { await put(api, r.id, { ...body, isActive: true }); r = await findByName(api, body); }
      expect(r, `${body.name} exists`).toBeTruthy();
      return r;
    };
    /** run a create that must be refused; anything wrongly saved is deactivated and reported */
    const mustRefuse = async (api: any, data: any, opts: any = {}) => {
      const before = new Set((await all(api)).map((x: any) => x.id));
      const r = await api.raw('POST', S.base, { data, ...opts }); const t = await r.text();
      const saved = (await all(api)).filter((x: any) => !before.has(x.id));
      for (const x of saved) await api.raw('DELETE', `${S.base}/${x.id}`);
      return { status: r.status(), text: t, saved };
    };

    test.beforeAll(async ({ api }) => { A = await ensure(api, S.a); B = await ensure(api, S.b); });
    test.afterAll(async ({ api }) => {   // put A and B back exactly as they should be
      for (const [row, body] of [[A, S.a], [B, S.b]]) if (row) { const now = await get(api, row.id); if (!now || now.name !== body.name || now.isActive === false) await put(api, row.id, { ...body, isActive: true }); }
    });

    // ---------------------------------------------------------------- basic
    test('basic: the record is in the list, and the detail matches the list row', async ({ api }) => {
      const d = await get(api, A.id);
      expect(d?.id).toBe(A.id); expect(d?.name).toBe(S.a.name);
      expect((await all(api)).some((x: any) => x.id === A.id)).toBe(true);
    });
    test('basic: edit the name, read it back, and put it back', async ({ api }) => {
      const e = await put(api, A.id, { ...S.a, name: S.a.name + ' - Updated' }); expect(e.status(), await e.text()).toBeLessThan(300);
      expect((await get(api, A.id)).name).toBe(S.a.name + ' - Updated');
      expect((await put(api, A.id, S.a)).status()).toBeLessThan(300);
      expect((await get(api, A.id)).name).toBe(S.a.name);
    });
    test('basic: deactivate shows inactive, and an edit switches it on again', async ({ api }) => {
      const d = await api.raw('DELETE', `${S.base}/${A.id}`); expect(d.status(), await d.text()).toBeLessThan(300);
      const off = (await all(api)).find((x: any) => x.id === A.id) ?? await get(api, A.id);
      expect(off?.isActive, 'inactive after deactivate').toBe(false);
      const on = await put(api, A.id, { ...S.a, isActive: true }); note(`re-activate -> ${on.status()} ${(await on.text()).slice(0, 120)}`);
      expect(on.status()).toBeLessThan(300);
      expect((await get(api, A.id)).isActive).toBe(true);
    });
    test('basic: editing a record with its own unchanged name works (no false duplicate)', async ({ api }) => {
      expect((await put(api, A.id, S.a)).status()).toBeLessThan(300);
    });

    // ---------------------------------------------------------------- stored exactly (rename A, then rename back)
    for (const [label, text] of STORE_EXACT) test(`stored exactly: ${label}`, async ({ api }) => {
      const r = await put(api, A.id, { ...S.a, name: text }); const t = await r.text();
      const back = (await get(api, A.id))?.name;
      await put(api, A.id, S.a);
      expect(r.status(), t.slice(0, 200)).toBeLessThan(300);
      expect(back, 'comes back exactly as sent').toBe(text);
    });

    test(`stored exactly: a name of exactly the limit (${S.max ?? 150} characters)`, async ({ api }) => {
      const text = 'Dubai Marina '.repeat(20).slice(0, MAX);
      const r = await put(api, A.id, { ...S.a, name: text }); const t = await r.text();
      const back = (await get(api, A.id))?.name; await put(api, A.id, S.a);
      expect(r.status(), t.slice(0, 200)).toBeLessThan(300); expect(back).toBe(text);
    });
    test(`refused: a name one character over the limit (${(S.max ?? 150) + 1})`, async ({ api }) => {
      const { status, text, saved } = await mustRefuse(api, { ...S.c, name: 'D'.repeat(MAX + 1) }); note(`${status} ${text.slice(0, 150)}`);
      expect(saved.map((x: any) => x.id), 'nothing saved').toEqual([]); expect(isRefused(status), `HTTP ${status}`).toBe(true);
    });

    // ---------------------------------------------------------------- must be refused
    for (const [label, name] of MUST_REFUSE) test(`refused: ${label}`, async ({ api }) => {
      const { status, text, saved } = await mustRefuse(api, { ...S.c, name });
      note(`${status} ${text.slice(0, 150)}`);
      expect(saved.map((x: any) => `${x.id} "${String(x.name).slice(0, 30)}"`), 'nothing may be saved (deactivated again)').toEqual([]);
      expect(isRefused(status), `HTTP ${status}`).toBe(true);
    });
    test('refused: no name field at all', async ({ api }) => {
      const { name, ...rest } = S.c; const { status, saved } = await mustRefuse(api, rest);
      expect(saved.length, 'nothing saved').toBe(0); expect(isRefused(status), `HTTP ${status}`).toBe(true);
    });
    test('refused: a 1 MB name, quickly and without a server error', async ({ api }) => {
      const t0 = Date.now(); const { status, saved } = await mustRefuse(api, { ...S.c, name: 'D'.repeat(1_000_000) }); const ms = Date.now() - t0;
      note(`${status} in ${ms} ms`);
      expect(saved.length).toBe(0); expect(status, 'no server error').toBeLessThan(500); expect(isRefused(status)).toBe(true);
    });

    // ---------------------------------------------------------------- duplicates
    for (const [label, f] of [['the same name', (n: string) => n], ['the same name in capitals', (n: string) => n.toUpperCase()], ['the same name in small letters', (n: string) => n.toLowerCase()],
      ['the same name with spaces around it', (n: string) => `  ${n}  `], ['the same name with a double space inside', (n: string) => n.replace(' ', '  ')]] as [string, (n: string) => string][])
      test(`duplicate refused: ${label}`, async ({ api }) => {
        const name = f(S.a.name); test.skip(label.includes('double space') && !S.a.name.includes(' '), 'name has no space');
        const { status, text, saved } = await mustRefuse(api, { ...S.a, name });
        note(`${status} ${text.slice(0, 150)}`);
        expect(saved.map((x: any) => `${x.id} "${x.name}"`), 'no second record').toEqual([]);
        expect(isRefused(status), `HTTP ${status}`).toBe(true);
      });
    test('duplicate refused: editing B to the name of A', async ({ api }) => {
      const r = await put(api, B.id, { ...S.b, name: S.a.name }); const t = await r.text();
      const now = await get(api, B.id); if (now?.name !== S.b.name) await put(api, B.id, S.b);
      note(`${r.status()} ${t.slice(0, 150)}`);
      expect(isRefused(r.status()), `HTTP ${r.status()}`).toBe(true); expect(now?.name, 'B keeps its name').toBe(S.b.name);
    });
    test('duplicate refused: the name of an inactive record', async ({ api }) => {
      await api.raw('DELETE', `${S.base}/${B.id}`);
      try {
        const { status, text, saved } = await mustRefuse(api, { ...S.b });
        note(`${status} ${text.slice(0, 150)}`);
        expect(saved.length, 'no second record with the inactive name').toBe(0);
        expect(isRefused(status), `HTTP ${status}`).toBe(true);
      } finally { await put(api, B.id, { ...S.b, isActive: true }); }
    });

    // ---------------------------------------------------------------- wrong types and broken requests
    test('refused: isActive as text ("yes"), not a server error', async ({ api }) => {
      const { status, saved } = await mustRefuse(api, { ...S.c, isActive: 'yes' });
      expect(saved.length).toBe(0); expect(isRefused(status), `HTTP ${status}`).toBe(true);
    });
    for (const [label, raw, ct] of [['no body', '', 'application/json'], ['an empty object', '{}', 'application/json'], ['a JSON list', '[]', 'application/json'], ['broken JSON', '{"name": "Dubai', 'application/json'],
      ['plain text', 'Dubai', 'text/plain'], ['a form post', 'name=Dubai', 'application/x-www-form-urlencoded']] as [string, string, string][])
      test(`refused: ${label}`, async ({ api }) => {
        const { status, saved } = await mustRefuse(api, raw, { headers: { 'content-type': ct } });
        expect(saved.length, 'nothing saved').toBe(0); expect(isRefused(status), `HTTP ${status}`).toBe(true);
      });
    test('unknown extra fields are ignored (no error, not stored), on an edit of A', async ({ api }) => {
      const r = await put(api, A.id, { ...S.a, colour: 'gold', qaExtra: 1 }); expect(r.status(), await r.text()).toBeLessThan(300);
      const d = await get(api, A.id); expect(d).not.toHaveProperty('qaExtra'); expect(d.name).toBe(S.a.name);
    });

    // ---------------------------------------------------------------- ids
    test('ids that do not exist or are malformed: 4xx on GET, PUT and DELETE, never 5xx', async ({ api }) => {
      const bad: string[] = [];
      for (const id of [String(U), '0', '-1', 'abc', '99999999999999999999', '1.5']) for (const [m, d] of [['GET'], ['PUT', { ...S.c }], ['DELETE']] as [string, any?][]) {
        const s = (await api.raw(m, `${S.base}/${id}`, d ? { data: d } : {})).status(); if (!isRefused(s) && !(m === 'GET' && s === 405)) bad.push(`${m} ${id} -> ${s}`);
      }
      expect(bad).toEqual([]);
    });
    test('the id in the URL decides which record is edited (body id of B is ignored)', async ({ api }) => {
      const r = await api.raw('PUT', `${S.base}/${A.id}`, { data: { ...S.a, id: B.id, name: S.a.name + ' - Check' } });
      const a = await get(api, A.id), b = await get(api, B.id);
      await put(api, A.id, S.a); if (b.name !== S.b.name) await put(api, B.id, S.b);
      note(`${r.status()}; A="${a.name}", B="${b.name}"`);
      expect(b.name, 'B untouched').toBe(S.b.name);
    });
    test('a create that carries the id of A does not overwrite A', async ({ api }) => {
      const r = await api.raw('POST', S.base, { data: { ...S.c, id: A.id } });   // C is a realistic record: if it is saved as a new record it is kept
      expect((await get(api, A.id)).name, 'A unchanged').toBe(S.a.name);
      note(`${r.status()} ${(await r.text()).slice(0, 120)}`);
    });
    test('deactivate twice: no server error, record stays inactive, then switched on again', async ({ api }) => {
      const r1 = await api.raw('DELETE', `${S.base}/${B.id}`), t1 = await r1.text(), s1 = r1.status(), s2 = (await api.raw('DELETE', `${S.base}/${B.id}`)).status();
      await put(api, B.id, { ...S.b, isActive: true });
      note(`first ${s1} ${t1.slice(0, 160)}, second ${s2}`); if (s1 === 400 && /RESOURCETYPE_IN_USE/.test(t1)) { note('type is in use by active resources (the Resources tests use it) - correctly refused'); return; }
      expect(s1, t1.slice(0, 200)).toBeLessThan(300); expect(s2, 'second call').toBeLessThan(500);
    });

    // ---------------------------------------------------------------- security
    test('no token and a fake token: create, edit and delete are refused with 401', async ({ anon }) => {
      const bad: string[] = [];
      for (const auth of [undefined, 'Bearer not-a-real-token']) for (const [m, p, d] of [['POST', S.base, S.c], ['PUT', `${S.base}/${A.id}`, S.a], ['DELETE', `${S.base}/${A.id}`]] as [string, string, any?][]) {
        const s = (await anon.raw(m, p, { ...(d ? { data: d } : {}), ...(auth ? { headers: { Authorization: auth } } : {}) })).status(); if (s !== 401) bad.push(`${auth ? 'fake' : 'none'} ${m} -> ${s}`);
      }
      expect(bad).toEqual([]);
    });
    test('companyId / companyCode in the body cannot move A to another company', async ({ api }) => {
      const r = await put(api, A.id, { ...S.a, companyId: 1, companyCode: 'other' }); note(`${r.status()}`);
      const d = await get(api, A.id); expect(d?.name, 'A still readable in our company').toBe(S.a.name);
    });

    // ---------------------------------------------------------------- load
    test('8 identical creates at the same moment save at most ONE record', async ({ api }) => {
      const existing = await findByName(api, S.c);   // if C exists already, all 8 must be refused as duplicates
      const before = new Set((await all(api)).map((x: any) => x.id));
      const res = await Promise.all(Array.from({ length: 8 }, () => api.raw('POST', S.base, { data: S.c })));
      const made = (await all(api)).filter((x: any) => !before.has(x.id));
      for (const x of made.slice(existing ? 0 : 1)) await api.raw('DELETE', `${S.base}/${x.id}`);   // keep one real record, deactivate extra copies
      note(`answers ${res.map(r => r.status()).join(',')}; saved ${made.length}`);
      expect(res.every(r => r.status() < 500), 'no server error').toBe(true);
      expect(made.length, existing ? 'C exists: none saved' : 'exactly one saved').toBe(existing ? 0 : 1);
    });
    test('8 different edits of A at the same moment leave one of the 8 names, then A is put back', async ({ api }) => {
      const names = Array.from({ length: 8 }, (_, i) => `${S.a.name} - ${i + 1}`);
      const res = await Promise.all(names.map(n => put(api, A.id, { ...S.a, name: n })));
      const now = (await get(api, A.id)).name; await put(api, A.id, S.a);
      note(`answers ${res.map(r => r.status()).join(',')}; final "${now}"`);
      expect(res.every(r => r.status() < 500)).toBe(true); expect(names).toContain(now);
    });
  });
}
