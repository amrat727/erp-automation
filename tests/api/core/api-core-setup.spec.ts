import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';
import { DMC } from '../_helpers/dmc-data';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Core - write checks for the setup lists that are not plain Name masters:
 * Sales Channels, Desk Locations, Feedback Questions (groups + questions), Flex.  (Statuses are read only on DMC.)
 * DMC = real company: every list gets realistic records of this file (names below), found by name and reused on every run.
 * Channels, desks and flex rows end INACTIVE; feedback groups / questions of this file are deleted again (also when a check fails).
 * If an ACTIVE record with one of these names already exists it is treated as real data and not touched (that check fails).
 * NOT touched on purpose: the built-in channels B2B / B2C (B2C switches the public storefront on and off), existing
 * channels / desks / questions / flex rows, notification schedules, leads, repairs, company settings.
 */
// a desk location needs partner hotels: an active, APPROVED (status 1) supplier that offers Hotel - it is only linked, never changed
const hotelSupplier = async (api: any) => rows(await (await api.get('/supplier/suppliers?page=1&pageSize=200&IsActive=true')).json())
  .find((x: any) => x.status === 1 && JSON.stringify(x.serviceTypes).includes('Hotel'))?.id ?? DMC.supplier.AtlantisThePalm;
const notRealData = (what: string, active: any) => expect(active, `an ACTIVE ${what} "${active?.name ?? active?.code}" already exists - may be real data, not touched`).toBeFalsy();

// ---------------------------------------------------------------- Sales channels
test.describe.serial('Core API: Sales Channels', () => {
  const BASE = '/core/application/sales-channels';
  const NAME = 'Hotel Concierge Partners';
  const DESC = 'Bookings referred by hotel concierge desks';
  const DESC2 = 'Bookings referred by partner hotel concierge desks in Dubai';
  let id: number;
  const list = async (api: any) => rows(await (await api.get(BASE)).json());

  test.afterAll(async ({ api }) => {
    for (const c of (await list(api)).filter((x: any) => !x.isBuiltIn && x.name === NAME && x.isActive)) await api.send('PUT', `${BASE}/${c.id}/active`, { isActive: false });
  });

  test('the built-in channels B2B and B2C exist and are marked built-in', async ({ api }) => {
    const l = await list(api);
    for (const n of ['B2B', 'B2C']) expect(l.find((c: any) => c.name === n)?.isBuiltIn, n).toBe(true);
  });
  test('create (or switch our own inactive one back on) saves an active channel', async ({ api }) => {
    const found = (await list(api)).find((x: any) => x.name === NAME);
    notRealData('sales channel', found?.isActive ? found : undefined);
    if (found) {
      expect(found.isBuiltIn).toBe(false);
      const on = await api.send('PUT', `${BASE}/${found.id}/active`, { isActive: true });
      expect(on.status(), await on.text()).toBeLessThan(300);
      const res = await api.send('PUT', `${BASE}/${found.id}`, { name: NAME, description: DESC });
      expect(res.status(), await res.text()).toBeLessThan(300);
    } else {
      const res = await api.post(BASE, { name: NAME, description: DESC });
      expect(res.status(), await res.text()).toBeLessThan(300);
    }
    const c = (await list(api)).find((x: any) => x.name === NAME);
    expect(c).toBeTruthy();
    id = c.id;
    expect(c.isBuiltIn).toBe(false);
    expect(c.isActive).toBe(true);
  });
  test('the same name again is refused', async ({ api }) => {
    const res = await api.post(BASE, { name: NAME, description: DESC });
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
    expect((await list(api)).filter((x: any) => x.name === NAME)).toHaveLength(1);
  });
  test('edit changes the description', async ({ api }) => {
    const res = await api.send('PUT', `${BASE}/${id}`, { name: NAME, description: DESC2 });
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect((await list(api)).find((x: any) => x.id === id).description).toBe(DESC2);
  });
  test('switch off: inactive, record stays', async ({ api }) => {
    const res = await api.send('PUT', `${BASE}/${id}/active`, { isActive: false });
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect((await list(api)).find((x: any) => x.id === id).isActive).toBe(false);
  });
  test('unknown id gives 404 on edit and switch', async ({ api }) => {
    expect((await api.send('PUT', `${BASE}/999999999`, { name: 'Cruise Terminal Desk', description: '' })).status()).toBe(404);
    expect((await api.send('PUT', `${BASE}/999999999/active`, { isActive: false })).status()).toBe(404);
  });
});

test.describe('Core API: Sales Channels - input that must be refused (BUG if it saves)', () => {
  const BASE = '/core/application/sales-channels';
  const cases: [string, string][] = [['an empty name', ''], ['a name of only spaces', '   '], ['a name over 150 characters', 'Hotel Concierge Partners Dubai Marina '.repeat(5).trim()]];
  for (const [label, name] of cases) {
    test(`${label} is refused`, async ({ api }) => {
      const list = async () => rows(await (await api.get(BASE)).json());
      const before = new Set((await list()).map((c: any) => c.id));
      const res = await api.post(BASE, { name, description: 'Bookings referred by hotel concierge desks' });
      const saved = (await list()).filter((c: any) => !before.has(c.id) && (!String(c.name ?? '').trim() || String(c.name).startsWith(name.slice(0, 40))));
      for (const c of saved) await api.send('PUT', `${BASE}/${c.id}/active`, { isActive: false });
      expect(saved, `${label} saved with HTTP ${res.status()}`).toHaveLength(0);
    });
  }
  test('the built-in B2C channel is NOT switched here (storefront) - state is only read', async ({ api }) => {
    const c = rows(await (await api.get(BASE)).json()).find((x: any) => x.name === 'B2C');
    expect(c).toBeTruthy();
    expect(typeof c.isActive).toBe('boolean');
  });
});

// ---------------------------------------------------------------- Desk locations
test.describe.serial('Core API: Desk Locations', () => {
  const BASE = '/core/region/desk-locations';
  const NAME = 'Jumeirah Beach Hospitality Desk';
  const EDITED = 'Jumeirah Beach Guest Desk';
  const NOHOTEL = 'Al Barsha Hospitality Desk';
  let id: number;
  const list = async (api: any, q = '') => rows(await (await api.get(`${BASE}${q}`)).json());
  let supplier = 0;
  const body = (name: string, isActive = true) => ({ name, partnerSupplierIds: [supplier], isActive });
  test.beforeAll(async ({ api }) => { supplier = await hotelSupplier(api); });

  test.afterAll(async ({ api }) => {
    for (const d of (await list(api)).filter((x: any) => [NAME, EDITED, NOHOTEL].includes(x.name) && x.isActive && (x.id === id || x.name === NOHOTEL))) await api.send('DELETE', `${BASE}/${d.id}`);
  });

  test('create (or switch our own inactive one back on) saves an active desk location that shows in the list', async ({ api }) => {
    const found = (await list(api)).filter((x: any) => [NAME, EDITED].includes(x.name));
    notRealData('desk location', found.find((x: any) => x.isActive));
    const res = found.length ? await api.send('PUT', `${BASE}/${found[0].id}`, body(NAME)) : await api.post(BASE, body(NAME));
    expect(res.status(), await res.text()).toBeLessThan(300);
    const d = (await list(api)).find((x: any) => x.name === NAME);
    expect(d).toBeTruthy();
    id = d.id;
    expect(d.isActive).toBe(true);
  });
  test('the same name again is refused (also in other capitals)', async ({ api }) => {
    for (const n of [NAME, NAME.toUpperCase()]) {
      const res = await api.post(BASE, body(n));
      expect(res.status(), n).toBeGreaterThanOrEqual(400);
      expect(res.status()).toBeLessThan(500);
    }
    expect((await list(api)).filter((x: any) => x.name.toLowerCase() === NAME.toLowerCase())).toHaveLength(1);
  });
  test('edit changes the name', async ({ api }) => {
    const res = await api.send('PUT', `${BASE}/${id}`, body(EDITED));
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect((await list(api)).find((x: any) => x.id === id).name).toBe(EDITED);
  });
  test('a partner supplier that does not exist is refused', async ({ api }) => {
    const res = await api.send('PUT', `${BASE}/${id}`, { ...body(EDITED), partnerSupplierIds: [999999999] });
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
  });
  test('deactivate (PUT) leaves it inactive and the isActive filter follows', async ({ api }) => {
    const res = await api.send('PUT', `${BASE}/${id}`, body(EDITED, false));
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect((await list(api, '?isActive=true')).map((x: any) => x.id)).not.toContain(id);
    expect((await list(api, '?isActive=false')).map((x: any) => x.id)).toContain(id);
  });
  test('a desk location with NO partner hotel is refused (rule: choose at least one)', async ({ api }) => {
    const res = await api.post(BASE, { name: NOHOTEL, partnerSupplierIds: [], isActive: true });
    expect(res.status()).toBe(400);
    expect((await list(api)).some((x: any) => x.name === NOHOTEL && x.isActive)).toBe(false);
  });
  test('delete is accepted', async ({ api }) => {
    expect((await api.send('DELETE', `${BASE}/${id}`)).status()).toBeLessThan(300);
  });
  test('unknown id gives 404 on edit and delete', async ({ api }) => {
    expect((await api.send('PUT', `${BASE}/999999999`, body('Jumeirah Beach Desk'))).status()).toBe(404);
    expect((await api.send('DELETE', `${BASE}/999999999`)).status()).toBe(404);
  });
});

test.describe('Core API: Desk Locations - names that must be refused (BUG if it saves)', () => {
  const BASE = '/core/region/desk-locations';
  const cases: [string, string][] = [['an empty name', ''], ['a name of only spaces', '   '], ['a name over 150 characters', 'Palm Jumeirah Hospitality Desk Gateway Tower '.repeat(4).trim()]];
  for (const [label, name] of cases) {
    test(`${label} is refused`, async ({ api }) => {
      const list = async () => rows(await (await api.get(BASE)).json());
      const before = new Set((await list()).map((d: any) => d.id));
      const supplier = await hotelSupplier(api);
      const res = await api.post(BASE, { name, partnerSupplierIds: [supplier], isActive: true });
      const saved = (await list()).filter((d: any) => !before.has(d.id) && (!String(d.name ?? '').trim() || String(d.name).startsWith(name.slice(0, 40))));
      for (const d of saved) await api.send('DELETE', `${BASE}/${d.id}`);
      expect(saved, `${label} saved with HTTP ${res.status()}`).toHaveLength(0);
    });
  }
});

// ---------------------------------------------------------------- Feedback questions
test.describe.serial('Core API: Feedback Questions (groups and questions)', () => {
  const BASE = '/core/application/feedback-questions';
  const GNAME = 'Arrival Experience';
  const QTEXT = 'How was your airport pickup';
  const QEDIT = `${QTEXT} and hotel transfer?`;
  // texts of the refused checks (each deliberately invalid in another field)
  const BAD_SERVICE = 'Was your yacht skipper on time?', BAD_GROUP = 'Was your driver waiting at arrivals?', BAD_TYPE = 'Rate the welcome drink at check-in';
  let groupId: number, qId: number;
  const all = async (api: any) => (await api.get(BASE)).json();
  const has = (x: any, t: string) => JSON.stringify(x).includes(t);
  const group = (name: string, isActive = true) => ({ sortOrder: 99, isActive, texts: [{ language: 'English', name }] });
  const question = (text: string, over: object = {}) => ({ type: 1, sortOrder: 99, isRequired: false, isActive: true, groupId, appliesTo: ['Hotel'], texts: [{ language: 'English', text, options: [] }], ...over });
  // our own leftovers of an earlier, broken run (exact texts of this file) - deleted, never real questions
  const cleanup = async (api: any) => {
    const d = await all(api);
    for (const q of (d.questions || []).filter((x: any) => [QTEXT, BAD_SERVICE, BAD_GROUP, BAD_TYPE].some(t => has(x, t)))) await api.send('DELETE', `${BASE}/${q.id}`);
    for (const g of (d.groups || []).filter((x: any) => has(x, `"${GNAME}"`))) await api.send('DELETE', `${BASE}/groups/${g.id}`);
  };

  test.beforeAll(async ({ api }) => { await cleanup(api); });
  test.afterAll(async ({ api }) => { await cleanup(api); });

  test('the screen data lists languages, groups, questions and service types', async ({ api }) => {
    const d = await all(api);
    for (const k of ['languages', 'questions', 'groups', 'serviceTypes']) expect(d, k).toHaveProperty(k);
    expect(d.languages).toContain('English');
  });
  test('create a group', async ({ api }) => {
    const res = await api.post(`${BASE}/groups`, group(GNAME));
    expect(res.status(), await res.text()).toBeLessThan(300);
    const g = ((await all(api)).groups || []).find((x: any) => has(x, `"${GNAME}"`));
    expect(g, 'group in the list').toBeTruthy();
    groupId = g.id;
  });
  test('create a question in the group for Hotel', async ({ api }) => {
    const res = await api.post(BASE, question(`${QTEXT}?`));
    expect(res.status(), await res.text()).toBeLessThan(300);
    const q = ((await all(api)).questions || []).find((x: any) => has(x, QTEXT));
    expect(q, 'question in the list').toBeTruthy();
    qId = q.id;
    expect(q.groupId).toBe(groupId);
  });
  test('edit the question text', async ({ api }) => {
    const res = await api.send('PUT', `${BASE}/${qId}`, question(QEDIT));
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect(JSON.stringify(((await all(api)).questions || []).find((x: any) => x.id === qId))).toContain(QEDIT);
  });
  test('switch the question off and on', async ({ api }) => {
    for (const on of [false, true]) {
      const res = await api.send('PUT', `${BASE}/${qId}/active?isActive=${on}`);
      expect(res.status(), await res.text()).toBeLessThan(300);
      expect(((await all(api)).questions || []).find((x: any) => x.id === qId).isActive).toBe(on);
    }
  });
  test('a question for a service type that does not exist is refused', async ({ api }) => {
    const res = await api.post(BASE, question(BAD_SERVICE, { appliesTo: ['NoSuchService'] }));
    const left = ((await all(api)).questions || []).filter((x: any) => has(x, BAD_SERVICE));
    for (const q of left) await api.send('DELETE', `${BASE}/${q.id}`);
    expect(left, `unknown service type saved with HTTP ${res.status()}`).toHaveLength(0);
  });
  test('a question with an unknown group is refused', async ({ api }) => {
    const res = await api.post(BASE, question(BAD_GROUP, { groupId: 999999999 }));
    const left = ((await all(api)).questions || []).filter((x: any) => has(x, BAD_GROUP));
    for (const q of left) await api.send('DELETE', `${BASE}/${q.id}`);
    expect(left, `unknown group saved with HTTP ${res.status()}`).toHaveLength(0);
  });
  test('a question with no text is refused', async ({ api }) => {
    const before = new Set(((await all(api)).questions || []).map((q: any) => q.id));
    const res = await api.post(BASE, question('', { texts: [{ language: 'English', text: '', options: [] }] }));
    const saved = ((await all(api)).questions || []).filter((q: any) => !before.has(q.id) && q.groupId === groupId);   // only a question saved into our group
    for (const q of saved) await api.send('DELETE', `${BASE}/${q.id}`);
    expect(saved, `empty question saved with HTTP ${res.status()}`).toHaveLength(0);
  });
  test('an invalid question type (99) is refused', async ({ api }) => {
    const res = await api.post(BASE, question(BAD_TYPE, { type: 99 }));
    const saved = ((await all(api)).questions || []).filter((q: any) => has(q, BAD_TYPE));
    for (const q of saved) await api.send('DELETE', `${BASE}/${q.id}`);
    expect(saved, `type 99 saved with HTTP ${res.status()}`).toHaveLength(0);
  });
  test('a group with no name is refused', async ({ api }) => {
    const before = new Set(((await all(api)).groups || []).map((g: any) => g.id));
    const res = await api.post(`${BASE}/groups`, group(''));
    const saved = ((await all(api)).groups || []).filter((g: any) => !before.has(g.id) && !(g.texts || []).some((t: any) => String(t.name ?? '').trim()));   // only a nameless group
    for (const g of saved) await api.send('DELETE', `${BASE}/groups/${g.id}`);
    expect(saved, `empty group saved with HTTP ${res.status()}`).toHaveLength(0);
  });
  test('delete the question, then the group', async ({ api }) => {
    expect((await api.send('DELETE', `${BASE}/${qId}`)).status()).toBeLessThan(300);
    expect((await api.send('DELETE', `${BASE}/groups/${groupId}`)).status()).toBeLessThan(300);
    const d = await all(api);
    expect((d.questions || []).some((q: any) => q.id === qId)).toBe(false);
    expect((d.groups || []).some((g: any) => g.id === groupId)).toBe(false);
  });
  test('unknown id gives 404 on edit and delete', async ({ api }) => {
    expect((await api.send('PUT', `${BASE}/999999999`, question('How was your desert safari?'))).status()).toBe(404);
    expect((await api.send('DELETE', `${BASE}/999999999`)).status()).toBe(404);
    expect((await api.send('DELETE', `${BASE}/groups/999999999`)).status()).toBe(404);
  });
});

// ---------------------------------------------------------------- Flex (custom fields shown at partner / service level)
// Flex rows of this file use realistic guest-request codes; a flex row is never hard deleted (DELETE = inactive), so each
// code is reused on every run: switched back on, tested, and left INACTIVE.
const FLEX_LIST = '/core/application/flex-id/1?Page=1&PageSize=200';
const flexRows = async (api: any) => rows(await (await api.get(FLEX_LIST)).json());
const flexBody = (code: string, displayName: string, description: string, over: object = {}) => ({ flexId: 1, code, description, module: 'Reservation', displayName, active: true, ...over });
/** our own flex row with this code, created or switched back on; refuses an ACTIVE row (may be real data) */
async function ensureFlex(api: any, code: string, displayName: string, description: string) {
  const found = (await flexRows(api)).find((x: any) => x.code === code);
  if (found) {
    expect(found.active, `an ACTIVE flex row "${code}" already exists - may be real data, not touched`).toBe(false);
    const res = await api.send('PUT', `/core/application/flex/${found.id}`, { id: found.id, description, module: 'Reservation', active: true });
    expect(res.status(), await res.text()).toBeLessThan(300);
    return { res, row: (await flexRows(api)).find((x: any) => x.id === found.id), reused: true };
  }
  const res = await api.post('/core/application/flex/create', flexBody(code, displayName, description));
  return { res, row: (await flexRows(api)).find((x: any) => x.code === code), reused: false };
}

test.describe.serial('Core API: Flex', () => {
  const CODE = 'HONEYMOON';
  const DESC = 'Guests are on their honeymoon';
  let id: number | undefined;

  test.afterAll(async ({ api }) => {
    for (const f of (await flexRows(api)).filter((x: any) => x.code === CODE && x.id === id && x.active)) await api.send('DELETE', `/core/application/flex/delete/${f.id}`);
  });

  test('create (or switch our own inactive one back on) a flex row and find it in the list', async ({ api }) => {
    const { res, row } = await ensureFlex(api, CODE, 'Honeymoon Couple', DESC);
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect(row, 'in flex list 1').toBeTruthy();
    id = row.id;
  });
  test('edit changes the description', async ({ api }) => {
    const res = await api.send('PUT', `/core/application/flex/${id}`, { id, description: 'Guests are on their honeymoon - room decoration requested', module: 'Reservation', active: true });
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect((await flexRows(api)).find((x: any) => x.id === id).description).toBe('Guests are on their honeymoon - room decoration requested');
  });
  test('delete is accepted (204) and the row is gone or inactive (it stays listed as inactive)', async ({ api }) => {
    const res = await api.send('DELETE', `/core/application/flex/delete/${id}`);
    expect(res.status(), await res.text()).toBeLessThan(300);
    const row = (await flexRows(api)).find((x: any) => x.id === id);
    if (row) expect(row.active).toBe(false);
  });
  test('an empty code is refused (BUG if it saves)', async ({ api }) => {
    const before = new Set((await flexRows(api)).map((x: any) => x.id));
    const res = await api.post('/core/application/flex/create', flexBody('', 'Late Checkout Request', 'Guest asks for a late checkout'));
    const saved = (await flexRows(api)).filter((x: any) => !before.has(x.id) && !String(x.code ?? '').trim());   // only a code-less row this check saved
    for (const f of saved) await api.send('DELETE', `/core/application/flex/delete/${f.id}`);
    expect(saved, `empty flex code saved with HTTP ${res.status()}`).toHaveLength(0);
  });
});

// FINDING 30 Nov: DELETE /feedback-questions/groups/{id} succeeds (HTTP 200) although the group still has a question.
test('a group that still has questions cannot be deleted (BUG: it is deleted)', async ({ api }) => {
  const BASE = '/core/application/feedback-questions';
  const get = async () => (await api.get(BASE)).json();
  const gname = 'Departure Experience', qtext = 'Was your departure transfer on time?';
  // our own leftovers of an earlier run (exact texts) are removed first
  for (const q of ((await get()).questions || []).filter((x: any) => JSON.stringify(x).includes(qtext))) await api.send('DELETE', `${BASE}/${q.id}`);
  for (const g of ((await get()).groups || []).filter((x: any) => JSON.stringify(x).includes(`"${gname}"`))) await api.send('DELETE', `${BASE}/groups/${g.id}`);
  await api.post(`${BASE}/groups`, { sortOrder: 98, isActive: true, texts: [{ language: 'English', name: gname }] });
  const g = ((await get()).groups || []).find((x: any) => JSON.stringify(x).includes(`"${gname}"`));
  expect(g, 'own group created').toBeTruthy();
  await api.post(BASE, { type: 1, sortOrder: 98, isRequired: false, isActive: true, groupId: g.id, appliesTo: ['Hotel'], texts: [{ language: 'English', text: qtext, options: [] }] });
  const del = await api.send('DELETE', `${BASE}/groups/${g.id}`);
  const d = await get();
  const groupGone = !(d.groups || []).some((x: any) => x.id === g.id);
  const q = (d.questions || []).find((x: any) => JSON.stringify(x).includes(qtext));
  if (q) await api.send('DELETE', `${BASE}/${q.id}`);
  if (!groupGone) await api.send('DELETE', `${BASE}/groups/${g.id}`);
  expect(groupGone, `group with a question was deleted with HTTP ${del.status()}; question left: ${q ? 'yes (orphan, groupId ' + q.groupId + ')' : 'no (deleted too)'}`).toBe(false);
});

// FINDING 30 Nov: POST /flex/create with a code that already exists returns HTTP 500 (a clean 4xx is expected)
test('Flex: the same code twice is refused with a 4xx, not a server error (BUG: 500)', async ({ api }) => {
  const code = 'ANNIVERSARY';
  const first = await ensureFlex(api, code, 'Wedding Anniversary', 'Guests celebrate their wedding anniversary');
  const second = await api.post('/core/application/flex/create', flexBody(code, 'Wedding Anniversary', 'Guests celebrate their wedding anniversary'));
  for (const f of (await flexRows(api)).filter((x: any) => x.code === code && x.active)) await api.send('DELETE', `/core/application/flex/delete/${f.id}`);
  expect(first.res.status()).toBeLessThan(300);
  expect(second.status(), 'second create with the same code').toBeGreaterThanOrEqual(400);
  expect(second.status(), 'second create with the same code').toBeLessThan(500);
});

// FINDING 30 Nov: POST /flex/bulk-active answers 200 {"updatedCount":1} but the row stays active (a normal PUT with active=false works)
test('Flex: bulk switch-off really switches the row off (BUG: nothing changes)', async ({ api }) => {
  const { row } = await ensureFlex(api, 'BIRTHDAY', 'Birthday Celebration', 'A guest celebrates a birthday during the stay');
  expect(row, 'own flex row BIRTHDAY').toBeTruthy();
  const res = await api.post('/core/application/flex/bulk-active', { ids: [row.id], active: false });
  const after = (await flexRows(api)).find((x: any) => x.id === row.id);
  await api.send('DELETE', `/core/application/flex/delete/${row.id}`);
  expect(res.status()).toBeLessThan(300);
  expect(after.active, `bulk-active answered ${res.status()} but the row is still active=${after.active}`).toBe(false);
});

// FINDING 30 Nov: new Flex rows are saved with createdBy = 0 / updatedBy = 0 instead of the logged-in user
// On DMC the row is reused: on later runs createdBy is from its first run, so updatedBy (set by this run's switch-on) is checked too.
test('Flex: a new row records WHO created it (createdBy is the user id, not 0)', async ({ api }) => {
  const { row, reused } = await ensureFlex(api, 'WHEELCHAIR', 'Wheelchair Access', 'Guest needs wheelchair-accessible rooms and vehicles');
  expect(row, 'own flex row WHEELCHAIR').toBeTruthy();
  await api.send('DELETE', `/core/application/flex/delete/${row.id}`);
  const me = await (await api.get('/auth/me')).json();
  expect(row.createdBy, 'createdBy').toBe(me.userId);
  if (reused) expect(row.updatedBy, 'updatedBy after this run switched it on').toBe(me.userId);
});
