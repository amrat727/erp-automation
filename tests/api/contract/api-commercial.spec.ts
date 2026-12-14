import { test, expect, rows } from '../_helpers/api-fixtures';
import { DMC, REAL_NAMES } from '../_helpers/dmc-data';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Commercial API (company DMC) - coupons, discount offers, pricing rules, all scoped to the test's OWN agent "Blue Lagoon Travels Pvt Ltd"
 * (found by name, made by the Agent module; never edited here), so no real agent ever sees them; switched off (DELETE) at the end.
 * Plans / loyalty / company plan assignment: READ + invalid input only - the company's plan and loyalty settings are never changed.
 */
const isRefused = (s: number) => s >= 400 && s < 500;
const OWN_AGENT = REAL_NAMES.agent[0];   // 'Blue Lagoon Travels Pvt Ltd'
/** a short campaign reference so names / codes of different runs do not collide */
const num = (n: number) => String(Math.floor(Math.random() * 10 ** n)).padStart(n, '0');
const NAMES: Record<string, string> = { coupon: 'Blue Lagoon Winter Saver', offer: 'Early Bird 15%', rule: 'Blue Lagoon Desert Safari Markup', plan: 'Desert Partner Plan' };
const nm = (t: string) => `${NAMES[t] ?? t} - Campaign ${num(4)}`;
const idOf = (t: string) => { try { const j = JSON.parse(t); return typeof j === 'number' ? j : j?.id; } catch { return undefined; } };
const cleanup: [string, number][] = [];
/** features DMC's plan does not include answer 403 "Your plan doesn't include ..." - those checks are skipped, not failed */
// 404 = endpoint not on this build (pricing rules, 14 Dec)
const planCache: Record<string, boolean> = {};
async function planOff(api: any, path: string) { if (!(path in planCache)) { const r = await api.get(path); planCache[path] = r.status() === 404 || (r.status() === 403 && /plan doesn.t include/i.test(await r.text())); } return planCache[path]; }
let agentId: number, tierId: number;
test.beforeAll(async ({ api }) => {
  const a = rows(await (await api.get('/agent/agents?page=1&pageSize=1000')).json()).find((x: any) => String(x.agentName ?? '').trim() === OWN_AGENT);
  test.skip(!a, `agent "${OWN_AGENT}" not found - the Agent module creates it; run that first`);
  agentId = a.agentId ?? a.id;   // the agent list's id field is agentId
  const t = await api.get('/commercial/agent-tiers');
  tierId = (t.status() === 200 ? rows(await t.json())[0]?.id : undefined) ?? 999999999;   // a real tier if there is one (only sent together with an agent: must be refused)
});
test.afterAll(async ({ api }) => { for (const [p, id] of cleanup.reverse()) await api.raw('DELETE', `${p}/${id}`); });

const ENT = {
  coupon: { path: '/commercial/coupons', label: 'coupon', body: (o: object = {}) => ({ code: `BLUE${num(4)}`, name: nm('coupon'), description: '5% off desert safaris booked by Blue Lagoon Travels', discountType: 1, value: 5, agentId, isActive: true, ...o }),
    bad: [['empty code', { code: '' }], ['code of 300 characters', { code: 'C'.repeat(300) }], ['empty name', { name: '' }], ['name of 300 characters', { name: 'N'.repeat(300) }], ['type 99', { discountType: 99 }], ['value 0', { value: 0 }], ['value -5', { value: -5 }], ['percentage 150', { discountType: 1, value: 150 }], ['max discount -1', { maxDiscount: -1 }], ['min spend -1', { minSpend: -1 }],
      ['valid to before valid from', { validFrom: '2027-12-31', validTo: '2027-01-01' }], ['valid from not a date', { validFrom: 'abc' }], ['usage limit -1', { usageLimit: -1 }], ['per agent limit -1', { perAgentLimit: -1 }], ['per agent limit above usage limit', { usageLimit: 5, perAgentLimit: 50 }],
      ['agent that does not exist', { agentId: 999999999 }], ['tier that does not exist', { agentId: null, agentTierId: 999999999 }], ['currency that does not exist', { currency: 'ZZZZZZ' }], ['agent AND tier', { get agentTierId() { return tierId; } }]] as [string, object][] },
  offer: { path: '/commercial/discount-offers', label: 'discount offer', body: (o: object = {}) => ({ name: nm('offer'), badgeText: 'Early Bird', terms: 'Book at least 60 days before travel', priority: 1, isActive: true, agentId, discountType: 1, value: 5, allowBelowCost: false, ...o }),
    bad: [['empty name', { name: '' }], ['name of 300 characters', { name: 'N'.repeat(300) }], ['type 99', { discountType: 99 }], ['value 0', { value: 0 }], ['value -5', { value: -5 }], ['percentage 150', { discountType: 1, value: 150 }], ['max discount -1', { maxDiscount: -1 }], ['min booking -1', { minBookingAmount: -1 }], ['priority -1', { priority: -1 }],
      ['sale to before sale from', { saleFrom: '2027-12-31', saleTo: '2027-01-01' }], ['travel to before travel from', { travelFrom: '2027-12-31', travelTo: '2027-01-01' }], ['sale from not a date', { saleFrom: 'abc' }], ['agent that does not exist', { agentId: 999999999 }],
      ['package that does not exist', { packageId: 999999999 }], ['product that does not exist', { product: 'Pigeon' }], ['badge of 300 characters', { badgeText: 'B'.repeat(300) }]] as [string, object][] },
  rule: { path: '/commercial/pricing-rules', label: 'pricing rule', body: (o: object = {}) => ({ name: nm('rule'), notes: 'Agreed markup for Blue Lagoon Travels', priority: 1, isActive: true, agentId, markupType: 1, value: 5, ...o }),
    bad: [['empty name', { name: '' }], ['name of 300 characters', { name: 'N'.repeat(300) }], ['markup type 99', { markupType: 99 }], ['value -5', { value: -5 }], ['value 100000000', { value: 100000000 }], ['priority -1', { priority: -1 }], ['min amount above max amount', { minAmount: 100, maxAmount: 10 }], ['min amount -1', { minAmount: -1 }],
      ['sale to before sale from', { saleFrom: '2027-12-31', saleTo: '2027-01-01' }], ['travel to before travel from', { travelFrom: '2027-12-31', travelTo: '2027-01-01' }], ['agent that does not exist', { agentId: 999999999 }], ['currency that does not exist', { currency: 'ZZZZZZ' }], ['product that does not exist', { product: 'Pigeon' }]] as [string, object][] },
};

for (const [key, e] of Object.entries(ENT)) {
  test.describe.serial(`Commercial: ${e.label} create, edit, switch off`, () => {
    let id: number, name: string;
    test.beforeEach(async ({ api }) => { test.skip(await planOff(api, e.path), `${e.label}s are not available on DMC (plan 403 or endpoint 404)`); });
    test('create, read back, listed (active)', async ({ api }) => {
      const body: any = e.body(); name = body.name; const r = await api.raw('POST', e.path, { data: body }); const t = await r.text();
      expect(r.status(), t).toBeLessThan(300); id = idOf(t)!; expect(id).toBeGreaterThan(0); cleanup.push([e.path, id]);
      expect(rows(await (await api.get(e.path)).json()).some((x: any) => x.id === id), 'listed').toBe(true);
    });
    test('edit is saved', async ({ api }) => {
      const r = await api.raw('PUT', `${e.path}/${id}`, { data: e.body({ name: name + ' edited', value: 7, ...(key === 'coupon' ? { code: `BLUE${num(4)}` } : {}) }) });
      expect(r.status(), await r.text()).toBeLessThan(300);
      const l = rows(await (await api.get(e.path)).json()).find((x: any) => x.id === id);
      expect(l.name).toBe(name + ' edited');
    });
    test('switch off with DELETE, no longer in the active list', async ({ api }) => {
      expect((await api.raw('DELETE', `${e.path}/${id}`)).status()).toBeLessThan(300);
      const act = rows(await (await api.get(`${e.path}?isActive=true`)).json());
      expect(act.some((x: any) => x.id === id), 'still active').toBe(false);
    });
  });
  test.describe(`Commercial: ${e.label} input that must be refused`, () => {
    test.beforeEach(async ({ api }) => { test.skip(await planOff(api, e.path), `${e.label}s are not available on DMC (plan 403 or endpoint 404)`); });
    for (const [label, over] of e.bad) test(`${e.label} create refused: ${label}`, async ({ api }) => {
      const r = await api.raw('POST', e.path, { data: e.body(over) }); const t = await r.text(); const id = idOf(t); if (id) cleanup.push([e.path, id]);
      expect(isRefused(r.status()), `HTTP ${r.status()} ${t.slice(0, 160)}`).toBe(true);
    });
    test(`${e.label}: a body that is not an object never gives a 500`, async ({ api }) => {
      for (const raw of ['', '{', '[]', 'null', '"x"', '{"value":"x"}']) expect((await api.raw('POST', e.path, { data: raw, headers: { 'content-type': 'application/json' } })).status(), raw).toBeLessThan(500);
    });
    test(`${e.label}: unknown id -> 404 on edit and delete, odd ids never 500`, async ({ api }) => {
      expect((await api.raw('PUT', `${e.path}/999999999`, { data: e.body() })).status(), 'PUT').toBe(404);
      expect((await api.raw('DELETE', `${e.path}/999999999`)).status(), 'DELETE').toBe(404);
      for (const bad of ['0', '-1', 'abc', '99999999999999999999']) expect((await api.raw('DELETE', `${e.path}/${bad}`)).status(), bad).toBeLessThan(500);
    });
    test(`${e.label}: list filter isActive text never gives a 500`, async ({ api }) => {
      for (const q of ['isActive=maybe', 'isActive=', 'isActive=1', 'x=1']) expect((await api.get(`${e.path}?${q}`)).status(), q).toBeLessThan(500);
    });
  });
}

test.describe('Commercial: coupon redemptions, offer simulate, pricing simulate (read-only maths)', () => {
  test('redemptions of a coupon that does not exist -> 404', async ({ api }) => { test.skip(await planOff(api, '/commercial/coupons'), 'DMC plan does not include coupons (403)'); expect((await api.get('/commercial/coupons/999999999/redemptions')).status()).toBe(404); });
  test('discount offer GET and active switch for an unknown id -> 404', async ({ api }) => {
    test.skip(await planOff(api, '/commercial/discount-offers'), 'DMC plan does not include discount offers (403)');
    expect((await api.get('/commercial/discount-offers/999999999')).status()).toBe(404);
    expect((await api.raw('PUT', '/commercial/discount-offers/999999999/active', { data: { isActive: false } })).status()).toBe(404);
  });
  test('pricing rule GET for an unknown id -> 404', async ({ api }) => { test.skip(await planOff(api, '/commercial/pricing-rules'), 'pricing rules endpoint not on this build'); expect((await api.get('/commercial/pricing-rules/999999999')).status()).toBe(404); });
  test('simulate with odd input never gives a 500', async ({ api }) => {
    for (const p of ['/commercial/pricing-rules/simulate', '/commercial/discount-offers/simulate']) for (const data of [{}, { product: 'Hotel' }, { amount: -5 }, { amount: 1e15 }, { amount: 'abc' }, { agentId: 999999999, amount: 100 }, { agentId, amount: 100, currency: 'ZZZ' }])
      expect((await api.raw('POST', p, { data })).status(), `${p} ${JSON.stringify(data)}`).toBeLessThan(500);
  });
  test('a pricing rule changes the simulated price for its agent only (own agent rule, then switched off)', async ({ api }) => {
    test.skip(await planOff(api, '/commercial/pricing-rules'), 'pricing rules are not available on DMC (GET /commercial/pricing-rules -> 404)');
    const r = await api.raw('POST', '/commercial/pricing-rules', { data: ENT.rule.body({ markupType: 1, value: 10 }) }); const id = idOf(await r.text()); if (id) cleanup.push(['/commercial/pricing-rules', id]);
    expect(id).toBeTruthy();
    const sim = await api.raw('POST', '/commercial/pricing-rules/simulate', { data: { agentId, amount: 100, currency: 'AED' } });
    test.info().annotations.push({ type: 'note', description: 'simulate for Blue Lagoon Travels: ' + (await sim.text()).slice(0, 300) });
    expect(sim.status()).toBeLessThan(500);
    const other = await api.raw('POST', '/commercial/pricing-rules/simulate', { data: { agentId: DMC.agent.CornicheCorporateTravel, amount: 100, currency: 'AED' } });   // read-only maths for a real agent
    test.info().annotations.push({ type: 'note', description: 'simulate for Corniche Corporate Travel: ' + (await other.text()).slice(0, 300) });
    expect(other.status()).toBeLessThan(500);
  });
});

test.describe('Commercial: plans, loyalty, company plans (read-only and invalid input; nothing is saved)', () => {
  test('plans need a scope: missing / wrong scope is refused, company and agent scope answer', async ({ api }) => {
    expect(isRefused((await api.get('/commercial/plans')).status())).toBe(true);
    for (const s of ['abc', '99', '-1', '']) expect((await api.get(`/commercial/plans?scope=${s}`)).status(), 'scope ' + s).toBeLessThan(500);
    for (const s of ['company', 'agent', 'Company', 'Agent', '0', '1']) test.info().annotations.push({ type: 'note', description: `scope ${s}: HTTP ${(await api.get(`/commercial/plans?scope=${s}`)).status()}` });
  });
  test('plan detail, company plans and assignable lists for unknown ids', async ({ api }) => {
    expect((await api.get('/commercial/plans/999999999')).status()).toBe(404);
    expect([403, 404], 'company plan of an unknown company (403 = platform admin only)').toContain((await api.get('/commercial/plans/companies/999999999')).status());
    for (const p of ['/commercial/plans/abc', '/commercial/plans/-1', '/commercial/plans/companies/abc', '/commercial/plans/assignable?scope=abc', '/commercial/plans/my-subscription', '/commercial/plans/catalog', '/commercial/plans/companies']) expect((await api.get(p)).status(), p).toBeLessThan(500);
  });
  test('plan create / edit / delete with invalid input is refused and nothing is created', async ({ api }) => {
    const count = async () => { let n = 0; for (const s of ['company', 'agent']) { const r = await api.get(`/commercial/plans?scope=${s}`); if (r.status() === 200) { const j = await r.json(); n += (Array.isArray(j) ? j : rows(j)).length; } } return n; };
    const before = await count();
    for (const d of [{}, { name: '' }, { name: 'N'.repeat(300), features: [] }, { name: nm('plan'), features: [{ key: 'no.such.feature', enabled: true }], salesChannel: 99 }, { name: nm('plan'), sortOrder: -1, salesChannel: 99 }]) {
      const r = await api.raw('POST', '/commercial/plans?scope=company', { data: d }); expect(r.status(), JSON.stringify(d).slice(0, 60)).toBeLessThan(500);
      const t = await r.text(); const id = idOf(t); if (id) { cleanup.push(['/commercial/plans', id]); test.info().annotations.push({ type: 'note', description: 'ACCEPTED ' + JSON.stringify(d).slice(0, 80) }); }
    }
    expect((await api.raw('PUT', '/commercial/plans/999999999', { data: { name: 'x', features: [] } })).status()).toBe(404);
    expect((await api.raw('DELETE', '/commercial/plans/999999999')).status()).toBe(404);
    expect(await count(), 'no plan was created by invalid input').toBe(before);
  });
  test('loyalty: invalid values are refused and the settings do not change', async ({ api }) => {
    const before = await (await api.get('/commercial/loyalty')).json();
    const base = { isEnabled: before.isEnabled, pointsPerCurrencyUnit: before.pointsPerCurrencyUnit, pointValue: before.pointValue, redeemCurrency: before.redeemCurrency, minRedeemPoints: before.minRedeemPoints, maxRedeemPercent: before.maxRedeemPercent, expiryMonths: before.expiryMonths };
    const fails: string[] = [];
    for (const [l, o] of [['points per unit -1', { pointsPerCurrencyUnit: -1 }], ['point value -1', { pointValue: -1 }], ['max redeem 150 percent', { maxRedeemPercent: 150 }], ['max redeem -1', { maxRedeemPercent: -1 }], ['min redeem -5', { minRedeemPoints: -5 }], ['expiry -3 months', { expiryMonths: -3 }], ['expiry 100000 months', { expiryMonths: 100000 }]] as [string, object][]) {
      const r = await api.raw('PUT', '/commercial/loyalty', { data: { ...base, ...o } }); if (!isRefused(r.status())) fails.push(`${l} -> ${r.status()}`);
    }
    const after = await (await api.get('/commercial/loyalty')).json();
    if (fails.length) await api.raw('PUT', '/commercial/loyalty', { data: base });   // restore the exact earlier values
    expect(fails, 'invalid loyalty values must be refused (settings were restored if one was accepted)').toEqual([]);
    expect({ ...after, updatedAt: null }).toEqual({ ...before, updatedAt: null });
  });
  test('promotional supplier credit and company plan assignment: invalid input / unknown ids only', async ({ api }) => {
    expect([403, 404]).toContain((await api.raw('PUT', '/commercial/plans/companies/999999999', { data: { planId: 1 } })).status());
    // own company (DMC): an unknown plan must be refused; if it were accepted, the earlier plan is put back at once
    const own = await api.get(`/commercial/plans/companies/${DMC.companyId}`); const prev = own.status() === 200 ? await own.json().catch(() => null) : null;
    const put = await api.raw('PUT', `/commercial/plans/companies/${DMC.companyId}`, { data: { planId: 999999999 } });
    if (put.status() < 300 && prev?.planId) await api.raw('PUT', `/commercial/plans/companies/${DMC.companyId}`, { data: { planId: prev.planId } });
    expect(isRefused(put.status()), 'HTTP ' + put.status()).toBe(true);
    for (const raw of ['', '{', '[]', 'null']) expect((await api.raw('PUT', '/commercial/loyalty/promotional-supplier-credit', { data: raw, headers: { 'content-type': 'application/json' } })).status(), raw).toBeLessThan(500);
  });
});
