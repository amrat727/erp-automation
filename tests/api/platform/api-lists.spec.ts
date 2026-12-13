import { test, expect, rows } from '../_helpers/api-fixtures';
import { LIST_ENDPOINTS, OBJECT_ENDPOINTS } from '../_helpers/endpoints';

// Read-only: every list / object endpoint answers 200 with JSON and the fields the screens need.

for (const ep of LIST_ENDPOINTS) {
  test.describe(`List: ${ep.name}`, () => {
    test(`GET ${ep.path} returns 200 JSON with rows`, async ({ api }) => {
      const res = await api.get(ep.path);
      expect(res.status()).toBe(200);
      expect(res.headers()['content-type']).toContain('json');
      const list = rows(await res.json());
      test.skip(!list.length, 'no rows in this company yet (DMC has no ' + ep.name + ') - field check needs one row');
      for (const k of ep.keys) expect(list[0], `field "${k}"`).toHaveProperty(k);
    });

    if (ep.paged) {
      test(`page size is respected`, async ({ api }) => {
        const list = rows(await (await api.get(ep.path.replace(/pageSize=\d+/, 'pageSize=3'))).json());
        expect(list.length).toBeLessThanOrEqual(3);
      });

      test(`a page far past the end is empty, not an error`, async ({ api }) => {
        const res = await api.get(ep.path.replace(/page=\d+/, 'page=99999'));
        expect(res.status()).toBe(200);
        expect(rows(await res.json())).toHaveLength(0);
      });

      test(`rows have unique ids`, async ({ api }) => {
        const list = rows(await (await api.get(ep.path.replace(/pageSize=\d+/, 'pageSize=100'))).json());
        const ids = list.map(r => r.id ?? r.agentId);
        expect(new Set(ids).size).toBe(ids.length);
      });
    }
  });
}

for (const ep of OBJECT_ENDPOINTS) {
  test(`Object: ${ep.name} (${ep.path})`, async ({ api }) => {
    const res = await api.get(ep.path);
    expect(res.status()).toBe(200);
    const body = await res.json();
    for (const k of ep.keys) expect(body, `field "${k}"`).toHaveProperty(k);
  });
}

test('the lookup lists are inside the "take" limit', async ({ api }) => {
  const list = rows(await (await api.get('/core/lookups/currencies?take=5')).json());
  expect(list.length).toBeLessThanOrEqual(5);
});
