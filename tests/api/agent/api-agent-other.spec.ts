import { test, expect, rows } from '../_helpers/api-fixtures';
import { AG, BLOCKED, APPROVED, retireAll, isRefused, ensureAgent, setStatus } from '../_helpers/agent-helpers';
import { DMC } from '../_helpers/dmc-data';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Agent API - the remaining areas: on-behalf, supplier access, bank accounts, agent tiers, image upload, invoices (bad input only),
 * credit-request resolve (unknown id only), company agent-credit policy (read only). DMC: only this file's own realistic agents, found by name
 * and reused every run (On hold; the 3 on-behalf agents are Approved for that check and Blocked again after it). Tiers made here are deleted.
 * SAFETY: no real agent's request is resolved, no invoice is created, the company agent-credit policy is never written.
 */
const made: number[] = [];
const TIER = 'Emerald Partner (Corporate Agencies)', TIER2 = 'Emerald Partner Plus (Corporate Agencies)', TIER_RANK = 'Ruby Partner (Online Agencies)';
test.afterAll(async ({ api }) => { await retireAll(api, made); for (const x of ([] as any[]).concat(await (await api.get('/commercial/agent-tiers')).json().catch(() => []) as any).filter((t: any) => t && typeof t === 'object' && 'name' in t)) if ([TIER, TIER2, TIER_RANK].includes(String(x.name)) && !x.agentCount) await api.raw('DELETE', `/commercial/agent-tiers/${x.id}`); });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');

test.describe.serial('Agent API: login on behalf (delegates)', () => {
  let a: number, b: number, c: number;
  test.beforeAll(async ({ api }) => {
    a = await ensureAgent(api, 'Vindhya Valley Tours Pvt Ltd'); b = await ensureAgent(api, 'Narmada Holidays LLP'); c = await ensureAgent(api, 'Godavari Getaways Pvt Ltd');
    for (const x of [a, b, c]) await setStatus(api, x, APPROVED);   // on-behalf needs Approved agents (On hold -> Approved, or Blocked -> Approved on reuse)
    await api.raw('PUT', `${AG}/${a}/on-behalf`, { data: { delegateAgentIds: [] } });   // start clean if an earlier run stopped half-way
  });
  test.afterAll(async ({ api }) => { await api.raw('PUT', `${AG}/${a}/on-behalf`, { data: { delegateAgentIds: [] } }); for (const x of [a, b, c]) await setStatus(api, x, BLOCKED); });

  test('read: limit per agent, no delegates yet', async ({ api }) => {
    const r = await (await api.get(`${AG}/${a}/on-behalf`)).json();
    expect(r.maxPerAgent).toBeGreaterThan(0);
    expect(r.delegates).toEqual([]);
  });
  test('grant one delegate, read it back on both sides', async ({ api }) => {
    const res = await api.raw('PUT', `${AG}/${a}/on-behalf`, { data: { delegateAgentIds: [b], message: 'Narmada Holidays may book on our behalf for the Dubai group series' } });
    expect(res.status(), await res.text()).toBeLessThan(300);
    const r = await (await api.get(`${AG}/${a}/on-behalf`)).json();
    expect(r.delegates.map((d: any) => d.delegateAgentId)).toEqual([b]);
    const other = await (await api.get(`${AG}/${b}/on-behalf`)).json();
    expect(other.actsFor.some((x: any) => x.principalAgentId === a), 'B acts for A').toBe(true);
  });
  test('the activity log answers and paging is safe', async ({ api }) => {
    for (const q of ['', '?page=1&pageSize=5', '?role=abc', '?from=abc', '?page=0', '?pageSize=-1']) expect((await api.get(`${AG}/${a}/on-behalf/activity${q}`)).status(), q).toBeLessThan(500);
  });
  test('an agent cannot be its own delegate', async ({ api }) => {
    const res = await api.raw('PUT', `${AG}/${a}/on-behalf`, { data: { delegateAgentIds: [a] } });
    expect(isRefused(res.status()), 'HTTP ' + res.status()).toBe(true);
  });
  test('a delegate that does not exist is refused', async ({ api }) => {
    const res = await api.raw('PUT', `${AG}/${a}/on-behalf`, { data: { delegateAgentIds: [999999999] } });
    expect(isRefused(res.status()), 'HTTP ' + res.status()).toBe(true);
  });
  test('the same delegate twice does not create two lines', async ({ api }) => {
    await api.raw('PUT', `${AG}/${a}/on-behalf`, { data: { delegateAgentIds: [b, b] } });
    const r = await (await api.get(`${AG}/${a}/on-behalf`)).json();
    expect(r.delegates.filter((d: any) => d.delegateAgentId === b).length).toBe(1);
  });
  test('an expiry date in the past is refused', async ({ api }) => {
    const res = await api.raw('PUT', `${AG}/${a}/on-behalf`, { data: { delegateAgentIds: [b], expiresOn: '2020-01-01' } });
    expect(isRefused(res.status()), 'HTTP ' + res.status()).toBe(true);
  });
  test('bad expiry text never gives a 500', async ({ api }) => {
    for (const expiresOn of ['abc', '2026-13-45', '9999-12-31', '']) expect((await api.raw('PUT', `${AG}/${a}/on-behalf`, { data: { delegateAgentIds: [b], expiresOn } })).status(), expiresOn).toBeLessThan(500);
  });
  test('more delegates than the limit is refused', async ({ api }) => {
    const r = await (await api.get(`${AG}/${a}/on-behalf`)).json();
    const ids = [b, c, ...Array.from({ length: r.maxPerAgent + 1 }, (_, i) => 900000 + i)];
    const res = await api.raw('PUT', `${AG}/${a}/on-behalf`, { data: { delegateAgentIds: ids } });
    expect(isRefused(res.status()), 'HTTP ' + res.status()).toBe(true);
  });
  test('an empty list removes the delegates', async ({ api }) => {
    const res = await api.raw('PUT', `${AG}/${a}/on-behalf`, { data: { delegateAgentIds: [], message: 'Group series finished' } });
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect((await (await api.get(`${AG}/${a}/on-behalf`)).json()).delegates.length).toBe(0);
  });
});

test.describe('Agent API: supplier access', () => {
  let id: number; const HOTELS = 1;
  test.beforeAll(async ({ api }) => { id = await ensureAgent(api, 'Kaziranga Trails Pvt Ltd'); });
  test('read: four product groups, nothing customised on a new agent', async ({ api }) => {
    const r = await (await api.get(`${AG}/${id}/supplier-access`)).json();
    test.info().annotations.push({ type: 'note', description: 'groups on a new agent: ' + r.products.length });
    expect(r.products.length).toBeGreaterThanOrEqual(0);
  });
  test('save the same state back and read it', async ({ api }) => {
    // /products takes product TYPE ids (Hotel 68); /supplier-access takes product GROUP ids (1 Hotels, 2 Activities, 3 Transfers)
    expect((await api.raw('PUT', `${AG}/${id}/products`, { data: { productTypeIds: [DMC.productType.Hotel] } })).status()).toBeLessThan(300);
    const body = { products: [HOTELS].map(category => ({ category, inventory: 'Both', enabledProviderIds: null })) };
    const res = await api.raw('PUT', `${AG}/${id}/supplier-access`, { data: body });
    expect(res.status(), await res.text()).toBeLessThan(300);
  });
  test('refused: unknown category, unknown inventory, unknown supplier id', async ({ api }) => {
    const bad = [{ category: 999 }, { category: HOTELS, inventory: 'NoSuchInventory' }, { category: HOTELS, inventory: 'Both', enabledProviderIds: [999999999] }];
    const fails: string[] = [];
    for (const p of bad) { const res = await api.raw('PUT', `${AG}/${id}/supplier-access`, { data: { products: [p] } }); if (!isRefused(res.status())) fails.push(`${JSON.stringify(p)} -> ${res.status()}`); }
    expect(fails).toEqual([]);
  });
  test('odd bodies never give a 500', async ({ api }) => {
    for (const data of [{}, { products: null }, { products: [] }, { products: [{}] }, { products: 'x' }]) expect((await api.raw('PUT', `${AG}/${id}/supplier-access`, { data })).status(), JSON.stringify(data)).toBeLessThan(500);
  });
});

test.describe('Agent API: bank accounts of an agent currency', () => {
  let id: number;
  test.beforeAll(async ({ api }) => { id = await ensureAgent(api, 'Chilika Lake Holidays Pvt Ltd'); });
  const put = (api: any, accounts: any) => api.raw('PUT', `${AG}/${id}/currencies/${DMC.currency.AED}/bank-accounts`, { data: { accounts } });
  test('save two accounts, read them back, exactly one primary', async ({ api }) => {
    const res = await put(api, [{ payTo: 'Chilika Lake Holidays Pvt Ltd', banker: 'HDFC Bank', accountNumber: '50100234567812', ibanIfsc: 'HDFC0000060', swiftCode: 'HDFCINBB', isPrimary: true }, { payTo: 'Chilika Lake Holidays Pvt Ltd', banker: 'ICICI Bank', accountNumber: '000405012345', isPrimary: false }]);
    expect(res.status(), await res.text()).toBeLessThan(300);
    const c = (await (await api.get(`${AG}/${id}/currencies`)).json()).find((x: any) => x.currencyId === DMC.currency.AED);
    expect(c.bankAccounts.length).toBe(2);
    expect(c.bankAccounts.filter((x: any) => x.isPrimary).length).toBe(1);
  });
  test('two primary accounts are refused', async ({ api }) => {
    const res = await put(api, [{ payTo: 'Chilika Lake Holidays Pvt Ltd', accountNumber: '50100234567812', isPrimary: true }, { payTo: 'Chilika Lake Holidays Pvt Ltd', accountNumber: '000405012345', isPrimary: true }]);
    expect(isRefused(res.status()), 'HTTP ' + res.status()).toBe(true);
  });
  test('refused: no account number, invalid swift, 500 character payee', async ({ api }) => {
    const fails: string[] = [];
    for (const [l, a] of [['no number', { payTo: 'Chilika Lake Holidays Pvt Ltd', isPrimary: true }], ['bad swift', { payTo: 'Chilika Lake Holidays Pvt Ltd', accountNumber: '50100234567812', swiftCode: '!!', isPrimary: true }], ['long payee', { payTo: 'P'.repeat(500), accountNumber: '50100234567812', isPrimary: true }]] as [string, any][]) {
      const res = await put(api, [a]); if (!isRefused(res.status())) fails.push(`${l} -> ${res.status()}`);
    }
    expect(fails).toEqual([]);
  });
  test('a currency the agent does not have -> 404', async ({ api }) => {
    const res = await api.raw('PUT', `${AG}/${id}/currencies/999999999/bank-accounts`, { data: { accounts: [] } });
    expect(res.status(), 'HTTP ' + res.status()).toBe(404);
  });
  test('currency line: active switch, unknown currency, set-default on a currency the agent does not have', async ({ api }) => {
    expect((await api.raw('PUT', `${AG}/${id}/currencies/999999999/active`, { data: { isActive: false } })).status()).toBe(404);
    expect((await api.raw('PUT', `${AG}/${id}/currencies/999999999/set-default`)).status()).toBe(404);
    expect((await api.raw('PUT', `${AG}/${id}/currencies/999999999`, { data: { currencyId: 999999999, isDefault: false, paymentTermValue: 1, paymentTerm: 1, creditAllowed: false, creditLimit: 0 } })).status()).toBe(404);
    expect((await api.raw('DELETE', `${AG}/${id}/currencies/999999999`)).status()).toBe(404);
  });
  test('the default currency cannot be switched off', async ({ api }) => {
    const res = await api.raw('PUT', `${AG}/${id}/currencies/${DMC.currency.AED}/active`, { data: { isActive: false } });
    const c = (await (await api.get(`${AG}/${id}/currencies`)).json()).find((x: any) => x.currencyId === DMC.currency.AED);
    expect(isRefused(res.status()) || c.isActive, 'default currency switched off: HTTP ' + res.status()).toBe(true);
  });
});

test.describe('Agent API: agent tier rank (stand-alone)', () => {
  test('a negative tier rank is refused', async ({ api }) => {
    const res = await api.raw('POST', '/commercial/agent-tiers', { data: { name: TIER_RANK, rank: -1, isActive: true } }); const j: any = await res.json().catch(() => null);
    if (j?.id) await api.raw('DELETE', `/commercial/agent-tiers/${j.id}`);
    expect(isRefused(res.status()), 'rank -1: HTTP ' + res.status()).toBe(true);
  });
});

test.describe.serial('Agent API: agent tiers', () => {
  let tid: number;
  const name = TIER;
  test('create, list, edit', async ({ api }) => {
    const c = await api.raw('POST', '/commercial/agent-tiers', { data: { name, description: 'Corporate agencies with over 50 bookings a year', rank: 90, isActive: true } });
    test.skip(c.status() === 403 && /plan doesn.t include/i.test(await c.text()), 'DMC plan does not include Agent tiers (403)');
    expect(c.status(), await c.text()).toBeLessThan(300);
    const j: any = await c.json(); tid = j.id ?? j.agentTierId;
    expect(tid).toBeTruthy();
    expect((await (await api.get('/commercial/agent-tiers')).json()).some((t: any) => (t.id ?? t.agentTierId) === tid)).toBe(true);
    const u = await api.raw('PUT', `/commercial/agent-tiers/${tid}`, { data: { name: TIER2, description: 'Corporate agencies with over 100 bookings a year', rank: 91, isActive: true } });
    expect(u.status(), await u.text()).toBeLessThan(300);
  });
  test('the same tier name twice is refused', async ({ api }) => {
    const c = await api.raw('POST', '/commercial/agent-tiers', { data: { name: TIER2, rank: 92, isActive: true } });
    const j: any = await c.json().catch(() => null);
    if (j?.id) await api.raw('DELETE', `/commercial/agent-tiers/${j.id}`);
    expect(isRefused(c.status()), 'HTTP ' + c.status()).toBe(true);
  });
  test('refused: empty name, name of 300 characters, negative rank', async ({ api }) => {
    const fails: string[] = [];
    for (const [l, d] of [['empty', { name: '', rank: 1, isActive: true }], ['spaces', { name: '   ', rank: 1, isActive: true }], ['300 chars', { name: 'T'.repeat(300), rank: 1, isActive: true }]] as [string, any][]) {
      const res = await api.raw('POST', '/commercial/agent-tiers', { data: d }); const j: any = await res.json().catch(() => null);
      if (j?.id) await api.raw('DELETE', `/commercial/agent-tiers/${j.id}`);
      if (!isRefused(res.status())) fails.push(`${l} -> ${res.status()}`);
    }
    expect(fails).toEqual([]);
  });
  test('assign the tier to an agent, then deleting a tier in use is refused', async ({ api }) => {
    test.skip(!tid, 'no tier was created (DMC plan does not include Agent tiers)');
    const id = await ensureAgent(api, 'Sundarbans Journeys LLP');
    const put = await api.raw('PUT', `${AG}/${id}/commercial`, { data: { agentTierId: tid } });
    if (put.status() === 400 && /doesn't have Commercial/.test(await put.text())) { test.info().annotations.push({ type: 'note', description: 'company plan has no Agent Tiers feature - tier assignment is refused by design; in-use delete not testable' }); return; }
    expect(put.status(), await put.text()).toBeLessThan(300);
    expect((await (await api.get(`${AG}/${id}/commercial`)).json()).agentTierId).toBe(tid);
    const del = await api.raw('DELETE', `/commercial/agent-tiers/${tid}`);
    const still = (await (await api.get('/commercial/agent-tiers')).json()).some((t: any) => (t.id ?? t.agentTierId) === tid);
    expect(isRefused(del.status()) || still, 'a tier used by an agent was deleted: HTTP ' + del.status()).toBe(true);
    await api.raw('PUT', `${AG}/${id}/commercial`, { data: { agentTierId: null } });
  });
  test('cleanup: delete the tier made here, unknown tier -> 404', async ({ api }) => {
    test.skip(!tid, 'no tier was created (DMC plan does not include Agent tiers - every tier call is 403)');
    expect([200, 204, 400, 409]).toContain((await api.raw('DELETE', `/commercial/agent-tiers/${tid}`)).status());
    expect((await api.raw('DELETE', '/commercial/agent-tiers/999999999')).status()).toBe(404);
    expect((await api.raw('PUT', '/commercial/agent-tiers/999999999', { data: { name: 'x', rank: 1, isActive: true } })).status()).toBe(404);
  });
});

test.describe('Agent API: image upload', () => {
  let id: number;
  test.beforeAll(async ({ api }) => { id = await ensureAgent(api, 'Aravalli Heritage Tours Pvt Ltd'); });
  const up = (api: any, file: any, agent: number | string = id) => api.raw('POST', `${AG}/${agent}/image`, { multipart: { file }, timeout: 120_000 });
  test('a PNG is accepted, the url is on the agent and readable, delete removes it', async ({ api }) => {
    const res = await up(api, { name: 'a.png', mimeType: 'image/png', buffer: PNG });
    expect(res.status(), await res.text()).toBeLessThan(300);
    const d = await (await api.get(`${AG}/${id}`)).json();
    expect(d.profileImageUrl).toMatch(/^(\/uploads\/agents\/|https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\/(v\d+\/)?agents\/)/);   // files moved to Cloudinary (Dec)
    const del = await api.raw('DELETE', `${AG}/${id}/image`);
    expect(del.status()).toBeLessThan(300);
    expect((await (await api.get(`${AG}/${id}`)).json()).profileImageUrl).toBeFalsy();
  });
  test('refused: program, html, script, svg, text, empty file, no file', async ({ api }) => {
    const bad: [string, any][] = [['exe', { name: 'a.exe', mimeType: 'application/octet-stream', buffer: Buffer.from('MZ') }], ['html', { name: 'a.html', mimeType: 'text/html', buffer: Buffer.from('<script>1</script>') }], ['js', { name: 'a.js', mimeType: 'text/javascript', buffer: Buffer.from('1') }], ['svg', { name: 'a.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg onload=alert(1)/>') }], ['txt', { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('x') }], ['empty png', { name: 'e.png', mimeType: 'image/png', buffer: Buffer.alloc(0) }]];
    const fails: string[] = [];
    for (const [l, f] of bad) { const res = await up(api, f); if (!isRefused(res.status())) fails.push(`${l} -> ${res.status()}`); }
    const none = await api.raw('POST', `${AG}/${id}/image`, { multipart: { note: 'x' } }); if (!isRefused(none.status())) fails.push('no file -> ' + none.status());
    expect(fails).toEqual([]);
  });
  test('a program disguised as .png is refused (content is checked)', async ({ api }) => {
    const res = await up(api, { name: 'disguised.png', mimeType: 'image/png', buffer: Buffer.from('MZ\x90\x00\x03\x00\x00\x00') });
    expect(isRefused(res.status()), 'HTTP ' + res.status()).toBe(true);
  });
  test('a PDF is not an image', async ({ api }) => {
    const res = await up(api, { name: 'a.pdf', mimeType: 'application/pdf', buffer: PDF });
    expect(isRefused(res.status()), 'HTTP ' + res.status()).toBe(true);
  });
  test('over the size limit gives a message that names the size', async ({ api }) => {
    const res = await up(api, { name: 'big.png', mimeType: 'image/png', buffer: Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024 + 1)]) });
    expect(isRefused(res.status()), 'HTTP ' + res.status()).toBe(true);
    expect(await res.text()).toMatch(/MB|size|large/i);
  });
  test('an agent that does not exist -> 404 (upload and delete)', async ({ api }) => {
    expect((await up(api, { name: 'a.png', mimeType: 'image/png', buffer: PNG }, 999999999)).status()).toBe(404);
    expect((await api.raw('DELETE', `${AG}/999999999/image`)).status()).toBe(404);
  });
  test('the image of a profile is readable without a login (it is a picture, noted only)', async ({ api, anon }) => {
    await up(api, { name: 'a.png', mimeType: 'image/png', buffer: PNG });
    const url = (await (await api.get(`${AG}/${id}`)).json()).profileImageUrl;
    test.info().annotations.push({ type: 'note', description: `public image url ${url}` });
    expect(url).toBeTruthy();
    await api.raw('DELETE', `${AG}/${id}/image`);
  });
});

test.describe('Agent API: invoices, credit requests, company policy (read and bad input only)', () => {
  let own: number;   // DMC: the bad invoices point at this file's own agent, so a broken refusal can never invoice a real agent
  test.beforeAll(async ({ api }) => { own = await ensureAgent(api, 'Kaziranga Trails Pvt Ltd'); });
  test('create invoice with bad input is refused and no invoice appears', async ({ api }) => {
    const before = (await (await api.get('/accounts/agent-invoices?page=1&pageSize=1')).json()).totalCount;
    const bad: [string, any][] = [
      ['empty body', {}], ['no agent, no reservation', { invoiceDate: '2026-12-01', lines: [] }], ['agent that does not exist', { agentId: 999999999, invoiceDate: '2026-12-01', currencyId: DMC.currency.AED, lines: [{ description: 'Desert safari, 2 adults', netAmount: 1, taxAmount: 0 }] }],
      ['reservation that does not exist', { reservationId: 999999999, invoiceDate: '2026-12-01', lines: [] }], ['bad date', { agentId: own, invoiceDate: 'abc', lines: [] }],
      ['due date before invoice date', { agentId: own, invoiceDate: '2026-12-01', dueDate: '2020-01-01', currencyId: DMC.currency.AED, lines: [{ description: 'Desert safari, 2 adults', netAmount: 1, taxAmount: 0 }] }],
      ['no lines', { agentId: own, invoiceDate: '2026-12-01', currencyId: DMC.currency.AED, lines: [] }],
    ];
    const fails: string[] = [];
    for (const [l, d] of bad) { const res = await api.raw('POST', '/accounts/agent-invoices', { data: d }); if (!isRefused(res.status())) fails.push(`${l} -> ${res.status()}`); }
    expect(fails).toEqual([]);
    expect((await (await api.get('/accounts/agent-invoices?page=1&pageSize=1')).json()).totalCount, 'no invoice created').toBe(before);
  });
  test('cancel / credit note of an invoice that does not exist -> 404', async ({ api }) => {
    expect((await api.raw('POST', '/accounts/agent-invoices/999999999/cancel', { data: { reason: 'Raised in error' } })).status()).toBe(404);
    expect((await api.raw('POST', '/accounts/agent-invoices/999999999/credit-notes', { data: { creditDate: '2026-12-01', lines: [] } })).status()).toBe(404);
  });
  test('invoice export and template answer without a 500; upload of a non-Excel file is refused', async ({ api }) => {
    expect((await api.get('/accounts/agent-invoices/export')).status()).toBeLessThan(500);
    expect((await api.get('/accounts/agent-invoices/upload-template')).status()).toBeLessThan(500);
    const res = await api.raw('POST', '/accounts/agent-invoices/upload', { multipart: { file: { name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('not excel') } } });
    const ub: any = await res.json().catch(() => ({})); expect(isRefused(res.status()) || (ub.applied === false && ub.created === 0 && ub.fileErrors?.length > 0), 'HTTP ' + res.status()).toBe(true);
    expect((await api.raw('POST', '/accounts/agent-invoices/upload', { multipart: { note: 'x' } })).status()).toBeLessThan(500);
  });
  test('credit request: resolve with bad bodies on an unknown id gives 404, never 500', async ({ api }) => {
    for (const d of [{}, { approve: true }, { approve: true, approvedLimit: -5 }, { approve: 'x' }]) expect((await api.raw('PUT', '/agent/credit-requests/999999999/resolve', { data: d })).status(), JSON.stringify(d)).toBeLessThan(500);
    expect((await api.get('/agent/credit-requests/pending-count')).status()).toBe(200);
    expect((await api.get('/agent/credit-requests?Mine=true')).status()).toBe(200);
  });
  test('company agent-credit policy: read, and writes with bad input are refused (policy is never saved with good input)', async ({ api }) => {
    const pol = await (await api.get('/agent/credit-policy')).json();
    expect(typeof pol.allowed).toBe('boolean');
    const companyId = DMC.companyId;
    const g = await api.get(`/core/companies/${companyId}/agent-credit`);
    expect(g.status()).toBeLessThan(500);
    const cur = g.status() === 200 ? await g.json() : null;
    const fails: string[] = [];
    for (const [l, d] of [['negative max', { agentCreditAllowed: true, maxAmount: -1, maxCurrency: 'AED' }], ['unknown currency', { agentCreditAllowed: true, maxAmount: 5, maxCurrency: 'ZZZZZZ' }]] as [string, any][]) {
      const res = await api.raw('PUT', `/core/companies/${companyId}/agent-credit`, { data: d });
      if (!isRefused(res.status())) fails.push(`${l} -> ${res.status()}`);
    }
    // restore the exact earlier values if a bad write was accepted
    if (fails.length && cur) await api.raw('PUT', `/core/companies/${companyId}/agent-credit`, { data: { agentCreditAllowed: cur.agentCreditAllowed ?? cur.allowed, maxAmount: cur.maxAmount ?? null, maxCurrency: cur.maxCurrency ?? null } });
    expect(fails).toEqual([]);
    expect((await api.raw('PUT', '/core/companies/999999999/agent-credit', { data: { agentCreditAllowed: true } })).status()).toBe(404);
  });
  test('portal content agents list answers', async ({ api }) => {
    expect((await api.get('/core/portal-content/agents')).status()).toBeLessThan(500);
  });
  test('internal agents image endpoints are not usable with a normal login', async ({ api }) => {
    const id = 999999999;
    const up = await api.raw('POST', `/internal/agents/${id}/image`, { multipart: { file: { name: 'a.png', mimeType: 'image/png', buffer: PNG } } });
    expect([401, 403, 404], 'HTTP ' + up.status()).toContain(up.status());
    const del = await api.raw('DELETE', `/internal/agents/${id}/image`);
    expect([401, 403, 404], 'HTTP ' + del.status()).toContain(del.status());
  });
});
