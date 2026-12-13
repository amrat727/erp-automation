import { test, expect, rows } from '../_helpers/api-fixtures';

/*
 * Core > Resource - READ-ONLY copy of api-core-resources.spec.ts, safe for a company with real data (DMC).
 * Only GET calls. The write checks (QA Auto resources and mappings) stay in api-core-resources.spec.ts,
 * which must only run on a test company. Class 1 = Personnel, 2 = Asset.
 */
test.describe('Core API: Resources - reads', () => {
  test('types are Personnel (1) or Asset (2) and have a schema', async ({ api }) => {
    const types = rows(await (await api.get('/core/resource/types?page=1&pageSize=50')).json());
    expect(types.length).toBeGreaterThan(0);
    for (const t of types) expect([1, 2], t.name).toContain(t.resourceClass);
    expect((await api.get(`/core/resource/types/${types[0].id}/schema`)).status()).toBe(200);
  });

  test('the "active types" list only holds active types of the asked class', async ({ api }) => {
    for (const cls of [1, 2]) {
      const list = rows(await (await api.get(`/core/resource/types/active?resourceClass=${cls}`)).json());
      test.info().annotations.push({ type: 'note', description: `class ${cls}: ${list.length} active types` });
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

  test('every mapping points at resources that exist', async ({ api }) => {
    const maps = rows(await (await api.get('/core/resource/mappings?page=1&pageSize=200')).json());
    const ids = new Set(rows(await (await api.get('/core/resource?page=1&pageSize=1000')).json()).map((r: any) => r.id));
    const bad = maps.filter((m: any) => !ids.has(m.sourceResourceId) || !ids.has(m.targetResourceId)).map((m: any) => `${m.id}: ${m.sourceResourceId} -> ${m.targetResourceId}`);
    test.info().annotations.push({ type: 'note', description: `${maps.length} mappings, ${ids.size} resources` });
    expect(bad, 'mappings to a resource that is not in the list').toEqual([]);
  });

  test('unknown id gives 404 on resource, type, mapping', async ({ api }) => {
    for (const p of ['/core/resource/999999999', '/core/resource/types/999999999', '/core/resource/mappings/999999999']) expect((await api.get(p)).status(), p).toBe(404);
  });
});
