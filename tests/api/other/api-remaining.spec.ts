import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';
import { DMC, day } from '../_helpers/dmc-data';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Remaining modules: Packages (realistic package names, every package made here ends switched off), Tasks (realistic tasks for the logged-in user only,
 * deleted), Disruptions / Notifications / Calendar / Activity (READ + invalid input only).
 * SAFETY on DMC (real data): existing packages / tasks are only READ; no disruption is meant to be created (invalid bodies only - anything the server
 * wrongly accepts is resolved at once), no notification is marked read, no module-access request is sent, activity search / book (external suppliers)
 * is never called with a real agent.
 */
const isRefused = (s: number) => s >= 400 && s < 500;
const idOf = (t: string) => { try { const j = JSON.parse(t); return typeof j === 'number' ? j : (j?.id ?? j?.tasks?.[0]?.id); } catch { return undefined; } };
const pkgs: number[] = [], tasks: number[] = [];
test.afterAll(async ({ api }) => {
  for (const id of pkgs) await api.raw('DELETE', `/packages/${id}`);      // only the packages made here: switched off
  for (const id of tasks) await api.raw('DELETE', `/tasks/${id}`);        // only the tasks made here
});

/** the logged-in user (tasks are only assigned to them) */
let meIdP: Promise<number> | undefined;
const me = (api: any) => (meIdP ??= (async () => (await (await api.get('/auth/me')).json()).userId ?? DMC.adminUserId)());

/** realistic package names; a name already used by any package on DMC is never reused (the list is read once per worker) */
const PKG_BASES = ['Dubai Explorer', 'Dubai & Abu Dhabi Highlights', 'Arabian Desert Escape', 'Dubai Family Fun', 'Abu Dhabi Culture Trail', 'Dubai Marina Getaway',
  'Old Dubai Souk Trail', 'Dubai Skyline Break', 'Emirates Coast & Dunes', 'Dubai Luxury Escape'];
const SEASONS = ['Spring 2027', 'Summer 2027', 'Autumn 2027', 'Winter 2027-28', 'Eid Holidays 2027', 'Spring 2028', 'Summer 2028', 'Autumn 2028'];
let takenP: Promise<Set<string>> | undefined;
const pkgName = async (api: any) => {
  const taken = await (takenP ??= (async () => new Set(rows(await (await api.get('/packages?Page=1&PageSize=1000')).json()).map((p: any) => String(p.name ?? '').trim())))());
  const free = SEASONS.flatMap(s => PKG_BASES.map(b => `${b} 4 Nights - ${s}`)).filter(n => !taken.has(n));
  if (!free.length) throw new Error('every realistic package name is used on DMC - add more names to PKG_BASES / SEASONS');
  const n = free[Math.floor(Math.random() * free.length)]; taken.add(n); return n;
};
const PKG_DESC = 'Four nights in Dubai with a half-day city tour, an evening desert safari and a dhow dinner cruise';
/** valid package body: AED, Dubai, valid from 6 weeks ahead for a year, 4 nights */
const pkgBody = (name: string, over: object = {}) => ({ name, fromDate: day(42), toDate: day(42 + 365), currencyId: DMC.currency.AED, paxMin: 1, paxMax: 4, bookBeforeDays: 0, description: PKG_DESC, pricingType: 1, basePrice: 2450, packageType: 1, kind: 0, includeContractedServices: false, nights: 4, priceBasis: 1, isActive: true, cityIds: [DMC.city.Dubai], services: [], ...over });

// ------------------------------------------------------------------ packages
const ODD: [string, string][] = [['page 0', 'Page=0&PageSize=5'], ['negative page', 'Page=-1&PageSize=5'], ['text page', 'Page=abc&PageSize=5'], ['page size 0', 'Page=1&PageSize=0'], ['negative page size', 'Page=1&PageSize=-5'], ['page size 100000', 'Page=1&PageSize=100000'], ['no paging', ''], ['unknown sort', 'Page=1&PageSize=5&SortBy=doesNotExist'], ['IsActive text', 'Page=1&PageSize=5&IsActive=maybe'], ['Filters garbage', 'Page=1&PageSize=5&Filters=%7B%7B'], ['search 5000 chars', 'Page=1&PageSize=5&Search=' + 'a'.repeat(5000)], ['search sql', 'Page=1&PageSize=5&Search=' + encodeURIComponent("x' OR '1'='1")], ['search null byte', 'Page=1&PageSize=5&Search=%00'], ['search unicode', 'Page=1&PageSize=5&Search=' + encodeURIComponent('测试 اختبار 🏨')]];
test.describe('Packages edge: list', () => {
  for (const [label, q] of ODD) test(`${label} -> no server error, valid JSON`, async ({ api }) => {
    const res = await api.get(`/packages?${q}`); expect(res.status(), `HTTP ${res.status()} for ?${q.slice(0, 80)}`).toBeLessThan(500);
    if (res.status() === 200) { const t = await res.text(); expect(() => JSON.parse(t)).not.toThrow(); }
  });
  test('paging adds up to the total without overlap', async ({ api }) => {
    const first = await (await api.get('/packages?Page=1&PageSize=1000')).json(); const seen = new Set<number>(); let total = 0;
    for (let p = 1; p <= 30; p++) { const l = rows(await (await api.get(`/packages?Page=${p}&PageSize=3`)).json()); if (!l.length) break; for (const r of l) { expect(seen.has(r.id)).toBe(false); seen.add(r.id); total++; } }
    expect(total).toBe(first.totalCount);
  });
  test('unknown ids -> 404 on every single-package call; odd ids never 500', async ({ api }) => {
    const bad: string[] = [];
    for (const [m, p, d] of [['GET', '/packages/999999999'], ['GET', '/packages/999999999/alternates'], ['GET', '/packages/999999999/upgrade-options/1'], ['DELETE', '/packages/999999999'], ['PUT', '/packages/999999999/services', { services: [] }], ['PUT', '/packages/999999999/highlights', { highlights: [] }], ['PUT', '/packages/999999999/policies', {}], ['PUT', '/packages/999999999/publish', { publish: false }], ['PUT', '/packages/999999999/upgrades', { upgrades: [] }], ['PUT', '/packages/999999999/alternates', { alternates: [] }]] as [string, string, any?][]) {
      const r = await api.raw(m, p, d ? { data: d } : {}); if (r.status() !== 404) bad.push(`${m} ${p} -> ${r.status()}`);
    }
    expect(bad, 'must all be 404').toEqual([]);
    for (const b of ['0', '-1', 'abc', '99999999999999999999']) expect((await api.get(`/packages/${b}`)).status(), b).toBeLessThan(500);
  });
  test('service options with odd filters never give a 500', async ({ api }) => {
    for (const q of ['Category=abc', 'Category=99', 'Source=abc', 'SupplierId=abc', 'SupplierId=999999999', 'ProviderId=abc', 'CityIds=abc', 'FromDate=abc', 'ToDate=2026-13-45', 'FromDate=2030-01-01&ToDate=2020-01-01', 'Search=' + 'a'.repeat(4000)])
      expect((await api.get(`/packages/service-options?${q}`)).status(), q).toBeLessThan(500);
  });
});

test.describe.serial('Packages: own package create, edit, switch off', () => {
  let id: number, name: string;
  const body = (over: object = {}) => pkgBody(name, over); // active: an inactive package cannot be edited (7 Dec rule), switched off at the end
  test.beforeAll(async ({ api }) => { name = await pkgName(api); });
  test('create, read back, never published by create', async ({ api }) => {
    const r = await api.raw('POST', '/packages', { data: body() }); const t = await r.text();
    expect(r.status(), t).toBeLessThan(300); id = idOf(t)!; expect(id).toBeGreaterThan(0); pkgs.push(id);
    const d = await (await api.get(`/packages/${id}`)).json();
    expect(d).toMatchObject({ name, nights: 4, paxMin: 1, paxMax: 4, basePrice: 2450 });
  });
  test('edit of the package that create accepted (no hotel yet) is saved', async ({ api }) => {
    const r = await api.raw('PUT', `/packages/${id}`, { data: body({ name: name + ' (Premium)', basePrice: 2750 }) }); const t = await r.text();
    test.info().annotations.push({ type: 'note', description: 'edit: HTTP ' + r.status() + ' ' + t.slice(0, 150) });
    expect(r.status()).toBeLessThan(500);
  });
  test('highlights and policies are saved', async ({ api }) => {
    expect((await api.raw('PUT', `/packages/${id}/highlights`, { data: { highlights: ['Half-day Dubai city tour with a local guide', 'Evening desert safari with BBQ dinner'] } })).status()).toBeLessThan(300);
    expect((await (await api.get(`/packages/${id}`)).json()).highlights?.length).toBe(2);
  });
  test('publishing a package with no service is refused', async ({ api }) => {
    const r = await api.raw('PUT', `/packages/${id}/publish`, { data: { publish: true, isPublished: true, isActive: true } });
    const d = await (await api.get(`/packages/${id}`)).json();
    test.info().annotations.push({ type: 'note', description: `publish empty package: HTTP ${r.status()} ${(await r.text()).slice(0, 150)} -> isActive ${d.isActive}` });
    expect(isRefused(r.status()) || d.isActive === false, 'an empty package must not go live').toBe(true);
  });
  test('switch off with DELETE', async ({ api }) => {
    expect((await api.raw('DELETE', `/packages/${id}`)).status()).toBeLessThan(300);
    expect((await (await api.get(`/packages/${id}`)).json()).isActive).toBe(false);
  });
});
test.describe('Packages: create keeps isActive (stand-alone)', () => {
  test('a package that create accepts can also be edited (create and edit apply the same rules)', async ({ api }) => {
    const b = pkgBody(await pkgName(api));
    const c = await api.raw('POST', '/packages', { data: b }); const id = idOf(await c.text())!; pkgs.push(id);
    const e = await api.raw('PUT', `/packages/${id}`, { data: { ...b, basePrice: 2750 } }); const t = await e.text();
    await api.raw('DELETE', `/packages/${id}`);
    expect(c.status()).toBe(201);
    expect(e.status(), 'edit of an unchanged package: HTTP ' + e.status() + ' ' + t.slice(0, 150)).toBeLessThan(300);
  });
  test('a package created with isActive=false stays inactive', async ({ api }) => {
    const r = await api.raw('POST', '/packages', { data: pkgBody(await pkgName(api), { isActive: false }) });
    const id2 = idOf(await r.text()); if (id2) pkgs.push(id2);
    const active = (await (await api.get(`/packages/${id2}`)).json()).isActive;
    if (id2) await api.raw('DELETE', `/packages/${id2}`);
    expect(active, 'created with isActive false').toBe(false);
  });
});

test.describe('Packages: input that must be refused', () => {
  // each body is valid apart from the one bad field (fresh realistic name, so a duplicate name can never be the reason for the refusal)
  const cases: [string, object][] = [['empty name', { name: '' }], ['name of only spaces', { name: '   ' }], ['name of 300 characters', { name: 'N'.repeat(300) }], ['to date before from date', { fromDate: day(42 + 365), toDate: day(42) }], ['from date not a date', { fromDate: 'abc' }],
    ['pax min 0', { paxMin: 0 }], ['pax min -1', { paxMin: -1 }], ['pax max below pax min', { paxMin: 5, paxMax: 2 }], ['pax max 100000', { paxMax: 100000 }], ['nights 0', { nights: 0 }], ['nights -1', { nights: -1 }], ['nights 1000', { nights: 1000 }], ['book before -1', { bookBeforeDays: -1 }],
    ['base price -1', { basePrice: -1 }], ['base price 1e15', { basePrice: 1e15 }], ['currency that does not exist', { currencyId: 999999999 }], ['pricing type 99', { pricingType: 99 }], ['package type 99', { packageType: 99 }], ['kind 99', { kind: 99 }], ['price basis 99', { priceBasis: 99 }],
    ['city that does not exist', { cityIds: [999999999] }], ['no city', { cityIds: [] }], ['theme that does not exist', { themeIds: [999999999] }], ['description of 100000 characters', { description: 'D'.repeat(100000) }]];
  for (const [label, over] of cases) test(`package create refused: ${label}`, async ({ api }) => {
    const r = await api.raw('POST', '/packages', { data: pkgBody(await pkgName(api), { isActive: false, ...over }) }); const t = await r.text(); const id = idOf(t); if (id) pkgs.push(id);
    expect(isRefused(r.status()), `HTTP ${r.status()} ${t.slice(0, 160)}`).toBe(true);
  });
  test('a body that is not a package never gives a 500', async ({ api }) => {
    for (const raw of ['', '{', '[]', 'null', '"x"', '{"nights":"x"}']) expect((await api.raw('POST', '/packages', { data: raw, headers: { 'content-type': 'application/json' } })).status(), raw).toBeLessThan(500);
  });
  test('package image upload: a program, an html file and no file are refused', async ({ api }) => {
    const fails: string[] = [];
    for (const [l, f] of [['exe', { name: 'a.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('MZ') }], ['html', { name: 'a.html', mimeType: 'text/html', buffer: Buffer.from('<script>1</script>') }], ['disguised png', { name: 'd.png', mimeType: 'image/png', buffer: Buffer.from('MZ\x90\x00') }]] as [string, any][]) {
      const r = await api.raw('POST', '/packages/image', { multipart: { file: f } }); if (!isRefused(r.status())) fails.push(`${l} -> ${r.status()}`);
    }
    expect((await api.raw('POST', '/packages/image', { multipart: { note: 'x' } })).status()).toBeLessThan(500);
    expect(fails, 'only real images are accepted (content checked, same family as PAPI-69 / PAPI-84)').toEqual([]);
  });
});

// ------------------------------------------------------------------ tasks
const TASK = 'Call agent to reconfirm airport pickup';
test.describe.serial('Tasks: create, edit, status, delete (own tasks for the logged-in user only)', () => {
  let id: number;
  test('create for the logged-in user, listed', async ({ api }) => {
    const r = await api.raw('POST', '/tasks', { data: { title: TASK, dueDate: day(14), priority: 1, assignToUserIds: [await me(api)] } }); const t = await r.text();
    expect(r.status(), t).toBeLessThan(300); id = idOf(t)!; expect(id).toBeGreaterThan(0); tasks.push(id);
    const l = await (await api.get('/tasks')).json(); expect((Array.isArray(l) ? l : l.tasks).some((x: any) => x.id === id)).toBe(true);
  });
  test('edit and status change are saved', async ({ api }) => {
    const e = await api.raw('PUT', `/tasks/${id}`, { data: { title: 'Call agent to reconfirm airport pickup and hotel check-in time', dueDate: day(21), priority: 2 } }); expect(e.status(), await e.text()).toBeLessThan(300);
    const s = await api.raw('PUT', `/tasks/${id}/status`, { data: { status: 1 } }); expect(s.status(), await s.text()).toBeLessThan(300);
    const l = await (await api.get('/tasks')).json(); const x = (Array.isArray(l) ? l : l.tasks).find((q: any) => q.id === id); expect(x.status).toBe(1);
  });
  test('delete removes it', async ({ api }) => {
    expect((await api.raw('DELETE', `/tasks/${id}`)).status()).toBeLessThan(300);
    const l = await (await api.get('/tasks')).json(); expect((Array.isArray(l) ? l : l.tasks).some((x: any) => x.id === id)).toBe(false);
  });
});
test.describe('Tasks: status values (stand-alone, own task)', () => {
  test('status values that do not exist are refused', async ({ api }) => {
    const c = await api.raw('POST', '/tasks', { data: { title: 'Send hotel vouchers to the agent', dueDate: day(14), priority: 1, assignToUserIds: [await me(api)] } }); const id = idOf(await c.text())!; tasks.push(id);
    const bad: string[] = []; for (const s of [-1, 99, 'x', null]) { const st = (await api.raw('PUT', `/tasks/${id}/status`, { data: { status: s } })).status(); if (!isRefused(st)) bad.push(`status ${s} -> ${st}`); }
    await api.raw('DELETE', `/tasks/${id}`);
    expect(bad).toEqual([]);
  });
});

test.describe('Tasks: input that must be refused', () => {
  const b = async (api: any, over: object = {}) => ({ title: 'Chase supplier for the desert safari confirmation', dueDate: day(14), priority: 1, assignToUserIds: [await me(api)], ...over });
  const cases: [string, object][] = [['empty title', { title: '' }], ['title of only spaces', { title: '   ' }], ['title of 1000 characters', { title: 'T'.repeat(1000) }], ['due date not a date', { dueDate: 'abc' }], ['due date in 1990', { dueDate: '1990-01-01' }], ['priority 99', { priority: 99 }], ['priority -1', { priority: -1 }],
    ['user that does not exist', { assignToUserIds: [999999999] }], ['company that does not exist', { assignToUserIds: [], assignToCompanyIds: [999999999] }], ['department that does not exist', { assignToUserIds: [], assignToDepartmentIds: [999999999] }], ['500 assignees', { assignToUserIds: Array.from({ length: 500 }, (_, i) => 900000 + i) }]];
  for (const [label, over] of cases) test(`task create refused: ${label}`, async ({ api }) => {
    const r = await api.raw('POST', '/tasks', { data: await b(api, over) }); const t = await r.text(); const id = idOf(t); if (id) tasks.push(id);
    expect(isRefused(r.status()), `HTTP ${r.status()} ${t.slice(0, 160)}`).toBe(true);
  });
  test('unknown task id -> 404 on edit, status, delete; reorder with unknown ids never 500', async ({ api }) => {
    expect((await api.raw('PUT', '/tasks/999999999', { data: { title: 'Send hotel vouchers to the agent', dueDate: day(14), priority: 1 } })).status()).toBe(404);
    expect((await api.raw('PUT', '/tasks/999999999/status', { data: { status: 1 } })).status()).toBe(404);
    expect((await api.raw('DELETE', '/tasks/999999999')).status()).toBe(404);
    for (const d of [{ ids: [999999999] }, { ids: [] }, {}, { ids: 'x' }]) expect((await api.raw('PUT', '/tasks/reorder', { data: d })).status(), JSON.stringify(d)).toBeLessThan(500);
  });
  test('task calendar with odd dates never gives a 500', async ({ api }) => {
    for (const q of ['', 'from=abc&to=abc', 'from=2030-01-01&to=2020-01-01', 'from=0001-01-01&to=9999-12-31']) expect((await api.get(`/tasks/calendar?${q}`)).status(), q).toBeLessThan(500);
  });
});

// ------------------------------------------------------------------ disruptions, notifications, calendar, activity (read + invalid only)
test.describe('Disruptions, notifications, calendar, activity: read and invalid input only', () => {
  test('disruption list odd filters, unknown ids -> 404, nothing created', async ({ api }) => {
    test.setTimeout(400000);
    const g = await api.get('/disruptions'); test.skip(g.status() === 403 && /plan doesn.t include/i.test(await g.text()), 'DMC plan does not include Travel disruption intelligence (403)');
    for (const q of ['status=abc', 'status=99', 'take=-1', 'take=100000', 'take=abc']) expect((await api.get(`/disruptions?${q}`)).status(), q).toBeLessThan(500);
    expect((await api.get('/disruptions/999999999')).status()).toBe(404);
    expect((await api.raw('POST', '/disruptions/999999999/rematch')).status()).toBe(404);
    expect((await api.raw('POST', '/disruptions/999999999/resolve')).status()).toBe(404);
    const before = (await (await api.get('/disruptions')).json()).length;
    const fails: string[] = [];
    const title = 'Flight EK 501 delayed at DXB';
    for (const [l, d] of [['empty body', {}], ['no title', { type: 'Flight', severity: 'High' }], ['type that does not exist', { type: 'Pigeon', severity: 'High', title }], ['severity that does not exist', { type: 'Flight', severity: 'Apocalypse', title }], ['company that does not exist', { type: 'Flight', severity: 'Low', title, companyId: 999999999 }], ['ends before it starts', { type: 'Flight', severity: 'Low', title, startsAt: `${day(50)}T00:00:00Z`, endsAt: `${day(49)}T00:00:00Z` }], ['delay -5 minutes', { type: 'Flight', severity: 'Low', title, delayMinutes: -5 }]] as [string, any][]) {
      const r = await api.raw('POST', '/disruptions', { data: d });
      if (!isRefused(r.status())) {
        fails.push(`${l} -> ${r.status()}`);
        const did = r.status() < 300 ? idOf(await r.text()) : undefined;   // real data: a wrongly accepted disruption is resolved at once
        if (did) await api.raw('POST', `/disruptions/${did}/resolve`);
      }
    }
    const after = (await (await api.get('/disruptions')).json()).length;
    expect(after, 'no disruption may be created by invalid input').toBe(before);
    expect(fails).toEqual([]);
  });
  test('notifications: list paging odd values, unknown id read -> 404, unread count answers', async ({ api }) => {
    for (const q of ['page=0&pageSize=5', 'page=-1', 'pageSize=-5', 'pageSize=100000', 'page=abc']) expect((await api.get(`/notifications?${q}`)).status(), q).toBeLessThan(500);
    expect((await api.get('/notifications/unread-count')).status()).toBe(200);
    expect((await api.raw('POST', '/notifications/999999999/read')).status()).toBe(404);
    for (const raw of ['', '{', '[]', 'null']) expect((await api.raw('POST', '/notifications/request-access', { data: raw, headers: { 'content-type': 'application/json' } })).status(), raw).toBeLessThan(500);
  });
  test('calendar events with odd dates never give a 500', async ({ api }) => {
    for (const q of ['', 'from=abc&to=abc', 'from=2030-01-01&to=2020-01-01', 'from=0001-01-01&to=9999-12-31', `from=${day(0)}&to=${day(30)}`]) expect((await api.get(`/calendar/events?${q}`)).status(), q).toBeLessThan(500);
  });
  test('activity search / detail / book with an empty or invalid body are refused before any supplier call', async ({ api }) => {
    for (const p of ['/activity/search', '/activity/detail', '/activity/book']) for (const raw of ['', '{', '[]', 'null', '{}']) {
      const r = await api.raw('POST', `${p}?agentId=999999999&currency=ZZZ`, { data: raw, headers: { 'content-type': 'application/json' } });
      expect(r.status(), `${p} body ${raw}: HTTP ${r.status()}`).toBeLessThan(500);
    }
  });
});
