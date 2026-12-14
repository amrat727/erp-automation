import { test, expect } from '../_helpers/api-fixtures';
import { ALL_OPS, OPEN_TAGS, withBase, fillPath } from '../_helpers/swagger-spec';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

// Generated from the Swagger file: EVERY secured operation must refuse a caller with no token (401/403).
// Path ids are 0 (or the all-zero GUID) and bodies are empty, so even if an endpoint were open nothing real can be changed.
// Tags that are public on purpose (login, public leads, internal machine calls, search) are skipped - see OPEN_TAGS.

const ops = ALL_OPS.filter(o => !OPEN_TAGS.test(o.tag));
for (const o of ops) {
  test(`no token refused: ${o.method} ${o.path} [${o.tag}]`, async ({ anon }) => {
    const url = withBase(fillPath(o)) + (o.requiredQuery.length ? '?' + o.requiredQuery.map(q => `${q}=0`).join('&') : '');
    const res = o.method === 'GET' ? await anon.get(url) : await anon.send(o.method, url, o.multipart ? { multipart: { x: '1' } } : {});
    // 404 / 405: the endpoint is in the 8 Dec swagger file but no longer on the server (e.g. pricing rules, 14 Dec) - not open, noted
    if ([404, 405].includes(res.status())) test.info().annotations.push({ type: 'note', description: `endpoint gone: HTTP ${res.status()}` });
    expect([401, 403, 404, 405], `HTTP ${res.status()} without a token`).toContain(res.status());
  });
}
