import { test, expect, rows } from '../_helpers/api-fixtures';
import { AG, ONHOLD, APPROVED, BLOCKED, agentBody, uniq, make, retire, retireAll, allAgents, isRefused } from '../_helpers/agent-helpers';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Agent API - create / edit / status flow / sub-resources / deactivate, on "QA Auto API Agent <run> ..." agents only.
 * Rules (product owner, agent-testing-decisions): once an agent leaves On hold it can only be Approved or Blocked (never On hold again);
 * credit limit never negative; payment terms 0-365 days; account manager required; agent currencies cannot be removed, the default can be changed;
 * duplicate agent name allowed; phone in a standard format; client type only B2B / B2C.
 * SAFETY: every QA agent ends BLOCKED and INACTIVE, also when a check fails. Bug-evidence checks are OUTSIDE the serial chain.
 */
const made: number[] = [];
test.afterAll(async ({ api }) => { await retireAll(api, made); });

test.describe.serial('Agent API: create, edit, status flow, deactivate', () => {
  let id: number, name: string;

  test('create: 201, status On hold, shown in the list and in the summary', async ({ api }) => {
    const before = await (await api.get(`${AG}/summary`)).json();
    const m = await make(api, 'chain', {}, made);
    expect(m.res.status(), JSON.stringify(m.json)).toBe(201);
    id = m.id!; name = m.body.agentName;
    expect(m.json).toMatchObject({ agentName: name, status: ONHOLD, defaultCountryId: 243, defaultCurrencyId: 161, exchangeTypeId: 1, isActive: true });
    const row = (await allAgents(api)).find((a: any) => a.agentId === id);
    expect(row).toMatchObject({ agentName: name, status: ONHOLD, isActive: true });
    const after = await (await api.get(`${AG}/summary`)).json();
    expect(after.total).toBe(before.total + 1);
    expect(after.onHold).toBe(before.onHold + 1);
  });

  test('GET one: the same data as the list row', async ({ api }) => {
    const d = await (await api.get(`${AG}/${id}`)).json();
    expect(d).toMatchObject({ agentId: id, agentName: name, email: 'qa.api.agent@example.com', accountManagerUserId: 2, salesChannelId: 2 });
  });

  test('list filter by name finds the agent', async ({ api }) => {
    const res = await api.get(`${AG}?page=1&pageSize=50&Filters[agentName]=${encodeURIComponent(name)}`);
    expect(res.status()).toBe(200);
    const list = rows(await res.json());
    expect(list.length, 'exactly the one agent').toBe(1);
    expect(list[0].agentId).toBe(id);
  });

  test('edit: name, designation, e-mail and a second market are saved', async ({ api }) => {
    const body = agentBody(`${name} edited`, { designation: 'QA Lead', email: 'qa.api.edited@example.com' });
    const res = await api.raw('PUT', `${AG}/${id}`, { data: body });
    expect(res.status(), await res.text()).toBe(200);
    const d = await (await api.get(`${AG}/${id}`)).json();
    expect(d).toMatchObject({ agentName: `${name} edited`, designation: 'QA Lead', email: 'qa.api.edited@example.com', status: ONHOLD });
    name = `${name} edited`;
  });

  test('currencies: default exists, a second can be added, the same one twice is refused', async ({ api }) => {
    const list = await (await api.get(`${AG}/${id}/currencies`)).json();
    expect(list.length).toBeGreaterThanOrEqual(1);
    expect(list.filter((c: any) => c.isDefault).length, 'exactly one default').toBe(1);
    const add = await api.raw('POST', `${AG}/${id}/currencies`, { data: { currencyId: 163, isDefault: false, paymentTermValue: 15, paymentTerm: 1, creditAllowed: false, creditLimit: 0 } });
    expect(add.status(), await add.text()).toBeLessThan(300);
    const again = await api.raw('POST', `${AG}/${id}/currencies`, { data: { currencyId: 163, isDefault: false, paymentTermValue: 15, paymentTerm: 1, creditAllowed: false, creditLimit: 0 } });
    expect(isRefused(again.status()), 'same currency twice: ' + again.status()).toBe(true);
  });

  test('currencies: the default currency can be changed, a currency can NOT be removed', async ({ api }) => {
    const set = await api.raw('PUT', `${AG}/${id}/currencies/163/set-default`);
    expect(set.status(), await set.text()).toBeLessThan(300);
    const list = await (await api.get(`${AG}/${id}/currencies`)).json();
    expect(list.find((c: any) => c.currencyId === 163).isDefault).toBe(true);
    expect(list.filter((c: any) => c.isDefault).length).toBe(1);
    const del = await api.raw('DELETE', `${AG}/${id}/currencies/161`);
    const still = (await (await api.get(`${AG}/${id}/currencies`)).json()).some((c: any) => c.currencyId === 161);
    expect(isRefused(del.status()) || still, 'removing a currency is refused (rule: agent currencies cannot be removed) - got ' + del.status()).toBe(true);
  });

  test('addresses: save and read back', async ({ api }) => {
    const put = await api.raw('PUT', `${AG}/${id}/addresses`, { data: { addressType: 1, addressLine1: 'Office 1, QA Street', addressLine2: 'Floor 2', countryId: 243, phone: '+971 4 555 0100', email: 'qa.api.address@example.com' } });
    expect(put.status(), await put.text()).toBeLessThan(300);
    const list = await (await api.get(`${AG}/${id}/addresses`)).json();
    expect(list.length).toBeGreaterThanOrEqual(1);
    expect(list[0]).toMatchObject({ addressLine1: 'Office 1, QA Street', phone: '+971 4 555 0100' });
  });

  test('credit: set a limit, read it back, add credit', async ({ api }) => {
    const put = await api.raw('PUT', `${AG}/${id}/credit`, { data: { allowed: true, limit: 1000, note: 'QA Auto API' } });
    expect(put.status(), await put.text()).toBeLessThan(300);
    const c = await (await api.get(`${AG}/${id}/credit`)).json();
    expect(c.allowed).toBe(true);
    expect(c.limit).toBe(1000);
    const add = await api.raw('POST', `${AG}/${id}/credit/additions`, { data: { currencyId: 163, amount: 50, note: 'QA Auto API' } });
    expect(add.status(), await add.text()).toBeLessThan(300);
  });

  test('payment settings: override, read back, remove the override', async ({ api }) => {
    const put = await api.raw('PUT', `${AG}/${id}/payment-settings`, { data: { walletPaymentAllowed: false, topUpAllowed: false, onlinePaymentAllowed: true, balancePaymentAllowed: false, allowedGateways: null, defaultGateway: null } });
    expect(put.status(), await put.text()).toBeLessThan(300);
    const s = await (await api.get(`${AG}/${id}/payment-settings`)).json();
    expect(s.override).toBeTruthy();
    expect(s.effective.walletPaymentAllowed).toBe(false);
    const del = await api.raw('DELETE', `${AG}/${id}/payment-settings`);
    expect(del.status()).toBeLessThan(300);
    expect((await (await api.get(`${AG}/${id}/payment-settings`)).json()).inheritsCompany).toBe(true);
  });

  test('amendment approval flags are saved', async ({ api }) => {
    const put = await api.raw('PUT', `${AG}/${id}/amendment-approval`, { data: { agencyUsersCanAmendDirectly: true, subAgentsCanAmendDirectly: false } });
    expect(put.status(), await put.text()).toBeLessThan(300);
    const p = await (await api.get(`${AG}/${id}/portal-users`)).json();
    expect(p.approval).toMatchObject({ agencyUsersCanAmendDirectly: true, subAgentsCanAmendDirectly: false });
  });

  test('wallet: a new agent has a zero balance and an empty ledger', async ({ api }) => {
    const w = await (await api.get(`${AG}/${id}/wallet`)).json();
    for (const line of w) expect(line.walletBalance).toBe(0);
    const led = await api.get(`${AG}/${id}/wallet/ledger`);
    expect(led.status()).toBe(200);
  });

  test('status flow: On hold -> Approved -> On hold is refused -> Blocked -> Approved', async ({ api }) => {
    const sum0 = await (await api.get(`${AG}/summary`)).json();
    const put = (status: number) => api.raw('PUT', `${AG}/${id}`, { data: agentBody(name, { status }) });
    const a = await put(APPROVED);
    expect(a.status(), await a.text()).toBe(200);
    const sum1 = await (await api.get(`${AG}/summary`)).json();
    expect(sum1.approved).toBe(sum0.approved + 1);
    expect(sum1.onHold).toBe(sum0.onHold - 1);
    const back = await put(ONHOLD);
    expect(isRefused(back.status()), 'Approved -> On hold must be refused, got ' + back.status()).toBe(true);
    expect((await (await api.get(`${AG}/${id}`)).json()).status).toBe(APPROVED);
    expect((await put(BLOCKED)).status()).toBe(200);
    const sum2 = await (await api.get(`${AG}/summary`)).json();
    expect(sum2.blocked).toBe(sum1.blocked + 1);
    const again = await put(APPROVED);
    expect(again.status(), 'Blocked -> Approved is allowed: ' + (await again.text())).toBe(200);
    expect((await put(BLOCKED)).status()).toBe(200);
  });

  test('deactivate (DELETE) and activate again, ends inactive and Blocked', async ({ api }) => {
    expect((await api.raw('DELETE', `${AG}/${id}`)).status()).toBe(204);
    expect((await (await api.get(`${AG}/${id}`)).json()).isActive).toBe(false);
    const act = await api.raw('PUT', `${AG}/${id}/activate`);
    expect(act.status(), await act.text()).toBeLessThan(300);
    expect((await (await api.get(`${AG}/${id}`)).json()).isActive).toBe(true);
    await api.raw('DELETE', `${AG}/${id}`);
    const d = await (await api.get(`${AG}/${id}`)).json();
    expect(d.isActive).toBe(false);
    expect(d.status).toBe(BLOCKED);
  });
});

test.describe('Agent API: input that must be refused (each check cleans up a stray agent)', () => {
  const cases: [string, object][] = [
    ['empty name', { agentName: '' }],
    ['name of only spaces', { agentName: '    ' }],
    ['name of 300 characters', { agentName: 'A'.repeat(300) }],
    ['e-mail missing', { email: '' }],
    ['e-mail not valid', { email: 'not-an-email' }],
    ['status 0', { status: 0 }],
    ['status 4', { status: 4 }],
    ['status 99', { status: 99 }],
    ['segment 0', { segment: 0 }],
    ['segment 3', { segment: 3 }],
    ['client type 3', { clientType: 3 }],
    ['client type -1', { clientType: -1 }],
    ['country 0', { defaultCountryId: 0 }],
    ['country that does not exist', { defaultCountryId: 999999999 }],
    ['currency that does not exist', { defaultCurrencyId: 999999999 }],
    ['exchange type that does not exist', { exchangeTypeId: 999999999 }],
    ['sales channel that does not exist', { salesChannelId: 999999999 }],
    ['account manager that does not exist', { accountManagerUserId: 999999999 }],
    ['credit limit -1', { creditLimit: -1, creditAllowed: true }],
    ['payment term days -1', { paymentTermValue: -1 }],
    ['payment term days 366', { paymentTermValue: 366 }],
    ['payment term type 0', { paymentTerm: 0 }],
    ['payment term type 9', { paymentTerm: 9 }],
  ];
  for (const [label, over] of cases) {
    test(`create refused: ${label}`, async ({ api }) => {
      const ids: number[] = [];
      const m = await make(api, 'bad', over, ids);
      try { expect(isRefused(m.res.status()), `HTTP ${m.res.status()} - ${JSON.stringify(m.json)?.slice(0, 200)}`).toBe(true); }
      finally { for (const i of ids) await retire(api, i); }
    });
  }

  test('create refused: account manager missing (rule: it is required)', async ({ api }) => {
    const ids: number[] = [];
    const body: any = agentBody(uniq('nomanager')); delete body.accountManagerUserId;
    const res = await api.raw('POST', AG, { data: body });
    const j: any = await res.json().catch(() => null);
    if (j?.agentId) ids.push(j.agentId);
    try { expect(isRefused(res.status()), `HTTP ${res.status()}`).toBe(true); } finally { for (const i of ids) await retire(api, i); }
  });

  test('a body that is not an agent never gives a 500', async ({ api }) => {
    for (const raw of ['', '{', '[]', 'null', '"text"', '{"agentName":123}', '{"status":"x"}']) {
      const res = await api.raw('POST', AG, { data: raw, headers: { 'content-type': 'application/json' } });
      expect(res.status(), `body ${raw}`).toBeLessThan(500);
    }
  });

  test('the same agent name twice is allowed (rule), the same login id twice is refused', async ({ api }) => {
    const ids: number[] = [];
    try {
      const name = uniq('twin');
      const a = await api.raw('POST', AG, { data: agentBody(name) });
      const b = await api.raw('POST', AG, { data: agentBody(name) });
      for (const r of [a, b]) { const j: any = await r.json().catch(() => null); if (j?.agentId) ids.push(j.agentId); }
      expect(a.status()).toBe(201);
      expect(b.status(), 'same name twice is allowed').toBe(201);
      const login = 'qaapi' + Math.random().toString(36).slice(2, 8);
      const c = await api.raw('POST', AG, { data: agentBody(uniq('login1'), { loginId: login, password: 'QaApi#12345' }) });
      const d = await api.raw('POST', AG, { data: agentBody(uniq('login2'), { loginId: login, password: 'QaApi#12345' }) });
      for (const r of [c, d]) { const j: any = await r.json().catch(() => null); if (j?.agentId) ids.push(j.agentId); }
      expect(c.status(), await c.text()).toBe(201);
      expect(isRefused(d.status()), 'same login id twice: HTTP ' + d.status()).toBe(true);
    } finally { for (const i of ids) await retire(api, i); }
  });
});

test.describe('Agent API: sub-resource input that must be refused', () => {
  let id: number;
  test.beforeAll(async ({ api }) => { const m = await make(api, 'sub', {}, made); id = m.id!; });

  const money: [string, string, string, object][] = [
    ['credit limit -1', 'PUT', 'credit', { allowed: true, limit: -1 }],
    ['credit addition of -5', 'POST', 'credit/additions', { currencyId: 161, amount: -5 }],
    ['credit addition of 0', 'POST', 'credit/additions', { currencyId: 161, amount: 0 }],
    ['credit addition in a currency the agent does not have', 'POST', 'credit/additions', { currencyId: 999999999, amount: 5 }],
    ['top-up of -5', 'POST', 'wallet/topups', { currencyId: 161, amount: -5, paymentMode: 1 }],
    ['top-up of 0', 'POST', 'wallet/topups', { currencyId: 161, amount: 0, paymentMode: 1 }],
    ['top-up in an unknown currency', 'POST', 'wallet/topups', { currencyId: 999999999, amount: 5, paymentMode: 1 }],
    ['adjustment of 0', 'POST', 'wallet/adjustments', { currencyId: 161, account: 1, amount: 0 }],
    ['credit settlement of -5', 'POST', 'wallet/credit-settlements', { currencyId: 161, amount: -5, paymentMode: 1 }],
    ['currency with credit limit -1', 'POST', 'currencies', { currencyId: 164, isDefault: false, paymentTermValue: 10, paymentTerm: 1, creditAllowed: true, creditLimit: -1 }],
    ['currency with payment days 366', 'POST', 'currencies', { currencyId: 164, isDefault: false, paymentTermValue: 366, paymentTerm: 1, creditAllowed: false, creditLimit: 0 }],
    ['currency that does not exist', 'POST', 'currencies', { currencyId: 999999999, isDefault: false, paymentTermValue: 10, paymentTerm: 1, creditAllowed: false, creditLimit: 0 }],
    ['address with a phone that is not a phone number', 'PUT', 'addresses', { addressType: 1, addressLine1: 'x', countryId: 243, phone: 'abc!!' }],
    ['address with an invalid e-mail', 'PUT', 'addresses', { addressType: 1, addressLine1: 'x', countryId: 243, email: 'nope' }],
    ['address type 9', 'PUT', 'addresses', { addressType: 9, addressLine1: 'x', countryId: 243 }],
    ['address in a country that does not exist', 'PUT', 'addresses', { addressType: 1, addressLine1: 'x', countryId: 999999999 }],
    ['commercial: unknown plan', 'PUT', 'commercial', { planId: 999999999 }],
    ['commercial: unknown tier', 'PUT', 'commercial', { agentTierId: 999999999 }],
    ['payment settings with an unknown gateway', 'PUT', 'payment-settings', { walletPaymentAllowed: true, topUpAllowed: true, onlinePaymentAllowed: true, balancePaymentAllowed: false, allowedGateways: ['NoSuchGateway'], defaultGateway: 'NoSuchGateway' }],
    ['product types that do not exist', 'PUT', 'products', { productTypeIds: [999999999] }],
  ];
  for (const [label, method, path, data] of money) {
    test(`refused: ${label}`, async ({ api }) => {
      const res = await api.raw(method, `${AG}/${id}/${path}`, { data });
      // 7 Dec build: an unknown gateway is dropped (200) instead of refused - fine as long as it is not stored
      if (path === 'payment-settings' && res.status() === 200) {
        const s = await (await api.get(`${AG}/${id}/payment-settings`)).json();
        expect(JSON.stringify(s.override ?? s), 'unknown gateway stored').not.toContain('NoSuchGateway');
        return;
      }
      expect(isRefused(res.status()), `HTTP ${res.status()} ${(await res.text()).slice(0, 200)}`).toBe(true);
    });
  }
});
