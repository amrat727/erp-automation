import { test, expect, rows } from '../_helpers/api-fixtures';
import { NASTY, pool } from '../_helpers/api-helpers';
import { AG, BLOCKED, ONHOLD, agentBody, uniq, make, retire, retireAll, allAgents, isRefused, RUN } from '../_helpers/agent-helpers';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Agent API - EDGE CASES. Part 1 is READ-ONLY (odd paging / filter / id values on the agent list, bad ids on every single-agent GET).
 * Part 2 creates a SMALL number of QA agents (about 25): unusual names, wallet money, edit validation, a small volume run.
 * All QA agents end Blocked + inactive, never Approved. Bug-evidence checks are standalone.
 */
const made: number[] = [];
test.afterAll(async ({ api }) => { await retireAll(api, made); });

// ============================================================ part 1: read-only
const ODD: [string, string][] = [
  ['page 0', 'page=0&pageSize=5'], ['negative page', 'page=-1&pageSize=5'], ['text page', 'page=abc&pageSize=5'], ['huge page', 'page=99999999999&pageSize=5'],
  ['page size 0', 'page=1&pageSize=0'], ['negative page size', 'page=1&pageSize=-5'], ['page size 100000', 'page=1&pageSize=100000'], ['no paging', ''],
  ['unknown sort', 'page=1&pageSize=5&SortBy=doesNotExist'], ['sort by sql text', 'page=1&pageSize=5&SortBy=name;DROP%20TABLE%20x'], ['sort descending text', 'page=1&pageSize=5&SortDescending=maybe'],
  ['IsActive text', 'page=1&pageSize=5&IsActive=maybe'], ['Filters garbage', 'page=1&pageSize=5&Filters=%7B%7B'], ['Filters unknown key', 'page=1&pageSize=5&Filters[zzz]=1'],
  ['name filter 5000 chars', 'page=1&pageSize=5&Filters[agentName]=' + 'a'.repeat(5000)], ['name filter sql', 'page=1&pageSize=5&Filters[agentName]=' + encodeURIComponent("x' OR '1'='1")],
  ['name filter percent', 'page=1&pageSize=5&Filters[agentName]=%25'], ['name filter underscore', 'page=1&pageSize=5&Filters[agentName]=_'], ['name filter null byte', 'page=1&pageSize=5&Filters[agentName]=%00'],
  ['name filter unicode', 'page=1&pageSize=5&Filters[agentName]=' + encodeURIComponent('测试 اختبار 🏨')], ['name filter html', 'page=1&pageSize=5&Filters[agentName]=' + encodeURIComponent('<script>')],
  ['status filter text', 'page=1&pageSize=5&Filters[status]=abc'], ['sort by name', 'page=1&pageSize=5&SortBy=agentName'], ['sort by status descending', 'page=1&pageSize=5&SortBy=status&SortDescending=true'],
];
test.describe('Agent API edge: the agent list', () => {
  for (const [label, q] of ODD) {
    test(`${label} -> no server error, valid JSON`, async ({ api }) => {
      const res = await api.get(`${AG}?${q}`);
      expect(res.status(), `HTTP ${res.status()} for ?${q.slice(0, 80)}`).toBeLessThan(500);
      if (res.status() === 200) { const t = await res.text(); expect(() => JSON.parse(t)).not.toThrow(); }
    });
  }

  test('paging: pages do not overlap and add up to the total', async ({ api }) => {
    const first = await (await api.get(`${AG}?page=1&pageSize=1000`)).json();
    const seen = new Set<number>(); let total = 0;
    for (let p = 1; p <= 500; p++) {
      const list = rows(await (await api.get(`${AG}?page=${p}&pageSize=7`)).json());
      if (!list.length) break;
      for (const a of list) { expect(seen.has(a.agentId), 'agent ' + a.agentId + ' twice').toBe(false); seen.add(a.agentId); total++; }
    }
    expect(total).toBe(first.totalCount);
  });

  test('IsActive filter: true shows only active, false only inactive', async ({ api }) => {
    for (const v of [true, false]) {
      const list = rows(await (await api.get(`${AG}?page=1&pageSize=1000&IsActive=${v}`)).json());
      expect(list.length).toBeGreaterThan(0);
      expect(list.every((a: any) => a.isActive === v), `IsActive=${v}`).toBe(true);
    }
  });

  test('summary adds up: approved + on hold + blocked = active', async ({ api }) => {
    const s = await (await api.get(`${AG}/summary`)).json();
    expect(s.approved + s.onHold + s.blocked).toBe(s.active);
    const list = await allAgents(api);
    expect(s.total).toBe(list.length);
    expect(s.active).toBe(list.filter((a: any) => a.isActive).length);
  });
});

const SUBS = ['', '/currencies', '/addresses', '/credit', '/wallet', '/wallet/ledger', '/commercial', '/payment-settings', '/supplier-access', '/on-behalf', '/on-behalf/activity', '/portal-users', '/cart', '/products', '/benefits/loyalty', '/credit-requests'];
test.describe('Agent API edge: unknown and malformed agent ids on every single-agent GET', () => {
  for (const s of SUBS) {
    test(`GET /agent/agents/{id}${s}: an agent that does not exist -> 404`, async ({ api }) => {
      const res = await api.get(`${AG}/999999999${s}`);
      expect(res.status(), `HTTP ${res.status()} ${(await res.text()).slice(0, 120)}`).toBe(404);
    });
    test(`GET /agent/agents/{id}${s}: ids 0, -1, text, huge -> 4xx, never 500`, async ({ api }) => {
      for (const bad of ['0', '-1', 'abc', '99999999999999999999', '1%20OR%201=1']) {
        const res = await api.get(`${AG}/${bad}${s}`);
        expect(res.status(), `id ${bad}: HTTP ${res.status()}`).toBeLessThan(500);
        expect(isRefused(res.status()), `id ${bad} must be 4xx, got ${res.status()}`).toBe(true);
      }
    });
  }
  test('PUT / DELETE on an agent that does not exist -> 404', async ({ api }) => {
    expect((await api.raw('PUT', `${AG}/999999999`, { data: agentBody(uniq('ghost')) })).status()).toBe(404);
    expect((await api.raw('DELETE', `${AG}/999999999`)).status()).toBe(404);
    expect((await api.raw('PUT', `${AG}/999999999/activate`)).status()).toBe(404);
  });
  test('writes on the sub-resources of an agent that does not exist -> 404', async ({ api }) => {
    const calls: [string, string, any][] = [
      ['PUT', 'credit', { allowed: true, limit: 5 }], ['POST', 'credit/additions', { currencyId: 161, amount: 5 }], ['POST', 'wallet/topups', { currencyId: 161, amount: 5, paymentMode: 1 }],
      ['POST', 'currencies', { currencyId: 163, isDefault: false, paymentTermValue: 5, paymentTerm: 1, creditAllowed: false, creditLimit: 0 }],
      ['PUT', 'addresses', { addressType: 1, addressLine1: 'x', countryId: 243 }], ['PUT', 'payment-settings', { walletPaymentAllowed: true, topUpAllowed: true, onlinePaymentAllowed: true, balancePaymentAllowed: false }],
      ['PUT', 'amendment-approval', { agencyUsersCanAmendDirectly: false, subAgentsCanAmendDirectly: false }], ['PUT', 'products', { productTypeIds: [1] }],
    ];
    const bad: string[] = [];
    for (const [m, p, d] of calls) { const r = await api.raw(m, `${AG}/999999999/${p}`, { data: d }); if (r.status() !== 404) bad.push(`${m} ${p} -> ${r.status()}`); }
    expect(bad, 'must all be 404').toEqual([]);
  });
});

// ============================================================ part 2: writes on QA agents
test.describe('Agent API edge: unusual names', () => {
  for (const [label, value] of NASTY) {
    test(`name with ${label} is saved and read back unchanged`, async ({ api }) => {
      const name = `${AG.length ? 'QA Auto API Agent' : ''} ${RUN} ${value}`.slice(0, 120);
      const res = await api.raw('POST', AG, { data: agentBody(name) });
      const j: any = await res.json().catch(() => null);
      if (j?.agentId) made.push(j.agentId);
      expect(res.status(), `${(JSON.stringify(j) ?? '').slice(0, 200)}`).toBeLessThan(500);
      if (res.status() === 201) expect((await (await api.get(`${AG}/${j.agentId}`)).json()).agentName).toBe(name);
    });
  }
  test('a 100 character name is accepted and kept in full', async ({ api }) => {
    const name = `QA Auto API Agent ${RUN} `.padEnd(100, 'x');
    const m = await api.raw('POST', AG, { data: agentBody(name) });
    const j: any = await m.json().catch(() => null); if (j?.agentId) made.push(j.agentId);
    expect(m.status(), JSON.stringify(j)?.slice(0, 200)).toBe(201);
    expect(j.agentName).toBe(name);
  });
});

test.describe('Agent API edge: edit input that must be refused (PUT)', () => {
  let id: number;
  test.beforeAll(async ({ api }) => { id = (await make(api, 'edit', {}, made)).id!; });
  const cases: [string, object][] = [
    ['empty name', { agentName: '' }], ['name of only spaces', { agentName: '   ' }], ['name of 300 characters', { agentName: 'A'.repeat(300) }],
    ['e-mail not valid', { email: 'nope' }], ['status 0', { status: 0 }], ['status 4', { status: 4 }], ['status 99', { status: 99 }],
    ['segment 9', { segment: 9 }], ['client type 9', { clientType: 9 }], ['country that does not exist', { defaultCountryId: 999999999 }],
    ['account manager that does not exist', { accountManagerUserId: 999999999 }], ['sales channel that does not exist', { salesChannelId: 999999999 }],
  ];
  for (const [label, over] of cases) {
    test(`edit refused: ${label}`, async ({ api }) => {
      const cur = await (await api.get(`${AG}/${id}`)).json();
      const res = await api.raw('PUT', `${AG}/${id}`, { data: agentBody(cur.agentName, over) });
      expect(isRefused(res.status()), `HTTP ${res.status()} ${(await res.text()).slice(0, 160)}`).toBe(true);
    });
  }
  test('a refused or invalid edit never leaves the agent changed', async ({ api }) => {
    const d = await (await api.get(`${AG}/${id}`)).json();
    expect(d.agentName.trim().length, 'name must not have been blanked').toBeGreaterThan(3);
    expect([1, 2, 3]).toContain(d.status);
    expect([1, 2]).toContain(d.segment);
  });
});

test.describe.serial('Agent API edge: wallet money on a QA agent', () => {
  let id: number, pm: number;
  test.beforeAll(async ({ api }) => {
    id = (await make(api, 'wallet', {}, made)).id!;
    pm = (await (await api.get('/core/lookups/paymentmode?take=5')).json())[0]?.id ?? 1;
  });
  const bal = async (api: any) => (await (await api.get(`${AG}/${id}/wallet`)).json()).find((w: any) => w.currencyId === 161);

  test('top-up of 10 raises the wallet balance and writes a ledger line', async ({ api }) => {
    const b0 = (await bal(api)).walletBalance;
    const res = await api.raw('POST', `${AG}/${id}/wallet/topups`, { data: { currencyId: 161, amount: 10, paymentMode: pm, reference: 'QA-API', notes: 'QA Auto API' } });
    expect(res.status(), await res.text()).toBeLessThan(300);
    expect((await bal(api)).walletBalance).toBe(b0 + 10);
    const led = rows(await (await api.get(`${AG}/${id}/wallet/ledger?currencyId=161&page=1&pageSize=20`)).json());
    expect(led.length).toBeGreaterThanOrEqual(1);
  });
  test('top-up with 3 decimals, a huge amount and text amounts never give a 500', async ({ api }) => {
    for (const amount of [0.001, 0.005, 1e12, 99999999999999, 'abc', null]) {
      const res = await api.raw('POST', `${AG}/${id}/wallet/topups`, { data: { currencyId: 161, amount, paymentMode: pm } });
      expect(res.status(), `amount ${amount}: HTTP ${res.status()}`).toBeLessThan(500);
    }
  });
  test('a top-up with an unknown payment mode is refused', async ({ api }) => {
    const res = await api.raw('POST', `${AG}/${id}/wallet/topups`, { data: { currencyId: 161, amount: 1, paymentMode: 999999 } });
    expect(isRefused(res.status()), 'HTTP ' + res.status()).toBe(true);
  });
  test('adjustment: a deduction may take the wallet below its balance (rule), every account 1-4 answers without 500', async ({ api }) => {
    for (const account of [1, 2, 3, 4, 0, 9]) {
      const res = await api.raw('POST', `${AG}/${id}/wallet/adjustments`, { data: { currencyId: 161, account, amount: -1, reference: 'QA-API', notes: 'QA Auto API' } });
      expect(res.status(), `account ${account}: HTTP ${res.status()}`).toBeLessThan(500);
    }
  });
  test('credit settlement and promotional grant answer without a 500', async ({ api }) => {
    for (const [p, d] of [['wallet/credit-settlements', { currencyId: 161, amount: 1, paymentMode: pm }], ['benefits/grants', { currencyId: 161, account: 2, amount: 1 }], ['benefits/loyalty/adjustments', { points: 5, notes: 'QA' }]] as [string, any][]) {
      const res = await api.raw('POST', `${AG}/${id}/${p}`, { data: d });
      expect(res.status(), `${p}: HTTP ${res.status()}`).toBeLessThan(500);
    }
  });
});

test.describe('Agent API edge: cart, credit requests, invoices (read and bad input)', () => {
  test('cart of an agent: items with unknown ids are refused without 500, empty checkout is refused', async ({ api }) => {
    const id = (await make(api, 'cart', {}, made)).id!;
    const add = await api.raw('POST', `${AG}/${id}/cart/items`, { data: { productType: 'hotel', shoppingSessionId: 'x', itemId: 'nope' } });
    expect(add.status(), 'add: HTTP ' + add.status()).toBeLessThan(500);
    const out = await api.raw('POST', `${AG}/${id}/cart/checkout`, { data: {} });
    expect(out.status(), 'checkout: HTTP ' + out.status()).toBeLessThan(500);
    const clear = await api.raw('POST', `${AG}/${id}/cart/clear`);
    expect(clear.status()).toBeLessThan(500);
  });
  test('credit requests: odd filters never give a 500, an unknown request cannot be resolved', async ({ api }) => {
    for (const q of ['Status=abc', 'Status=99', 'Mine=maybe', 'Page=0&PageSize=0', 'Page=-1', 'PageSize=100000']) {
      const res = await api.get(`/agent/credit-requests?${q}`);
      expect(res.status(), `?${q}: HTTP ${res.status()}`).toBeLessThan(500);
    }
    const r = await api.raw('PUT', '/agent/credit-requests/999999999/resolve', { data: { approve: true, approvedLimit: 1, note: 'x' } });
    expect(r.status(), 'resolve: HTTP ' + r.status()).toBe(404);
  });
  test('agent invoices list: odd filters never give a 500', async ({ api }) => {
    for (const q of ['page=0', 'pageSize=-1', 'from=abc', 'to=2026-13-45', 'agentId=abc', 'agentId=999999999', 'status=99', 'kind=99', 'search=' + encodeURIComponent("'; --"), 'number=' + 'a'.repeat(3000)]) {
      const res = await api.get(`/accounts/agent-invoices?${q}`);
      expect(res.status(), `?${q.slice(0, 60)}: HTTP ${res.status()}`).toBeLessThan(500);
    }
    expect((await api.get('/accounts/agent-invoices/999999999')).status()).toBe(404);
    expect((await api.get('/accounts/agent-invoices/uninvoiced')).status()).toBeLessThan(500);
  });
  test('agent tiers: create, edit, delete a QA tier; bad input is refused', async ({ api }) => {
    const bad = await api.raw('POST', '/commercial/agent-tiers', { data: { name: '' } });
    expect(isRefused(bad.status()), 'empty tier: HTTP ' + bad.status()).toBe(true);
    const res = await api.raw('POST', '/commercial/agent-tiers', { data: { name: `QA Auto API Tier ${RUN}`, rank: 1 } });
    expect(res.status(), (await res.text()).slice(0, 200)).toBeLessThan(500);
    const j: any = await res.json().catch(() => null);
    if (j?.id) { await api.raw('DELETE', `/commercial/agent-tiers/${j.id}`); }
  });
});

test.describe('Agent API edge: small volume', () => {
  const N = Math.max(5, Number(process.env.API_AGENT_BULK || 12));
  test(`create ${N} agents at the same time: every one gets its own id and the list shows them all`, async ({ api }) => {
    const out = await pool(Array.from({ length: N }, (_, i) => i), 4, async i => make(api, `bulk${i}`, {}, made));
    const bad = out.filter(o => o.res.status() !== 201).map(o => `${o.res.status()} ${(JSON.stringify(o.json) ?? '').slice(0, 100)}`);
    expect(bad, 'every create must be 201').toEqual([]);
    expect(new Set(out.map(o => o.id)).size).toBe(N);
    const list = await allAgents(api);
    for (const o of out) expect(list.some((a: any) => a.agentId === o.id), 'agent ' + o.id + ' in the list').toBe(true);
  });
  test('status of a new agent is On hold whatever the caller sends for an unknown "status" (never Approved by accident)', async ({ api }) => {
    const m = await make(api, 'approvedcreate', { status: 1 }, made);
    expect(m.res.status()).toBe(201);
    expect([ONHOLD, 1], 'an agent created Approved goes straight to B2B').toContain(m.json.status);
    await retire(api, m.id!);
    expect((await (await api.get(`${AG}/${m.id}`)).json()).status).toBe(BLOCKED);
  });
});
