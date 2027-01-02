import { test, expect } from '../../fixtures';
import { Page, Locator } from '@playwright/test';
import { blockWrites } from '../../pages/MasterListPage';
import { visible, openDialog } from '../../pages/FormHelpers';

/*
 * RESERVATION MODULE (menu "Reservation" -> /reservations) on company DMC - screens of the 2 Jan 2027 build:
 *   list: quick filters, filters inside the column headers (they open on hover), Columns menu; Add Reservation form;
 *   reservation 000828 (Sharma family, 18-23 Apr 2027: hotel + 3 activities, invoiced, part paid): header, Summary,
 *   Itinerary, Travellers, Pricing, Accounting (Agent / Suppliers / Transactions), Audit History, Documents, Data Retention;
 *   reservation 000978 (date change, request and cancellation from the agent portal): Amendments.
 * The amounts are compared with each other (header = pricing = accounting), so only the facts in RES are fixed.
 * Since this build the accessible name of quick filters and reservation tabs is their (i) text: find them by what is written on them.
 * SAFETY: every save is BLOCKED - nothing can change.
 */
const RES = {
  ref: '000828', path: '/reservations/828', name: 'Sharma family - Dubai 5 nights, 18-23 Apr 2027', agent: 'Arabian Gulf Holidays LLC',
  total: 8356.68, products: 4, travellers: 4, lead: 'Rajesh Sharma', invoice: 'INV-2026-00035',
};
const AMENDED = { ref: '000978', path: '/reservations/978' };
const BLOCKED_AGENT = 'Shree Balaji Travels Pvt Ltd, Kochi';          // AG id 842, Blocked + inactive

const money = (s: string) => Number(s.replace(/[^\d.-]/g, ''));
const round2 = (n: number) => Math.round(n * 100) / 100;
const fmt = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** one space between words; the invisible joiners inside "AED 8,356.68" are dropped */
const clean = (s: string) => s.replace(/[\u200b\u2060]/g, '').replace(/\s+/g, ' ').trim();
const sum = (a: number[]) => round2(a.reduce((x, y) => x + y, 0));

class ReservationModule {
  constructor(readonly page: Page) {}
  get rows() { return this.page.locator('main tbody tr:visible'); }
  get range() { return this.page.getByText(/^\d+–\d+ of \d+$/); }
  button(text: string) { return this.page.locator('main button:visible').filter({ hasText: new RegExp('^' + text) }).first(); }
  th(name: string) { return this.page.locator('main thead th').filter({ hasText: new RegExp('^' + name) }).first(); }
  async total() { return Number((await this.range.innerText()).split(' of ')[1]); }
  /** the filter inside a column header shows when the mouse is over the header */
  async headerCombo(name: string) { await this.th(name).hover(); return this.th(name).locator('[role=combobox]').first(); }
  async search(column: 'Ref' | 'Name', value: string) {
    // a filter kept from an earlier visit shows as a chip with "Clear <column> filter" instead of the search box
    const chip = this.page.getByRole('button', { name: `Clear ${column} filter` }).first();
    if (await chip.isVisible().catch(() => false)) { await chip.click(); await this.page.waitForTimeout(1500); }
    await this.th(column).hover();
    await this.page.getByPlaceholder(`Search ${column.toLowerCase()}`).fill(value);
  }
  async open() {
    await this.page.goto('/reservations');
    await expect(this.page.getByRole('heading', { name: 'Reservations', exact: true })).toBeVisible({ timeout: 90_000 });
    await expect(this.rows.first()).toBeVisible({ timeout: 90_000 });
    await this.page.waitForTimeout(1500);
  }
  async options(combo: Locator) {
    await combo.click();
    await expect(this.page.getByRole('option').first()).toBeVisible();
    const o = (await this.page.getByRole('option').allInnerTexts()).map(clean);
    await this.page.keyboard.press('Escape');
    return o;
  }
  /** cells of every visible row: [Ref, Name, Status, Products, Arrival, Agent, Share] */
  async cells() { return this.rows.evaluateAll(rs => rs.map(x => Array.from(x.querySelectorAll('td')).map(td => (td as HTMLElement).innerText.trim()))); }
}

test.describe('Reservation - list', () => {
  let r: ReservationModule;
  let blocked: string[];
  test.beforeEach(async ({ page }) => { blocked = await blockWrites(page); r = new ReservationModule(page); await r.open(); });
  test.afterEach(() => expect(blocked, 'nothing may be saved').toEqual([]));

  test('TC-RES-01: Opens from the menu "Reservation"; quick filters, Amendment Requests, Add Reservation, Audit History, Columns @smoke', async ({ page }) => {
    await page.goto('/dashboard');
    await page.locator('nav').getByText('Reservation', { exact: true }).first().click({ timeout: 30_000 });
    await expect(page).toHaveURL(/\/reservations$/);
    for (const b of ['All', 'Arriving Today', 'Arriving in 7 Days', 'Travelling Now', 'Closed', 'Agent Portal', 'Storefront', 'Amendment Requests', 'Add Reservation', 'Audit History', 'Columns'])
      await expect(r.button(b), b).toBeVisible({ timeout: 30_000 });
  });

  test('TC-RES-02: Columns Ref, Name, Status, Products, Arrival, Agent; the Columns menu also offers Departure, Type, Currency', async ({ page }) => {
    const shown = (await page.locator('main thead th').evaluateAll(ths => ths.map(th => (th.querySelector('span[role=button]') as HTMLElement | null)?.innerText ?? (th as HTMLElement).innerText))).map(clean).filter(Boolean);
    expect(shown).toEqual(['Ref', 'Name', 'Status', 'Products', 'Arrival', 'Agent']);
    await r.button('Columns').click();
    const menu = page.locator('.MuiPopover-paper:visible, .MuiMenu-paper:visible').last();
    await expect(menu).toContainText('Show All');
    expect(clean(await menu.innerText())).toBe('Show All Ref Name Status Products Arrival Departure Agent Type Currency');
    await page.keyboard.press('Escape');
  });

  test('TC-RES-03: Quick filters - Arriving Today / Arriving in 7 Days / Travelling Now show only reservations whose dates fit, never cancelled or failed ones; All shows everything', async ({ page }) => {
    // the Departure column is hidden, so the dates come from the list answer of the server
    let last: any[] = [];
    page.on('response', async res => {
      if (res.request().method() === 'GET' && /\/reservations\?/.test(res.url()) && res.ok()) { const j = await res.json().catch(() => null); const a = j?.items ?? j?.data ?? j; if (Array.isArray(a)) last = a; }
    });
    const day = (s: string) => { const d = new Date(s.slice(0, 10) + 'T00:00:00'); return d.getTime(); };
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const t0 = today.getTime(), in6 = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 6).getTime();
    const all = await r.total();
    const cases: [string, (a: number, d: number) => boolean][] = [
      ['Arriving Today', a => a === t0],
      ['Arriving in 7 Days', a => a >= t0 && a <= in6],
      ['Travelling Now', (a, d) => a <= t0 && d >= t0],
    ];
    const counts: Record<string, number> = {};
    for (const [f, keep] of cases) {
      await r.button(f).click();
      await expect(async () => expect(await r.total()).toBeLessThan(all)).toPass({ timeout: 20_000 });
      await page.waitForTimeout(1500);
      counts[f] = await r.total();
      const refs = (await r.cells()).filter(c => c.length > 3);
      console.log(`${f}: ${counts[f]} -> ${last.map(x => `${x.ref} ${x.arrivalDate?.slice(0, 10)}..${x.departureDate?.slice(0, 10)} ${x.status?.name}`).join(' | ')}`);
      expect(refs.length, `${f}: rows on the page`).toBe(Math.min(counts[f], 10));
      for (const c of refs) {
        const x = last.find(y => c[0].includes(y.ref));
        expect(x, `${f}: ${c[0]} is in the server answer`).toBeTruthy();
        expect(keep(day(x.arrivalDate), day(x.departureDate)), `${f}: ${c[0]} arrives ${x.arrivalDate}, departs ${x.departureDate}`).toBe(true);
        expect(c[2], `${f}: ${c[0]} status`).not.toMatch(/Cancelled|Failed/);
      }
    }
    expect(counts['Arriving Today'], 'arriving today is part of arriving in 7 days').toBeLessThanOrEqual(counts['Arriving in 7 Days']);
    await r.button('All').click();
    await expect(async () => expect(await r.total()).toBe(all)).toPass({ timeout: 20_000 });
  });

  test('TC-RES-04: Status filter offers All / Pending / On Request / Held / Confirmed / Cancelled; Agent filter offers the agents', async () => {
    expect(await r.options(await r.headerCombo('Status'))).toEqual(['All', 'Pending', 'On Request', 'Held', 'Confirmed', 'Cancelled']);
    expect(await r.options(await r.headerCombo('Agent'))).toContain('Sahil Chauhan');
  });

  test('TC-RES-05: Status "Confirmed" shows only confirmed reservations', async () => {
    await (await r.headerCombo('Status')).click();
    await r.page.getByRole('option', { name: 'Confirmed', exact: true }).click();
    await r.page.keyboard.press('Escape');
    await expect(async () => {
      const st = (await r.rows.locator('td:nth-child(3)').allInnerTexts()).map(clean);
      expect(st.length).toBeGreaterThan(0);
      expect(new Set(st)).toEqual(new Set(['Confirmed']));
    }).toPass({ timeout: 20_000 });
  });

  test('TC-RES-06: Search by Ref and by Name; no match gives 0–0 of 0', async () => {
    await r.search('Ref', RES.ref);
    await expect(r.rows).toHaveCount(1, { timeout: 20_000 });
    await expect(r.rows.first()).toContainText(RES.ref);
    expect((await r.cells())[0][1]).toBe(RES.name);
    await r.search('Ref', '');
    await r.search('Name', 'Sharma family');
    await expect(r.rows.filter({ hasText: RES.ref })).toBeVisible({ timeout: 20_000 });
    await expect(async () => { for (const c of await r.cells()) expect(c[1].toLowerCase(), 'every row matches the name').toContain('sharma family'); }).toPass({ timeout: 20_000 });
    await r.search('Name', 'zzzqqq');
    await expect(r.range).toHaveText('0–0 of 0', { timeout: 20_000 });
  });

  test('TC-RES-07: A row opens its reservation and can be shared; the list offers no Delete', async ({ page }) => {
    await r.search('Ref', RES.ref);
    await expect(r.rows).toHaveCount(1, { timeout: 20_000 });
    await expect(r.rows.first().getByRole('button', { name: 'Share' })).toBeVisible();
    await expect(page.locator('main').getByRole('button', { name: /delete/i })).toHaveCount(0);
    await r.rows.first().locator('td').nth(1).click();
    await expect(page).toHaveURL(new RegExp(RES.path + '$'), { timeout: 30_000 });
  });

  test('TC-RES-08: "Amendment Requests" opens the Amendment Requests page', async ({ page }) => {
    await r.button('Amendment Requests').click();
    await expect(page).toHaveURL(/\/amendments$/, { timeout: 30_000 });
    await expect(page.getByRole('heading', { name: 'Amendment Requests' })).toBeVisible({ timeout: 30_000 });
  });

  test('TC-RES-09: Opening /reservations while logged out goes to the login page', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const fresh = await ctx.newPage();
    await fresh.goto('/reservations');
    await expect(fresh).toHaveURL(/login/, { timeout: 60_000 });
    await ctx.close();
  });
});

test.describe('Reservation - Add Reservation (nothing is saved)', () => {
  let blocked: string[];
  const save = (page: Page) => page.locator('main').getByRole('button', { name: 'Save', exact: true }).last();
  test.beforeEach(async ({ page }) => {
    blocked = await blockWrites(page);
    await page.goto('/reservations/new');
    await expect(save(page)).toBeVisible({ timeout: 90_000 });
    await page.waitForTimeout(1500);
  });
  const pick = async (page: Page, name: string) => {
    await page.locator('main').getByRole('combobox', { name, exact: true }).last().click();
    await expect(page.getByRole('option').first()).toBeVisible({ timeout: 15_000 });
    const o = (await page.getByRole('option').allInnerTexts()).map(clean);
    await page.keyboard.press('Escape');
    return o;
  };

  test('TC-RES-10: Form - Travel dates*, Agent*, Currency*, Exchange type*, other fields, Private / Group, Pax / Room Wise, itinerary source', async ({ page }) => {
    const main = page.locator('main');
    for (const t of ['Configuration', 'Itinerary', 'Additional', 'Coming soon', 'Client default itinerary', 'AI-built itinerary']) await expect(main.getByText(t, { exact: true }).last(), t).toBeVisible();
    for (const l of ['Travel dates', 'Agent', 'Currency', 'Exchange type']) await expect(main.locator('label:visible', { hasText: new RegExp(`^${l}\\s*\\*$`) }).last(), `${l} *`).toBeVisible();
    for (const l of ['Reservation name', 'Booking type', 'Branch', 'Department', 'Note to agent', 'Reservation for', 'Client reference']) await expect(main.locator('label:visible', { hasText: new RegExp(`^${l}$`) }).last(), l).toBeVisible();
    for (const b of ['Private', 'Group', 'Pax Wise', 'Room Wise', 'Build Now', 'From a Quote', 'From a Package']) await expect(main.locator('[role=radio]:visible').filter({ hasText: new RegExp('^' + b) }).last(), b).toBeVisible();
    await expect(visible(main.getByRole('button', { name: 'Add Room', exact: true }))).toBeVisible();
    await expect(main.getByPlaceholder('Select an agent first').last(), 'Currency waits for the agent').toBeVisible();
  });

  test('TC-RES-11: Empty Save - every mandatory field gets its message; nothing is sent', async ({ page }) => {
    await save(page).click();
    for (const m of ['Travel dates are required', 'Agent is required', 'Currency is required', 'Exchange type is required']) await expect(page.getByText(m, { exact: true }).first(), m).toBeVisible();
    expect(blocked).toEqual([]);
  });

  test('TC-RES-12: Branch, Department and Exchange type offer the company\'s masters', async ({ page }) => {
    expect(await pick(page, 'Branch')).toContain('Dubai Head Office');
    expect(await pick(page, 'Department')).toContain('Reservations');
    expect(await pick(page, 'Exchange type')).toContain('Corporate Rate');
  });

  test('TC-RES-13: Agent list finds an approved agent but never a Blocked one', async ({ page }) => {
    const agent = page.locator('main').getByRole('combobox', { name: 'Agent', exact: true }).last();
    await agent.click();
    await agent.fill(RES.agent);
    await expect(page.getByRole('option').filter({ hasText: RES.agent }).first(), 'an approved agent is offered').toBeVisible({ timeout: 20_000 });
    await agent.fill(BLOCKED_AGENT);
    await page.waitForTimeout(3000);
    expect((await page.getByRole('option').allInnerTexts()).filter(s => s.includes(BLOCKED_AGENT)), 'BUG-107: Blocked agents must not be offered for a new reservation').toEqual([]);
  });

  test('TC-RES-14: Cancel goes back to the list and saves nothing', async ({ page }) => {
    await page.locator('main').getByRole('button', { name: 'Cancel', exact: true }).last().click();
    await expect(page).toHaveURL(/\/reservations$/, { timeout: 20_000 });
    expect(blocked).toEqual([]);
  });
});

const tab = (page: Page, t: string) => page.getByRole('tab').filter({ hasText: new RegExp('^' + t), visible: true }).first();
/** the visible text of the open reservation (the list stays behind it in the same page) */
const record = async (page: Page, ref: string) => { const t = clean(await page.locator('main').innerText()); const i = t.indexOf(ref + ' ·'); return i < 0 ? '' : t.slice(i); };
const openReservation = async (page: Page, x: { ref: string; path: string }) => {
  await page.goto(x.path);
  await expect(tab(page, 'Summary')).toBeVisible({ timeout: 90_000 });
  await expect.poll(() => record(page, x.ref), { timeout: 30_000 }).toMatch(/Total AED [\d,.]+/);
};

test.describe(`Reservation - ${RES.ref}`, () => {
  let blocked: string[];
  test.beforeEach(async ({ page }) => { blocked = await blockWrites(page); await openReservation(page, RES); });
  test.afterEach(() => expect(blocked, 'nothing may be saved').toEqual([]));
  const icon = (page: Page, label: string) => page.locator(`main [aria-label="${label}"]:visible`).first();
  /** the AED amount right after a label; keeps reading until the card is filled */
  const after = async (page: Page, label: string) => {
    const re = new RegExp(label + '\\s+AED\\s+([\\d,]+\\.\\d\\d)');
    let v = NaN;
    await expect.poll(async () => { const m = (await record(page, RES.ref)).match(re); v = m ? money(m[1]) : NaN; return !Number.isNaN(v); }, { message: `amount after "${label}"`, timeout: 20_000 }).toBe(true);
    return v;
  };
  /** rows of the last visible table that has this column */
  const table = async (page: Page, column: string) => {
    const t = page.locator('main table:visible').filter({ hasText: column }).last();
    await expect(t.locator('tbody tr').first()).toBeVisible({ timeout: 20_000 });
    return (await t.locator('tbody tr').evaluateAll(rs => rs.map(r => Array.from(r.querySelectorAll('td')).map(td => (td as HTMLElement).innerText)))).map(r => r.map(clean));
  };
  /** the value of a field of the Summary tab */
  const field = async (page: Page, label: string) => {
    const l = page.locator('main label:visible').filter({ hasText: new RegExp('^' + label) }).last();
    return clean(await page.locator(`[id="${await l.getAttribute('for')}"]`).inputValue());
  };
  /** Pricing tab: every line, the last one is the Total */
  const pricing = async (page: Page) => {
    await tab(page, 'Pricing').click();
    const rows = (await table(page, 'Margin %')).concat(await page.locator('main table:visible').filter({ hasText: 'Margin %' }).last().locator('tfoot tr').evaluateAll(rs => rs.map(r => Array.from(r.querySelectorAll('td')).map(td => (td as HTMLElement).innerText.trim()))));
    return rows.filter(c => c.length >= 7).map(c => { const [base, taxes, sell, cost, margin, pct] = c.slice(-6).map(x => x === '—' ? 0 : money(x)); return { product: c.find(x => x) ?? '', base, taxes, sell, cost, margin, pct }; });
  };

  test('TC-RES-20: Header - number, name, Confirmed, agent, total; Share, Copy reference, Audit History, Data Retention, Documents', async ({ page }) => {
    const main = page.locator('main');
    const t = await record(page, RES.ref);
    expect(t).toMatch(new RegExp(`^${RES.ref} · Private booking .*Status Confirmed .*Agent \\w* ?${RES.agent} Total AED ${fmt(RES.total).replace('.', '\\.')}`));
    await expect(main.getByRole('button', { name: /^Status: Confirmed/ }).first()).toBeVisible();
    await expect(main.getByRole('button', { name: '1 hotel: open the itinerary' })).toBeVisible();
    await expect(main.getByRole('button', { name: '3 activities: open the itinerary' })).toBeVisible();
    for (const l of ['Share', 'Copy reference', 'Audit History', 'Data Retention']) await expect(icon(page, l), l).toBeVisible();
    await expect(visible(main.getByRole('button', { name: 'Documents', exact: true }))).toBeVisible();
  });

  test('TC-RES-21: Tabs Summary / Itinerary / Travellers / Pricing / Accounting / Emails / Feedback with their counts', async ({ page }) => {
    const names = (await page.getByRole('tab').filter({ visible: true }).allInnerTexts()).map(clean);
    for (const t of ['Summary', `Itinerary ${RES.products}`, `Travellers ${RES.travellers}/${RES.travellers}`, 'Pricing', 'Accounting Due', 'Emails', 'Feedback']) expect(names, t).toContain(t);
  });

  test('TC-RES-22: Summary - dates, agent, booked in, travellers; Margin = Pricing sell - cost (AED and % of sell); all fields locked until Edit', async ({ page }) => {
    expect(await field(page, 'Travel dates')).toBe('18 Apr 2027 – 23 Apr 2027');
    expect(await field(page, 'Agent')).toBe(RES.agent);
    expect(await field(page, 'Reservation name')).toBe(RES.name);
    expect(await field(page, 'Booked in')).toBe('Back office');
    expect(money(await field(page, 'Adults')) + money(await field(page, 'Children')) + money(await field(page, 'Infants'))).toBe(RES.travellers);
    expect(await field(page, 'Total travellers')).toBe(String(RES.travellers));
    await expect(page.locator('main button:visible').filter({ hasText: /^Edit$/ }).first()).toBeVisible();
    const margin = await field(page, 'Margin');
    const total = (await pricing(page)).pop()!;
    expect(margin).toBe(`AED ${fmt(total.sell - total.cost)} · ${((total.sell - total.cost) / total.sell * 100).toFixed(1)}% of sell`);
  });

  test('TC-RES-23: Itinerary - 4 confirmed products, each with its voucher number; footer cost, margin and sell add up and equal the header total', async ({ page }) => {
    await tab(page, 'Itinerary').click();
    const main = page.locator('main');
    await expect.poll(() => record(page, RES.ref), { message: 'quick views with their counts', timeout: 20_000 }).toContain(`All (${RES.products}) Confirmed (${RES.products})`);
    // [dates, voucher, type, city, partner, product, meal, cost, sell, status, actions]
    const lines = (await table(page, 'Voucher')).filter(c => c.length > 8);
    expect(lines).toHaveLength(RES.products);
    expect(lines.map(c => c[2]).sort()).toEqual(['Activity', 'Activity', 'Activity', 'Hotel']);
    for (const c of lines) { expect(c[1], 'voucher number').toMatch(/^\d+$/); expect(c[9], `status of ${c[5]}`).toBe('Confirmed'); }
    const foot = (await record(page, RES.ref)).match(/Total Cost ([\d,.]+) Margin ([\d,.]+) Total Sell ([\d,.]+)/);
    expect(foot, 'footer').not.toBeNull();
    const [cost, margin, sell] = foot!.slice(1).map(money);
    expect([cost, sell], 'footer = sum of the lines').toEqual([sum(lines.map(c => money(c[7]))), sum(lines.map(c => money(c[8])))]);
    expect(margin, 'margin = sell - cost').toBe(round2(sell - cost));
    expect(sell, 'footer sell = header total').toBe(RES.total);
    for (const b of ['Product Search', 'Add Package', 'Re-price All', 'Add Product']) await expect(main.locator('button:visible').filter({ hasText: new RegExp(`^\\s*${b}\\s*$`) }).first(), b).toBeVisible();
  });

  test('TC-RES-24: Travellers - all named, exactly one lead, 2 adults and 2 children with their age; Add Traveller', async ({ page }) => {
    await tab(page, 'Travellers').click();
    const main = page.locator('main');
    await expect(main.getByText('Everyone is named')).toBeVisible({ timeout: 20_000 });
    const rows = (await table(page, 'Date of Birth')).filter(c => c.length > 4);
    expect(rows).toHaveLength(RES.travellers);
    const lead = rows.filter(c => / Lead$/.test(c[0]));
    expect(lead, 'exactly one lead').toHaveLength(1);
    expect(lead[0][0]).toContain(RES.lead);
    expect(rows.map(c => c[1]).sort()).toEqual(['Adult', 'Adult', 'Child', 'Child']);
    for (const c of rows) {
      expect(c[5], `products of ${c[0]}`).toBe(`${RES.products} products`);
      // the age is the age on the first travel day
      const born = new Date(c[3]), travel = new Date('18 Apr 2027');
      const age = travel.getFullYear() - born.getFullYear() - (travel < new Date(travel.getFullYear(), born.getMonth(), born.getDate()) ? 1 : 0);
      expect(money(c[2]), `age of ${c[0]}, born ${c[3]}`).toBe(age);
    }
    await expect(visible(main.getByRole('button', { name: 'Add Traveller', exact: true }))).toBeVisible();
  });

  test('TC-RES-25: Pricing - Base + Taxes = Sell, Margin = Sell - Cost, Margin % per line; the Total line adds up and equals the header total', async ({ page }) => {
    const lines = await pricing(page);
    const total = lines.pop()!;
    expect(total.product).toBe('Total');
    expect(lines).toHaveLength(RES.products);
    for (const l of [...lines, total]) {
      expect(round2(l.base + l.taxes), `base + taxes of ${l.product}`).toBe(l.sell);
      expect(round2(l.sell - l.cost), `margin of ${l.product}`).toBe(l.margin);
      expect(l.pct, `margin % of ${l.product}`).toBe(Math.round(l.margin / l.sell * 1000) / 10);
    }
    for (const k of ['base', 'taxes', 'sell', 'cost', 'margin'] as const) expect(sum(lines.map(l => l[k])), `total ${k}`).toBe(total[k]);
    expect(total.sell).toBe(RES.total);
  });

  test('TC-RES-26: Accounting - Agent, Suppliers and Transactions agree: balance = value - received, cost - paid, net cash = received - paid', async ({ page }) => {
    const total = (await pricing(page)).pop()!;
    await tab(page, 'Accounting').click();
    const value = await after(page, 'Booking Value'), invoiced = await after(page, 'Invoiced'), received = await after(page, 'Received'), due = await after(page, 'Balance Due');
    console.log({ value, invoiced, received, due });
    expect(value, 'booking value = header total').toBe(RES.total);
    expect(due, 'balance due = value - received').toBe(round2(value - received));
    const inv = await table(page, 'Outstanding');
    expect(inv.map(c => c[0])).toContain(RES.invoice);
    expect(sum(inv.map(c => money(c[4]))), 'invoices add up to Invoiced').toBe(invoiced);
    expect(sum(inv.map(c => money(c[5]))), 'outstanding = invoiced - received').toBe(round2(invoiced - received));

    await page.getByRole('tab', { name: /^Suppliers/ }).click();
    const cost = await after(page, 'Booking Cost'), paid = await after(page, 'Paid');
    const lines = await table(page, 'Balance Due');
    console.log({ cost, paid, lines: lines.map(c => c.slice(0, 5)) });
    expect(cost, 'booking cost = pricing cost').toBe(total.cost);
    expect(lines).toHaveLength(RES.products);
    for (const c of lines) {
      const [k, p, d] = c.slice(2, 5).map(money);
      expect(d, `balance of ${c[0]}`).toBe(round2(k - p));
      expect(c[1], `status of ${c[0]}`).toBe(p === 0 ? 'Unpaid' : d === 0 ? 'Paid' : 'Part paid');
    }
    expect([sum(lines.map(c => money(c[2]))), sum(lines.map(c => money(c[3])))], 'lines add up to cost and paid').toEqual([cost, paid]);
    expect(await after(page, 'Balance Due')).toBe(round2(cost - paid));

    await page.getByRole('tab', { name: /^Transactions/ }).click();
    const net = await after(page, 'Net Cash');
    const tx = (await table(page, 'Mode · reference')).map(c => { const m = c[5].match(/([+−-])\s*AED\s*([\d,.]+)/)!; return (m[1] === '+' ? 1 : -1) * money(m[2]); });
    expect(sum(tx), 'transactions add up to Net Cash').toBe(net);
    expect(net, 'net cash = received - paid').toBe(round2(received - paid));
  });

  test('TC-RES-28: Audit History shows readable values (no raw JSON, no internal ids)', async ({ page }) => {
    await icon(page, 'Audit History').click();
    const panel = page.locator('[role=dialog]:visible, .MuiDrawer-paper:visible').last();
    await expect(panel.getByText(/created agent invoice/).first()).toBeVisible({ timeout: 20_000 });
    const ids = await panel.getByText(/-9223372036854\d+/).count(), json = await panel.getByText(/"itemId"|\{"/).count();
    await page.screenshot({ path: test.info().outputPath('reservation-history.png'), fullPage: true });
    expect(ids, 'internal ids like "Reservation -9223372036854774807" (BUG-108)').toBe(0);
    expect(json, 'raw JSON like "itemId": ... (BUG-109)').toBe(0);
  });

  test('TC-RES-29: Documents - 10 document types, every product, 3 layouts, 6 languages; actions wait for a document; Cancel', async ({ page }) => {
    await visible(page.getByRole('button', { name: 'Documents', exact: true })).click();
    const d = openDialog(page);
    await expect(d).toContainText(`${RES.ref} · ${RES.name}`, { timeout: 20_000 });
    const opts = async (i: number) => {
      await d.getByRole('combobox').nth(i).click();
      await expect(page.getByRole('option').first()).toBeVisible();
      const o = (await page.getByRole('option').allInnerTexts()).map(clean);
      await page.keyboard.press('Escape');
      return o;
    };
    // a type that can't be made now says why after a dash ("Credit note — Nothing has been credited or cancelled.")
    expect((await opts(0)).map(s => s.split(' — ')[0])).toEqual(['Itinerary', 'Quotation / proposal', 'Customer invoice', 'Agent invoice', 'Receipt', 'Credit note', 'Service voucher', 'LPO (purchase order)', 'Booking confirmation', 'Payment statement']);
    expect(await opts(1)).toHaveLength(RES.products);
    expect(await opts(2)).toEqual(['One document', 'One page summary', 'Service-wise']);
    expect(await opts(3)).toEqual(['English', 'Arabic', 'French', 'German', 'Spanish', 'Hindi']);
    for (const b of ['Download', 'Email', 'View']) await expect(d.getByRole('button', { name: b, exact: true }), `${b} waits for a document`).toBeDisabled();
    await d.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(d).toBeHidden();
  });

  test('TC-RES-30: Data Retention - Now / In some days, All / Some fields, Message* required; Cancel saves nothing', async ({ page }) => {
    await icon(page, 'Data Retention').click();
    const d = openDialog(page);
    await expect(d).toContainText(`Remove personal data from ${RES.ref}`, { timeout: 20_000 });
    for (const b of ['Now', 'In some days', 'All', 'Some fields']) await expect(d.locator('button, [role=radio]').filter({ hasText: new RegExp(`^${b}$`) }).first(), b).toBeVisible();
    await expect(d.getByText(/^Message/).first()).toBeVisible();
    await expect(d.getByRole('button', { name: 'Schedule' }), 'Schedule stays off until a message is written').toBeDisabled();
    await d.getByRole('button', { name: 'Cancel' }).click();
    await expect(d).toBeHidden();
  });

  test('TC-RES-31: Each itinerary line shows the same dates as its booking (Documents products list)', async ({ page }) => {
    await visible(page.getByRole('button', { name: 'Documents', exact: true })).click();
    const d = openDialog(page);
    await d.getByRole('combobox').nth(1).click();
    await expect(page.getByRole('option').first()).toBeVisible();
    // "... · 18 Apr – 23 Apr 2027 · line 568 · Confirmed" / "... · 19 Apr 2027 · line 569 · Confirmed"
    const booked = (await page.getByRole('option').allInnerTexts()).map(clean).map(s => s.match(/(\d+ \w+)(?: \d{4})?(?: – (\d+ \w+) \d{4})? (?:\d{4} )?· line (\d+)/)!).map(m => ({ line: m[3], from: m[1], to: m[2] }));
    await page.keyboard.press('Escape');
    await d.getByRole('button', { name: 'Cancel', exact: true }).click();
    await tab(page, 'Itinerary').click();
    const shown = new Map((await table(page, 'Voucher')).filter(c => c.length > 8).map(c => [c[1], c[0]]));
    console.log({ booked, shown: [...shown] });
    expect(booked).toHaveLength(RES.products);
    for (const b of booked) {
      if (!b.to) { expect(shown.get(b.line), `line ${b.line}`).toMatch(new RegExp(`^\\w{3} ${b.from}$`)); continue; }
      const nights = Math.round((new Date(b.to + ' 2027').getTime() - new Date(b.from + ' 2027').getTime()) / 864e5);
      const from = b.from.split(' ')[1] === b.to.split(' ')[1] ? b.from.split(' ')[0] : b.from;       // "18 – 23 Apr" in one month
      expect(shown.get(b.line), `line ${b.line}: BUG-296 (KAN-210), one night short`).toBe(`${from} – ${b.to} · ${nights}N`);
    }
  });
});

test.describe(`Reservation - ${AMENDED.ref} (changed and cancelled from the agent portal)`, () => {
  test('TC-RES-27: Amendments - the date change, the withdrawn request and the cancellation are logged step by step', async ({ page }) => {
    const blocked = await blockWrites(page);
    await openReservation(page, AMENDED);
    await tab(page, 'Amendments').click();
    await expect.poll(() => record(page, AMENDED.ref), { timeout: 20_000 }).toContain('AMD-138');
    const t = await record(page, AMENDED.ref);
    const part = (from: string, to?: string) => t.slice(t.indexOf(from), to ? t.indexOf(to) : undefined);
    const inOrder = (text: string, steps: string[]) => { let i = text.indexOf('Timeline'); for (const s of steps) { const j = text.indexOf(s, i); expect(j, `step "${s}"`).toBeGreaterThan(-1); i = j; } };
    const change = part('AMD-138'), request = part('AMD-139', 'AMD-138'), cancel = part('AMD-140', 'AMD-139');
    expect(change).toMatch(/^AMD-138 Completed Changed by the agent/);
    inOrder(change, ['Quoted', 'Charges accepted by the agent', 'New booking made', 'Difference collected', 'Old booking released', 'Reservation updated', 'Completed']);
    expect(change).toContain('was AED 1,134.00, now AED 1,512.00, AED 378.00 to pay');
    expect(request).toMatch(/^AMD-139 Withdrawn/);
    inOrder(request, ['Requested', 'Withdrawn by agent']);
    expect(cancel).toMatch(/^AMD-140 Completed Cancelled by the agent/);
    inOrder(cancel, ['Quoted', 'Charges accepted by the agent', 'Cancelled', 'Completed']);
    expect(cancel).toContain('charge AED 0.00, refund AED 1,512.00');
    expect(blocked, 'nothing may be saved').toEqual([]);
  });
});
