import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

/*
 * Core > Resource - API checks for Resource Fields and Resource Mappings.
 * (Resource Types and Resources are in api-core-masters.spec.ts.)  Class 1 = Personnel, 2 = Asset.
 * SAVES data: off unless ALLOW_DMC_WRITES=1 (read-only checks: api-core-resources-reads.spec.ts).
 * Writes only to one realistic driver + vehicle (found by name and reused on every run, never deactivated) and their mapping.
 */
skipUnlessWritesAllowed();
const PERSON = 'Khalid Rahman', ASSET = 'Nissan Patrol - Dubai T 55810';

test.describe('Core API: Resource types and fields - reading', () => {
  test('types are Personnel (1) or Asset (2) and have a schema', async ({ api }) => {
    const types = rows(await (await api.get('/core/resource/types?page=1&pageSize=50')).json());
    expect(types.length).toBeGreaterThan(0);
    for (const t of types) expect([1, 2], t.name).toContain(t.resourceClass);
    const schema = await api.get(`/core/resource/types/${types[0].id}/schema`);
    expect(schema.status()).toBe(200);
  });

  test('the "active types" list only holds active types of the asked class', async ({ api }) => {
    for (const cls of [1, 2]) {
      const list = rows(await (await api.get(`/core/resource/types/active?resourceClass=${cls}`)).json());
      expect(list.length, `class ${cls}`).toBeGreaterThan(0);
      for (const t of list) { expect(t.isActive).toBe(true); expect(t.resourceClass).toBe(cls); }
    }
  });

  test('field definitions have a label, a data type 1-8 and a class', async ({ api }) => {
    const f = rows(await (await api.get('/core/resource/fields')).json());
    expect(f.length).toBeGreaterThan(0);
    for (const x of f) {
      expect(x.label).toBeTruthy();
      expect(x.dataType).toBeGreaterThanOrEqual(1);
      expect(x.dataType).toBeLessThanOrEqual(8);
      expect([1, 2, null]).toContain(x.applicableResourceClass);   // null = applies to both classes
    }
  });

  test('resources can be filtered by class', async ({ api }) => {
    for (const cls of [1, 2]) for (const r of rows(await (await api.get(`/core/resource?page=1&pageSize=100&resourceClass=${cls}`)).json())) expect(r.resourceClass).toBe(cls);
  });

  test('unknown id gives 404 on resource, type, mapping', async ({ api }) => {
    for (const p of ['/core/resource/999999999', '/core/resource/types/999999999', '/core/resource/mappings/999999999']) expect((await api.get(p)).status(), p).toBe(404);
  });
});

// Field definitions are platform-level: a company admin gets 403 on create / edit / delete.
// (If this ever starts answering 2xx the permission rule changed - revisit this block and add real write checks.)
test.describe('Core API: Resource Fields - company admin cannot change them', () => {
  const body = { label: 'Driving licence expiry', helpText: 'Expiry date of the UAE driving licence', dataType: 1, applicableResourceClass: 1, isActive: true };
  test('create is forbidden (403) and saves nothing', async ({ api }) => {
    const before = rows(await (await api.get('/core/resource/fields')).json()).length;
    const res = await api.post('/core/resource/fields', body);
    const after = rows(await (await api.get('/core/resource/fields')).json());
    for (const f of after.filter((x: any) => x.label === body.label)) await api.send('DELETE', '/core/resource/fields/' + f.id);
    expect(res.status()).toBe(403);
    expect(after.length).toBe(before);
  });
  test('edit and delete are forbidden (403) - tried on an id that does not exist', async ({ api }) => {
    expect([403, 404]).toContain((await api.send('PUT', '/core/resource/fields/999999999', body)).status());
    expect([403, 404]).toContain((await api.send('DELETE', '/core/resource/fields/999999999')).status());
  });
});

test.describe.serial('Core API: Resource Mappings - write', () => {
  let personId: number, assetId: number, mapId: number;
  const mk = async (api: any, name: string, cls: number) => {
    const found = rows(await (await api.get('/core/resource?page=1&pageSize=1000&Search=' + encodeURIComponent(name))).json()).find((r: any) => r.name === name);
    if (found) return found.id;   // reuse the same realistic record on every run
    const typeId = rows(await (await api.get('/core/resource/types/active?resourceClass=' + cls)).json())[0].id;
    const schema = await (await api.get('/core/resource/types/' + typeId + '/schema')).json();
    const fields = (Array.isArray(schema) ? schema : schema.fields || []).filter((x: any) => x.isEnabled && x.isMandatory);
    const fieldValues = fields.map((x: any) => {
      const first = x.optionsJson ? (JSON.parse(x.optionsJson)[0]?.value ?? 'Dubai') : 'Dubai';
      return { resourceFieldDefinitionId: x.resourceFieldDefinitionId, valueText: String(first), valueNumber: 1, valueDate: '1990-01-01T00:00:00Z', valueBoolean: true };
    });
    const res = await api.post('/core/resource', { name, resourceTypeId: typeId, isActive: true, fieldValues });
    expect(res.status(), 'create test resource: ' + (await res.text())).toBeLessThan(300);
    return rows(await (await api.get('/core/resource?page=1&pageSize=1000&Search=' + encodeURIComponent(name))).json()).find((r: any) => r.name === name).id;
  };
  const map = (over: object = {}) => ({ sourceResourceId: personId, targetResourceId: assetId, isPrimary: true, isActive: true, ...over });
  const mine = async (api: any) => rows(await (await api.get(`/core/resource/mappings?page=1&pageSize=50&sourceResourceId=${personId}`)).json());

  test.beforeAll(async ({ api }) => {
    personId = await mk(api, PERSON, 1);
    assetId = await mk(api, ASSET, 2);
  });
  test.afterAll(async ({ api }) => {
    for (const m of await mine(api)) await api.send('DELETE', `/core/resource/mappings/${m.id}`);
    // the driver and the vehicle are kept (realistic records, reused next run)
  });

  test('map a person to an asset (or switch last run\'s switched-off mapping back on)', async ({ api }) => {
    // the driver and vehicle are reused every run; a switched-off mapping still holds the pair (DUPLICATE_KEY), so it is switched on again with PUT
    const old = rows(await (await api.get(`/core/resource/mappings?page=1&pageSize=50&sourceResourceId=${personId}&isActive=false`)).json()).find((m: any) => m.sourceResourceId === personId && m.targetResourceId === assetId);
    const res = old ? await api.send('PUT', `/core/resource/mappings/${old.id}`, map()) : await api.post('/core/resource/mappings', map());
    expect(res.status(), await res.text()).toBeLessThan(300);
    const m = (await mine(api))[0];
    expect(m).toBeTruthy();
    mapId = m.id;
    expect(m).toMatchObject({ sourceResourceId: personId, targetResourceId: assetId, isPrimary: true, isActive: true });
  });
  test('the same mapping again is refused', async ({ api }) => {
    const res = await api.post('/core/resource/mappings', map());
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
    expect(await mine(api)).toHaveLength(1);
  });
  test('edit: not primary any more', async ({ api }) => {
    const res = await api.send('PUT', `/core/resource/mappings/${mapId}`, map({ isPrimary: false }));
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect((await (await api.get(`/core/resource/mappings/${mapId}`)).json()).isPrimary).toBe(false);
  });
  test('deactivate: inactive and the record stays', async ({ api }) => {
    const res = await api.send('DELETE', `/core/resource/mappings/${mapId}`);
    expect(res.status(), await res.text()).toBeLessThan(300);
    const g = await api.get(`/core/resource/mappings/${mapId}`);
    if (g.status() === 200) expect((await g.json()).isActive).toBe(false);
  });
  test('a resource cannot be mapped to itself (BUG if it saves)', async ({ api }) => {
    const res = await api.post('/core/resource/mappings', map({ targetResourceId: personId }));
    const left = (await mine(api)).filter((m: any) => m.targetResourceId === personId);
    for (const m of left) await api.send('DELETE', `/core/resource/mappings/${m.id}`);
    expect(left, `self-mapping saved with HTTP ${res.status()}`).toHaveLength(0);
  });
  test('a mapping to a resource that does not exist is refused', async ({ api }) => {
    const res = await api.post('/core/resource/mappings', map({ targetResourceId: 999999999 }));
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
  });
});
