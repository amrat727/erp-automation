import { test, expect } from '../../fixtures';
import { Page } from '@playwright/test';
import { blockWrites } from '../../pages/MasterListPage';

/*
 * SUPPLIER - what each field DOES (25 Nov 2026 brief: test the effect of every field end to end, both values, not only that it saves).
 * Accommodation AND non-accommodation (Activity = excursion, Transfer).  READ-ONLY: only search requests go through, every save is blocked.
 *
 * Source data (read from the ERP on 25 Nov 2026):
 *   supplier 9  "Desert Line Transfers" (Approved, Online No) - contracts 14 Private transfer, 15 Shared transfer, 16 Transfer (all Approved, AED)
 *   supplier 13 "Arabian Nights Tours"  (Approved)            - contracts 20, 21 Excursion (Approved)
 *   supplier 10 "Marina Bay Hotel"      (Approved, Online No) - hotel contract 17 (Approved)
 *   supplier 47 "B2b Service testing"   (Approved, Online No) - the user's example, Basic details edited (never saved)
 */
const AGENT = 'QA Auto B2B Agent';
const DAY = 864e5;
const inDays = (n: number) => new Date(Date.now() + n * DAY);
const SEARCH = /\/(hotel|activity|transfer)\/search/;

async function pickAgent(page: Page, tab: 'Hotel' | 'Activity' | 'Transfer') {
  await page.goto('/product-search');
  const heading = page.getByRole('heading', { name: 'Select an agent to continue' });
  await expect(heading.or(page.getByRole('button', { name: tab, exact: true }))).toBeVisible({ timeout: 90_000 });
  if (await heading.isVisible()) {
    await page.locator('main').getByRole('combobox').first().click();
    await page.keyboard.type(AGENT, { delay: 20 });
    await page.getByRole('option', { name: new RegExp(AGENT) }).first().click({ timeout: 30_000 });
    await page.getByRole('button', { name: 'Continue' }).last().click();
  }
  await page.getByRole('button', { name: tab, exact: true }).click({ timeout: 60_000 });
}

async function pickDate(page: Page, day: Date) {
  await page.getByPlaceholder('DD MMM YYYY').click();
  const ahead = (day.getFullYear() - new Date().getFullYear()) * 12 + day.getMonth() - new Date().getMonth();
  for (let i = 0; i < ahead; i++) await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('gridcell', { name: String(day.getDate()), exact: true }).first().click();
}

/** GET from the API with the logged-in token (read only) */
async function api(page: Page, path: string) {
  return page.evaluate(async p => {
    // 28 Nov build: API calls go through https://apiproxy.<…>.workers.dev/pilot/… (older builds: https://pilottest.runasp.net/…)
    const urls = [...performance.getEntriesByType('resource')].map(e => e.name);
    const proxy = urls.find(u => /apiproxy\./.test(u));
    const host = urls.find(u => /pilottest/.test(u));
    const base = proxy ? new URL(proxy).origin + '/pilot' : host ? host.slice(0, host.indexOf('/', host.indexOf('pilottest'))) : '';
    const tok = (sessionStorage.getItem('token') || '').replace(/^"|"$/g, '');
    const r = await fetch(base + p, { headers: { Authorization: 'Bearer ' + tok, Accept: 'application/json' } });
    return r.json();
  }, path);
}

type Rate = { supplierProductId: number | null; occupancyCode: string | null; costPrice: number; markupType: number; markupValue: number };
type Offer = { name: string; supplierProductId: number; rateBasis: string; units: number; cost: number; price: number; margin: number };
/** the contract rate row behind a transfer offer: same product, or the contract's only / adult row */
function rateFor(o: Offer, c: { rates: Rate[] }): Rate {
  const rows = c.rates || [];
  const r = rows.find(x => x.supplierProductId === o.supplierProductId) || rows.find(x => x.occupancyCode === 'ADT') || (rows.length === 1 ? rows[0] : undefined);
  expect(r, `${o.name}: a contract rate exists`).toBeTruthy();
  return r!;
}
/** expected cost: per vehicle = rate x vehicles; per person = adult rate x adults (+ child rate x children) */
function transferCost(o: Offer, c: { rates: Rate[] }, adults: number, children = 0) {
  if (o.rateBasis === 'PerUnit') return rateFor(o, c).costPrice * o.units;
  const chd = (c.rates || []).find(x => x.occupancyCode === 'CHD');
  return rateFor(o, c).costPrice * adults + (chd ? chd.costPrice * children : 0);
}

test.describe('Supplier field effects - Product Search (read-only)', () => {
  let blocked: string[];
  test.beforeEach(async ({ page }) => { blocked = await blockWrites(page, SEARCH); });
  test.afterEach(() => expect(blocked, 'nothing may be saved').toEqual([]));

  test('TC-EFF-01: Activity search (Dubai, 30 days ahead, 2 adults) shows the contracted excursions - the screen does not crash', async ({ page }) => {
    test.fail(true, 'KAN-192 (BUG-174): Product Search > Activity shows "This screen hit a problem"');
    const errors: string[] = [];
    page.on('pageerror', e => errors.push(e.message));
    await pickAgent(page, 'Activity');
    await page.getByPlaceholder('Enter destination').click(); await page.keyboard.type('Dubai', { delay: 50 });
    await page.getByRole('option', { name: /Dubai/ }).first().click({ timeout: 30_000 });
    await pickDate(page, inDays(30));
    const res = page.waitForResponse(r => /\/activity\/search/.test(r.url()));
    await page.getByRole('button', { name: 'Search Activities' }).click();
    const body = await (await res).json();
    const names: string[] = body.excursions.map((x: { name: string }) => x.name);
    console.log(`activity search returned ${names.length}: ${names.join(', ')}`);
    expect(names.length, 'the server returns contracted excursions').toBeGreaterThan(0);
    await page.waitForTimeout(5000);
    await expect(page.getByText('This screen hit a problem'), `screen crashed: ${errors[0] || ''}`).toHaveCount(0);
    await expect(page.locator('main').getByText(names[0], { exact: true }).first()).toBeVisible();
  });

  test('TC-EFF-02: Transfer search (Dubai, arrival) - every offer comes from an Approved, active supplier with an Approved, active contract', async ({ page }) => {
    await pickAgent(page, 'Transfer');
    await page.getByPlaceholder('Enter city').click(); await page.keyboard.type('Dubai', { delay: 50 });
    await page.getByRole('option', { name: /Dubai/ }).first().click({ timeout: 30_000 });
    await page.locator('main input:visible').nth(1).click(); await page.getByRole('option').first().click();
    await pickDate(page, inDays(30));
    const res = page.waitForResponse(r => /\/transfer\/search/.test(r.url()));
    await page.getByRole('button', { name: 'Search Transfers' }).click();
    const body = await (await res).json();
    expect(body.offers.length, 'transfer offers returned').toBeGreaterThan(0);
    for (const o of body.offers) {
      const s = await api(page, `/suppliers/${o.supplierId}`);
      const c = await api(page, `/suppliers/services/contracts/${o.contractId}`);
      console.log(`${o.name}: supplier ${s.name} status=${s.status} active=${s.isActive} | contract ${c.contractName} status=${c.status} active=${c.isActive} | price ${o.price} cost ${o.cost} margin ${o.margin}`);
      expect(s.status, `${s.name} is Approved (1)`).toBe(1);
      expect(s.isActive, `${s.name} is active`).toBe(true);
      expect(c.status, `contract ${c.contractName} is Approved (2)`).toBe(2);
      expect(c.isActive, `contract ${c.contractName} is active`).toBe(true);
      expect(o.price, `${o.name}: price = cost + margin`).toBeCloseTo(o.cost + o.margin, 2);
    }
    await expect(page.locator('main').getByText(/transfers? available/).first()).toBeVisible();
  });

  test('TC-EFF-03: Transfer price follows the contract rate - per person x passengers, per vehicle x vehicles', async ({ page }) => {
    await pickAgent(page, 'Transfer');
    await page.getByPlaceholder('Enter city').click(); await page.keyboard.type('Dubai', { delay: 50 });
    await page.getByRole('option', { name: /Dubai/ }).first().click({ timeout: 30_000 });
    await page.locator('main input:visible').nth(1).click(); await page.getByRole('option').first().click();
    await pickDate(page, inDays(30));
    const res = page.waitForResponse(r => /\/transfer\/search/.test(r.url()));
    await page.getByRole('button', { name: 'Search Transfers' }).click();
    const body = await (await res).json();
    for (const o of body.offers) {
      const c = await api(page, `/suppliers/services/contracts/${o.contractId}`);
      const want = transferCost(o, c, body.adults);
      console.log(`${o.name}: basis ${o.rateBasis} -> expected cost ${want}, shown cost ${o.cost}`);
      expect(o.cost, `${o.name}: cost from the contract`).toBeCloseTo(want, 2);
    }
  });

  test('TC-EFF-05: Transfer sell price ignores the contract markup (margin comes only from Agent Pricing rules; the test agent has none for transfers)', async ({ page }) => {
    // KAN-193 closed as designed (28 Nov 2026): markup stored on transfer contract rates is ignored by pricing;
    // the selling margin comes from Agent Pricing rules and QA Auto B2B Agent has no transfer rule -> sell = cost
    await pickAgent(page, 'Transfer');
    await page.getByPlaceholder('Enter city').click(); await page.keyboard.type('Dubai', { delay: 50 });
    await page.getByRole('option', { name: /Dubai/ }).first().click({ timeout: 30_000 });
    await page.locator('main input:visible').nth(1).click(); await page.getByRole('option').first().click();
    await pickDate(page, inDays(30));
    const res = page.waitForResponse(r => /\/transfer\/search/.test(r.url()));
    await page.getByRole('button', { name: 'Search Transfers' }).click();
    const body = await (await res).json();
    const wrong: string[] = [];
    for (const o of body.offers) {
      const c = await api(page, `/suppliers/services/contracts/${o.contractId}`);
      const rate = rateFor(o, c);
      const want = o.cost;
      console.log(`${o.name}: cost ${o.cost}, stored contract markup ${rate.markupValue}${rate.markupType === 1 ? '%' : ''} (ignored) -> expected sell ${want}, shown ${o.price} (margin ${o.margin})`);
      if (Math.abs(o.price - want) > 0.01) wrong.push(`${o.name}: sold ${o.price}, cost ${o.cost}`);
    }
    expect(wrong, 'transfers not sold at cost (no transfer markup rule for this agent)').toEqual([]);
  });

  test('TC-EFF-06: Activity (excursion) sell price = contract adult rate x adults (contract markup ignored; no excursion rule for the test agent)', async ({ page }) => {
    // KAN-194 closed as designed (28 Nov 2026): margin comes from Agent Pricing rules, not the excursion contract
    await pickAgent(page, 'Activity');
    await page.getByPlaceholder('Enter destination').click(); await page.keyboard.type('Dubai', { delay: 50 });
    await page.getByRole('option', { name: /Dubai/ }).first().click({ timeout: 30_000 });
    await pickDate(page, inDays(30));
    const res = page.waitForResponse(r => /\/activity\/search/.test(r.url()));
    await page.getByRole('button', { name: 'Search Activities' }).click();
    const body = await (await res).json();
    const adults = 2;
    // every approved excursion contract's rate rows (supplier product + option + ADT)
    const list = await api(page, '/suppliers/services/contracts?page=1&pageSize=200&active=true');
    const exc = (list.items || list).filter((c: { serviceTypeName: string; status: number }) => /Excursion/i.test(c.serviceTypeName) && c.status === 2);
    const rows: (Rate & { productSubServiceId: number | null; contract: string })[] = [];
    for (const c of exc) { const d = await api(page, `/suppliers/services/contracts/${c.id}`); for (const r of d.rates) rows.push({ ...r, contract: d.contractName }); }
    const wrong: string[] = [];
    for (const x of body.excursions) for (const r of x.rates) {
      const [, sp, sub] = String(r.rateKey).split('.').map(Number);       // rateKey PX.<product>.<option>.<...>
      const adt = rows.find(z => z.supplierProductId === sp && (z.productSubServiceId ?? 0) === sub && z.occupancyCode === 'ADT');
      if (!adt) { console.log(`${x.name} / ${r.modalityName}: no per-person contract row (key ${r.rateKey})`); continue; }
      const cost = adt.costPrice * adults;
      const want = cost;
      console.log(`${x.name} / ${r.modalityName}: contract "${adt.contract}" adult ${adt.costPrice} x ${adults} = ${cost}, stored markup ${adt.markupValue}% (ignored) -> expected ${want}, sold ${r.totalPrice}`);
      if (Math.abs(r.totalPrice - want) > 0.01) wrong.push(`${x.name} / ${r.modalityName}: sold ${r.totalPrice}, expected ${want}`);
    }
    expect(wrong, 'excursions not sold at the contract rate (no excursion markup rule for this agent)').toEqual([]);
  });

  test('TC-EFF-04: Online = No - the supplier must NOT be sold online (known: raised with the developers, B2B / B2C toggles to come)', async ({ page }) => {
    test.fail(true, 'Known issue (user, 25 Nov 2026): the Online switch has no effect yet - developers are adding separate B2B and B2C toggles');
    await pickAgent(page, 'Transfer');
    await page.getByPlaceholder('Enter city').click(); await page.keyboard.type('Dubai', { delay: 50 });
    await page.getByRole('option', { name: /Dubai/ }).first().click({ timeout: 30_000 });
    await page.locator('main input:visible').nth(1).click(); await page.getByRole('option').first().click();
    await pickDate(page, inDays(30));
    const res = page.waitForResponse(r => /\/transfer\/search/.test(r.url()));
    await page.getByRole('button', { name: 'Search Transfers' }).click();
    const body = await (await res).json();
    const offline: string[] = [];
    for (const id of [...new Set<number>(body.offers.map((o: { supplierId: number }) => o.supplierId))]) {
      const s = await api(page, `/suppliers/${id}`);
      if (s.isOnline === false) offline.push(s.name);
    }
    expect(offline, 'suppliers with Online = No offered in the search').toEqual([]);
  });
});

test.describe('Supplier field effects - Basic details edit (read-only, nothing is saved)', () => {
  let blocked: string[];
  test.beforeEach(async ({ page }) => {
    blocked = await blockWrites(page);
    await page.goto('/suppliers/47/overview');
    await page.locator('main').getByText(/^(Online|Sales channel)$/).first().waitFor({ timeout: 90_000 });
    await page.getByRole('button', { name: /^Edit$/ }).first().click();
  });
  const input = (page: Page, label: string) => page.locator('main').getByText(new RegExp(`^${label}$`)).first().locator('xpath=ancestor::*[.//input or .//textarea][1]').locator('input, textarea').first();

  test('TC-EFF-10: Part of a chain = Yes makes "Parent chain" required ("Parent chain is required")', async ({ page }) => {
    const sw = page.locator('main').getByText(/^Part of a chain$/).first().locator('xpath=ancestor::*[.//input[@type="checkbox"]][1]').locator('input[type=checkbox]').first();
    await sw.click({ force: true });
    await expect(page.locator('main').getByText(/^Parent chain/).first()).toBeVisible();
    await page.getByRole('button', { name: /^Save$/ }).first().click();
    await expect(page.getByText('Parent chain is required').first()).toBeVisible();
    expect(blocked, 'nothing is sent').toEqual([]);
  });

  test('TC-EFF-11: Website must start with http:// or https://, Email must be valid, Phone takes no letters', async ({ page }) => {
    await input(page, 'Website').fill('abc');
    await input(page, 'Email').fill('abc');
    await input(page, 'Phone').fill('abcdef');
    await page.getByRole('button', { name: /^Save$/ }).first().click();
    await expect(page.getByText('Start the address with http:// or https://.').first()).toBeVisible();
    await expect(page.getByText('Enter a valid email address.').first()).toBeVisible();
    await expect(input(page, 'Phone')).toHaveValue('');
    expect(blocked, 'nothing is sent').toEqual([]);
  });

  test('TC-EFF-12: Legal name and External code have a length limit (300 / 120 characters are not accepted as typed)', async ({ page }) => {
    test.fail(true, 'KAN-195 (BUG-177): Legal name / External code have no length limit');
    await input(page, 'Legal name').fill('x'.repeat(300));
    await input(page, 'External code').fill('x'.repeat(120));
    const legal = (await input(page, 'Legal name').inputValue()).length;
    const ext = (await input(page, 'External code').inputValue()).length;
    await page.getByRole('button', { name: /^Save$/ }).first().click();
    await page.waitForTimeout(2000);
    const msg = (await page.locator('main').innerText()).match(/[^.\n]*(characters|too long|at most|maximum)[^.\n]*/gi) || [];
    console.log(`Legal name kept ${legal}, External code kept ${ext}; messages: ${JSON.stringify(msg)}; sent: ${JSON.stringify(blocked)}`);
    expect(legal < 300 || msg.length > 0, 'Legal name is limited or a message is shown').toBe(true);
    expect(ext < 120 || msg.length > 0, 'External code is limited or a message is shown').toBe(true);
  });

  test('TC-EFF-13: Code, Country and City cannot be changed in edit mode', async ({ page }) => {
    await expect(page.getByPlaceholder('Assigned when saved')).toBeDisabled();
    await expect(page.getByPlaceholder('Search countries')).toBeDisabled();
    await expect(page.getByPlaceholder('Search cities')).toBeDisabled();
  });
});
