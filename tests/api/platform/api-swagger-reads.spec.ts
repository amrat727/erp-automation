import { test, expect } from '../_helpers/api-fixtures';
import { ALL_OPS, withBase } from '../_helpers/swagger-spec';

// Generated from the Swagger file: every GET that needs no id and no required filter must answer
// without a server error (never 5xx) and, when 200, with valid JSON. Read-only.
const SKIP = /logout|refresh|signout|negotiate|confirm|verify|activate|unsubscribe|callback|export|download|excel|pdf|print|\/ai\b/i;

const ops = ALL_OPS.filter(o => o.method === 'GET' && !o.hasPathParam && !o.requiredQuery.length && !SKIP.test(o.path) && o.tag !== 'Auth');
for (const o of ops) {
  test(`read ok: GET ${o.path} [${o.tag}]`, async ({ api }) => {
    const res = await api.get(withBase(o.path));
    expect(res.status(), `HTTP ${res.status()}`).toBeLessThan(500);
    if (res.status() === 200 && (res.headers()['content-type'] || '').includes('json')) {
      await expect(async () => JSON.parse(await res.text())).not.toThrow();
    }
  });
}
