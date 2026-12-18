import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

/*
 * Core > Resource API (/core/resource, /core/resource/mappings) - basic to extreme validation, 18 Dec 2026.
 * SAVES data: off unless ALLOW_DMC_WRITES=1.
 * Edits ONLY our own records: driver 76 Farhan Siddiqui, vehicle 77 Toyota Fortuner - Dubai R 30562 (mapping 17 between them is kept),
 * and own vehicle 75 / own person 74 as second parties. Every edit is put back straight after the check.
 * Any mapping or resource this file makes is deleted at the end.
 * Known bugs: PAPI-178 (two primaries), PAPI-179 (reversed pair), PAPI-180 (empty name), PAPI-181 (values not in list),
 * PAPI-182 (same driver name), KAN-305 (capacity), KAN-306 (birth date in the future).
 */
skipUnlessWritesAllowed();

const DRIVER = 76, VEHICLE = 77, OTHER_VEHICLE = 75, OTHER_PERSON = 74;
const OWN = [74, 75, 76, 77];
// field definition ids on DMC
const F = { birthDate: 1, licenceNo: 3, operatingDays: 6, timeSlot: 7, category: 9, capacity: 14, insurance: 15, city: 18 };

type Body = { name: string; resourceTypeId: number; isActive: boolean; fieldValues: any[] };
const madeMappings: number[] = [];
const madeResources: number[] = [];

async function read(api: any, id: number): Promise<Body> {
  const r = await (await api.get(`/core/resource/${id}`)).json();
  return { name: r.name, resourceTypeId: r.resourceTypeId, isActive: r.isActive, fieldValues: r.fieldValues.map(({ label, dataType, ...f }: any) => f) };
}
function field(b: Body, defId: number) {
  let f = b.fieldValues.find(x => x.resourceFieldDefinitionId === defId);
  if (!f) { f = { resourceFieldDefinitionId: defId, valueText: null, valueNumber: null, valueDate: null, valueBoolean: null, valueJson: null }; b.fieldValues.push(f); }
  return f;
}
/** sends a changed copy of an own record; always puts the original back; returns the HTTP status */
async function tryEdit(api: any, id: number, change: (b: Body) => void) {
  if (!OWN.includes(id)) throw new Error(`record ${id} is not ours`);
  const original = await read(api, id);
  const changed = structuredClone(original); change(changed);
  const res = await api.send('PUT', `/core/resource/${id}`, changed);
  const status = res.status(); const text = await res.text();
  if (status < 300) await api.send('PUT', `/core/resource/${id}`, original);
  return { status, text };
}
async function tryMap(api: any, data: object) {
  const res = await api.post('/core/resource/mappings', data);
  const b = await res.json().catch(() => ({}));
  if (res.ok() && b?.id) madeMappings.push(b.id);
  return { status: res.status(), body: b };
}
const refused = (r: { status: number; text?: string; body?: any }, what: string) => {
  const msg = `${what}: HTTP ${r.status} ${r.text ?? JSON.stringify(r.body ?? '')}`.slice(0, 300);
  expect(r.status, 'BUG if saved - ' + msg).toBeGreaterThanOrEqual(400);
  expect(r.status, 'server error instead of a validation message - ' + msg).toBeLessThan(500);
};

test.afterAll(async ({ api }) => {
  for (const id of madeMappings) await api.send('DELETE', `/core/resource/mappings/${id}`);
  for (const id of madeResources) await api.send('DELETE', `/core/resource/${id}`);
});

test.describe('Resource API - own records read back', () => {
  test('driver 76 and vehicle 77 exist, are active, and their primary mapping 17 is active', async ({ api }) => {
    expect((await read(api, DRIVER)).name).toBe('Farhan Siddiqui');
    expect((await read(api, VEHICLE)).name).toBe('Toyota Fortuner - Dubai R 30562');
    const m = rows(await (await api.get(`/core/resource/mappings?Page=1&PageSize=50&sourceResourceId=${DRIVER}`)).json());
    const main = m.find((x: any) => x.targetResourceId === VEHICLE && x.isActive);
    expect(main, 'active mapping 76 -> 77').toBeTruthy();
    expect(main.isPrimary).toBe(true);
  });
  test('a no-change save keeps every value (control)', async ({ api }) => {
    const before = await read(api, DRIVER);
    const r = await tryEdit(api, DRIVER, () => {});
    expect(r.status).toBeLessThan(300);
    expect(await read(api, DRIVER)).toEqual(before);
  });
  test('a good edit is stored: licence number changed and put back', async ({ api }) => {
    const original = await read(api, DRIVER);
    const b = structuredClone(original); field(b, F.licenceNo).valueText = 'DXB-4471920';
    expect((await api.send('PUT', `/core/resource/${DRIVER}`, b)).status()).toBeLessThan(300);
    const stored = field(await read(api, DRIVER), F.licenceNo).valueText;
    await api.send('PUT', `/core/resource/${DRIVER}`, original);
    expect(stored).toBe('DXB-4471920');
    expect(await read(api, DRIVER)).toEqual(original);
  });
});

test.describe('Resource API - bad edits are refused (record put back each time)', () => {
  const cases: [string, number, (b: Body) => void][] = [
    ['PAPI-180 empty name', DRIVER, b => { b.name = ''; }],
    ['PAPI-180 name of spaces only', DRIVER, b => { b.name = '    '; }],
    ['name of 300 characters', DRIVER, b => { b.name = 'Farhan Siddiqui '.repeat(19); }],
    ['PAPI-182 same name as own driver Khalid Rahman', DRIVER, b => { b.name = 'Khalid Rahman'; }],
    ['KAN-306 date of birth in the future (2030)', DRIVER, b => { field(b, F.birthDate).valueDate = '2030-06-14T00:00:00Z'; }],
    ['date of birth 1850', DRIVER, b => { field(b, F.birthDate).valueDate = '1850-01-01T00:00:00Z'; }],
    ['mandatory date of birth removed', DRIVER, b => { field(b, F.birthDate).valueDate = null; }],
    ['mandatory licence number left out', DRIVER, b => { b.fieldValues = b.fieldValues.filter(f => f.resourceFieldDefinitionId !== F.licenceNo); }],
    ['PAPI-181 operating day "FUNDAY"', DRIVER, b => { field(b, F.operatingDays).valueJson = '["FUNDAY"]'; }],
    ['PAPI-181 operating days not a list ("MON,TUE")', DRIVER, b => { field(b, F.operatingDays).valueJson = 'MON,TUE'; }],
    ['PAPI-181 time slot "NIGHT"', DRIVER, b => { field(b, F.timeSlot).valueText = 'NIGHT'; }],
    ['PAPI-181 city 999999', DRIVER, b => { field(b, F.city).valueJson = '["999999"]'; }],
    ['a vehicle field (capacity) on a driver', DRIVER, b => { field(b, F.capacity).valueNumber = 4; }],
    ['unknown field 9999', DRIVER, b => { field(b, 9999).valueText = 'x'; }],
    ['unknown resource type 999999', DRIVER, b => { b.resourceTypeId = 999999; }],
    ['KAN-305 passenger capacity 0', VEHICLE, b => { field(b, F.capacity).valueNumber = 0; }],
    ['KAN-305 passenger capacity -3', VEHICLE, b => { field(b, F.capacity).valueNumber = -3; }],
    ['KAN-305 passenger capacity 4.5', VEHICLE, b => { field(b, F.capacity).valueNumber = 4.5; }],
    ['passenger capacity 10,000', VEHICLE, b => { field(b, F.capacity).valueNumber = 10000; }],
    ['PAPI-181 vehicle category "PLANE"', VEHICLE, b => { field(b, F.category).valueText = 'PLANE'; }],
  ];
  for (const [label, id, change] of cases) {
    test(`refused: ${label}`, async ({ api }) => {
      const before = await read(api, id);
      const r = await tryEdit(api, id, change);
      expect(await read(api, id), 'record put back').toEqual(before);
      refused(r, label);
    });
  }
  test('edit of a resource that does not exist answers 404', async ({ api }) => {
    const b = await read(api, DRIVER);
    expect((await api.send('PUT', '/core/resource/999999999', b)).status()).toBe(404);
  });
});

test.describe('Resource API - bad new resources are refused', () => {
  const create = async (api: any, body: object) => {
    const res = await api.post('/core/resource', body);
    const b = await res.json().catch(() => ({}));
    if (res.ok() && b?.id) madeResources.push(b.id);
    return { status: res.status(), body: b };
  };
  test('PAPI-180 create with an empty name', async ({ api }) => {
    const b = await read(api, DRIVER);
    refused(await create(api, { ...b, name: '' }), 'create empty name');
  });
  test('PAPI-182 create a second driver called Farhan Siddiqui', async ({ api }) => {
    const b = await read(api, DRIVER);
    refused(await create(api, { ...b, name: 'Farhan Siddiqui' }), 'create duplicate driver name');
  });
  test('create a vehicle with the same name as own vehicle 77', async ({ api }) => {
    const b = await read(api, VEHICLE);
    refused(await create(api, { ...b, name: 'Toyota Fortuner - Dubai R 30562' }), 'create duplicate vehicle name');
  });
  test('create with no fields at all (mandatory fields missing)', async ({ api }) => {
    const b = await read(api, DRIVER);
    refused(await create(api, { name: 'Imran Qureshi', resourceTypeId: b.resourceTypeId, isActive: true, fieldValues: [] }), 'create without mandatory fields');
  });
  test('empty body is refused with 400', async ({ api }) => {
    expect((await create(api, {})).status).toBe(400);
  });
});

test.describe('Resource API - mappings', () => {
  /** POST the pair; if an own INACTIVE mapping already holds it (DUPLICATE_KEY), switch that one on instead - the same rule must stop it. Put back after. */
  const tryPair = async (api: any, data: { sourceResourceId: number; targetResourceId: number; isPrimary: boolean }) => {
    const r = await tryMap(api, { ...data, isActive: true });
    if (r.body?.errorCode !== 'DUPLICATE_KEY') return r;
    const all = rows(await (await api.get('/core/resource/mappings?Page=1&PageSize=200')).json());
    const old = all.find((m: any) => m.sourceResourceId === data.sourceResourceId && m.targetResourceId === data.targetResourceId && !m.isActive);
    if (!old) return r;
    const put = await api.send('PUT', `/core/resource/mappings/${old.id}`, { ...data, isActive: true });
    const res = { status: put.status(), text: `(switched on own inactive mapping ${old.id}) ` + (await put.text()).slice(0, 200) };
    if (put.status() < 300) await api.send('PUT', `/core/resource/mappings/${old.id}`, { ...data, isPrimary: old.isPrimary, isActive: false });
    return res;
  };
  test('PAPI-178 second PRIMARY vehicle for the same driver', async ({ api }) => {
    refused(await tryPair(api, { sourceResourceId: DRIVER, targetResourceId: OTHER_VEHICLE, isPrimary: true }), 'second primary');
  });
  test('PAPI-179 same pair in the other direction (vehicle -> driver)', async ({ api }) => {
    refused(await tryPair(api, { sourceResourceId: VEHICLE, targetResourceId: DRIVER, isPrimary: false }), 'reversed pair');
  });
  test('same pair again', async ({ api }) => {
    refused(await tryMap(api, { sourceResourceId: DRIVER, targetResourceId: VEHICLE, isPrimary: false, isActive: true }), 'same pair');
  });
  test('person to person', async ({ api }) => {
    refused(await tryMap(api, { sourceResourceId: DRIVER, targetResourceId: OTHER_PERSON }), 'person to person');
  });
  test('vehicle to vehicle', async ({ api }) => {
    refused(await tryMap(api, { sourceResourceId: VEHICLE, targetResourceId: OTHER_VEHICLE }), 'vehicle to vehicle');
  });
  test('resource mapped to itself', async ({ api }) => {
    refused(await tryMap(api, { sourceResourceId: DRIVER, targetResourceId: DRIVER }), 'self');
  });
  test('unknown vehicle 99999999', async ({ api }) => {
    refused(await tryMap(api, { sourceResourceId: DRIVER, targetResourceId: 99999999 }), 'unknown vehicle');
  });
  test('negative ids', async ({ api }) => {
    refused(await tryMap(api, { sourceResourceId: -1, targetResourceId: -2 }), 'negative ids');
  });
  test('mapping list filtered by driver only holds that driver', async ({ api }) => {
    for (const m of rows(await (await api.get(`/core/resource/mappings?Page=1&PageSize=50&sourceResourceId=${DRIVER}`)).json())) expect(m.sourceResourceId).toBe(DRIVER);
  });
  test('no token: resources and mappings are refused (401)', async ({ anon }) => {
    expect((await anon.get('/core/resource')).status()).toBe(401);
    expect((await anon.get('/core/resource/mappings')).status()).toBe(401);
    expect((await anon.post('/core/resource/mappings', { sourceResourceId: DRIVER, targetResourceId: VEHICLE })).status()).toBe(401);
  });
});
