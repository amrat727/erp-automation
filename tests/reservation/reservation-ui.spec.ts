import { test, expect } from '../../fixtures';
import { Page, Locator } from '@playwright/test';
import { blockWrites } from '../../pages/MasterListPage';
import { visible, openDialog } from '../../pages/FormHelpers';

/*
 * RESERVATION MODULE (menu "Reservation" -> /reservations) - v1.0.2 screens (redesigned, checked 6 Dec 2026):
 *   list: quick filters (All / Arriving Today / Arriving in 7 Days / Travelling Now / Storefront), filters inside the
 *   column headers (they open on hover), Columns menu, Active switch; Add Reservation form;
 *   reservation 000003 (booked in the agent portal): header, Summary cards, Itinerary, Travellers, Pricing,
 *   Accounting (Receivable / Payable / Transactions), Emails, Amendments, Feedback, Audit History, Documents, Data Retention.
 * SAFETY: every save is BLOCKED - nothing can change.
 */
const R3 = { ref: '000003', path: '/reservations/3' };
const money = (s: string) => Number(s.replace(/[^\d.-]/g, ''));
const round2 = (n: number) => Math.round(n * 100) / 100;
const clean = (s: string) => s.replace(/[\s​]+/g, ' ').trim();

class ReservationModule {
  constructor(readonly page: Page) {}
  get rows() { return this.page.locator('main tbody tr:visible'); }
  get range() { return this.page.getByText(/^\d+–\d+ of \d+$/); }
  quick(name: string) { return this.page.locator('main').getByRole('button', { name, exact: true }).first(); }
  th(name: string) { return this.page.locator('main thead th').filter({ hasText: new RegExp('^' + name) }).first(); }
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
    const o = (await this.page.getByRole('option').allInnerTexts()).map(s => s.trim());
    await this.page.keyboard.press('Escape');
    return o;
  }
  /** cells of every visible row: [Ref, Name, Status, Products, Arrival, Departure, Agent, Type, Currency, Active] */
  async cells() { return this.rows.evaluateAll(rs => rs.map(x => Array.from(x.querySelectorAll('td')).map(td => (td as HTMLElement).innerText.trim()))); }
}

test.describe('Reservation - list', () => {
  let r: ReservationModule;
  let blocked: string[];
  test.beforeEach(async ({ page }) => { blocked = await blockWrites(page); r = new ReservationModule(page); await r.open(); });
  test.afterEach(() => expect(blocked, 'nothing may be saved').toEqual([]));

  test('TC-RES-01: Opens from the menu "Reservation"; quick filters, Amendment Requests, Add Reservation, Audit History, Columns @smoke', async ({ page }) => {
    await page.goto('/dashboard');
    await page.locator('nav, aside').first().getByRole('button', { name: 'Reservation', exact: true }).click({ timeout: 90_000 });
    await expect(page).toHaveURL(/\/reservations$/);
    for (const b of ['All', 'Arriving Today', 'Arriving in 7 Days', 'Travelling Now', 'Storefront', 'Add Reservation', 'Audit History'])
      await expect(visible(page.locator('main').getByRole('button', { name: b, exact: true })), b).toBeVisible({ timeout: 60_000 });
    await expect(visible(page.locator('main').getByRole('button', { name: /^Amendment Requests/ }))).toBeVisible();
    // 24 Dec: the Columns button now says how many are hidden ("Columns, 3 hidden")
    await expect(visible(page.locator('main').getByRole('button', { name: /^Columns/ })), 'Columns').toBeVisible();
  });

  test('TC-RES-02: Columns Ref, Name, Status, Products, Arrival, Departure, Agent, Type, Currency, Active (Columns menu offers the same)', async ({ page }) => {
    const cols = ['Ref', 'Name', 'Status', 'Products', 'Arrival', 'Departure', 'Agent', 'Type', 'Currency', 'Active'];
    const shown = (await page.locator('main thead th').evaluateAll(ths => ths.map(th => (th.querySelector('span[role=button]') as HTMLElement | null)?.innerText ?? (th as HTMLElement).innerText)))
      .map(clean).filter(Boolean);
    expect(shown).toEqual(cols);
    await page.getByRole('button', { name: 'Columns' }).click();
    const menu = page.locator('.MuiPopover-paper:visible, .MuiMenu-paper:visible').last();
    await expect(menu).toContainText('Show All');
    expect(clean(await menu.innerText())).toBe('Columns Show All ' + cols.join(' '));
    await page.keyboard.press('Escape');
  });

  test('TC-RES-03: Quick filters - Arriving Today / Arriving in 7 Days / Travelling Now show only reservations whose dates fit; All shows everything', async ({ page }) => {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const in7 = new Date(today); in7.setDate(in7.getDate() + 7);
    const day = (s: string) => { const d = new Date(s.trim()); d.setHours(0, 0, 0, 0); return d; };
    const total = async () => Number((await r.range.innerText()).split(' of ')[1]);
    const all = await total();
    const cases: [string, (a: Date, d: Date) => boolean][] = [
      ['Arriving Today', a => a.getTime() === today.getTime()],
      ['Arriving in 7 Days', a => a >= today && a < in7],
      ['Travelling Now', (a, d) => a <= today && d >= today],
    ];
    const counts: Record<string, number> = {};
    for (const [f, keep] of cases) {
      await r.quick(f).click();
      await expect(async () => expect(await total()).toBeLessThan(all)).toPass({ timeout: 20_000 });
      await page.waitForTimeout(1500);
      const rows = await r.cells();
      counts[f] = await total();
      console.log(`${f}: ${counts[f]} -> ${JSON.stringify(rows.map(c => `${c[0]} ${c[4]}-${c[5]}`))}`);
      expect(rows.length, `${f}: rows on the page = total (fits on one page)`).toBe(Math.min(counts[f], 10));
      for (const c of rows) expect(keep(day(c[4]), day(c[5])), `${f}: ${c[0]} arrives ${c[4]}, departs ${c[5]}`).toBe(true);
    }
    expect(counts['Arriving Today'], 'arriving today is part of arriving in 7 days').toBeLessThanOrEqual(counts['Arriving in 7 Days']);
    await r.quick('All').click();
    await expect(async () => expect(await total()).toBe(all)).toPass({ timeout: 20_000 });
  });

  test('TC-RES-04: Status filter offers All / Pending / On Request / Held / Confirmed / Ticketed / Vouchered / Cancelled / Failed; Type offers All / Group / Private', async () => {
    expect(await r.options(await r.headerCombo('Status'))).toEqual(['All', 'Pending', 'On Request', 'Held', 'Confirmed', 'Ticketed', 'Vouchered', 'Cancelled', 'Failed']);
    expect(await r.options(await r.headerCombo('Type'))).toEqual(['All', 'Group', 'Private']);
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
    await r.search('Ref', R3.ref);
    await expect(r.rows.filter({ hasText: R3.ref })).toBeVisible({ timeout: 20_000 });
    await expect(r.rows).toHaveCount(1);
    const name = (await r.cells())[0][1];
    await r.search('Ref', '');
    await r.search('Name', name);
    await expect(r.rows.filter({ hasText: R3.ref })).toBeVisible({ timeout: 20_000 });
    for (const c of await r.cells()) expect(c[1].toLowerCase(), 'every row matches the name').toContain(name.toLowerCase());
    await r.search('Name', 'zzzqqq');
    await expect(r.range).toHaveText('0–0 of 0', { timeout: 20_000 });
  });

  test('TC-RES-07: Active switch asks "Deactivate Reservation?" (Yes, Deactivate / Cancel); Cancel keeps it active', async ({ page }) => {
    await r.search('Ref', R3.ref);
    const sw = r.rows.filter({ hasText: R3.ref }).locator('input[aria-label=Active]');
    await expect(sw).toBeChecked({ timeout: 20_000 });
    await sw.click();
    const pop = page.locator('.swal2-popup:visible');
    await expect(pop.locator('.swal2-title')).toHaveText('Deactivate Reservation?');
    await expect(pop).toContainText('This will mark the reservation as inactive.');
    await expect(pop.getByRole('button', { name: 'Yes, Deactivate', exact: true })).toBeVisible();
    await pop.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(pop).toBeHidden();
    await expect(sw).toBeChecked();
  });

  test('TC-RES-08: "Amendment Requests" opens the Amendment Requests page', async ({ page }) => {
    await page.locator('main').getByRole('button', { name: /^Amendment Requests/ }).first().click();
    await expect(page).toHaveURL(/\/amendments$/, { timeout: 30_000 });
    await expect(page.getByRole('heading', { name: 'Amendment Requests' })).toBeVisible();
  });

  test('TC-RES-09: Opening /reservations while logged out goes to the login page', async ({ browser }) => {
    const fresh = await browser.newPage();
    await fresh.goto('/reservations');
    await expect(fresh).toHaveURL(/login/, { timeout: 60_000 });
    await fresh.close();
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

  test('TC-RES-10: Form - Travel Dates*, Agent*, Currency*, Reservation Name, Booking Type, Room Wise / Pax Wise, Itinerary source, Branch, Department, Exchange Type*, Remarks, Reservation For, Client Reference', async ({ page }) => {
    const main = page.locator('main');
    for (const t of ['Configuration', 'Itinerary', 'Additional']) await expect(main.getByText(t, { exact: true }).last(), t).toBeVisible();
    for (const l of ['Travel Dates', 'Agent', 'Currency', 'Exchange Type']) await expect(main.locator('label:visible', { hasText: new RegExp(`^${l}\\s*\\*$`) }).last(), `${l} *`).toBeVisible();
    for (const l of ['Reservation Name', 'Booking Type', 'Branch', 'Department', 'Remarks', 'Reservation For', 'Client Reference']) await expect(main.locator('label:visible', { hasText: new RegExp(`^${l}$`) }).last(), l).toBeVisible();
    for (const b of ['Private', 'Group', 'Room Wise', 'Pax Wise', 'Build Now', 'From a Quote', 'From a Package']) await expect(visible(main.getByRole('radio', { name: new RegExp('^' + b) })), b).toBeVisible();
    await expect(visible(main.getByRole('button', { name: 'Add Room', exact: true }))).toBeVisible();
    await expect(main.getByText('Coming soon').last()).toBeVisible();
    for (const t of ['Client default itinerary', 'AI-built itinerary']) await expect(main.getByText(t, { exact: true }).last(), t).toBeVisible();
    await expect(main.getByPlaceholder('Select an agent first').last(), 'Currency waits for the agent').toBeVisible();
  });

  test('TC-RES-11: Empty Save - every mandatory field gets its message; nothing is sent', async ({ page }) => {
    await save(page).click();
    for (const m of ['Travel Dates is required', 'Agent is required', 'Currency is required', 'Exchange Type is required']) await expect(page.getByText(m, { exact: true }).first(), m).toBeVisible();
    expect(blocked).toEqual([]);
  });

  test('TC-RES-12: Branch offers Abu Dhabi branch / Delhi Branch; Department offers Reservations; Exchange Type offers Default Exchange', async ({ page }) => {
    const pick = async (name: string) => {
      await page.locator('main').getByRole('combobox', { name, exact: true }).last().click();
      await page.waitForTimeout(1200);
      // "QA Auto ..." records belong to a running core test (active only until its cleanup step) - ignore them
      const o = (await page.getByRole('option').allInnerTexts()).map(s => s.trim()).filter(s => !s.startsWith('QA Auto'));
      await page.keyboard.press('Escape');
      return o;
    };
    expect((await pick('Branch')).sort()).toEqual(['Abu Dhabi branch', 'Delhi Branch']);
    expect(await pick('Department')).toEqual(['Reservations']);
    expect(await pick('Exchange Type')).toEqual(['Default Exchange']);
  });

  test('TC-RES-13: Agent list offers only agents that may do business (no Blocked agents)', async ({ page }) => {
    await page.locator('main').getByRole('combobox', { name: 'Agent', exact: true }).last().click();
    await page.keyboard.type('QA Auto Agent', { delay: 30 });
    await page.waitForTimeout(3000);
    const offered = (await page.getByRole('option').allInnerTexts()).map(s => s.trim()).filter(s => s.startsWith('QA Auto Agent'));
    console.log('QA agents offered: ' + JSON.stringify(offered));
    expect(offered, 'BUG-107: Blocked agents must not be offered for a new reservation').toEqual([]);
  });

  test('TC-RES-14: Cancel goes back to the list and saves nothing', async ({ page }) => {
    await page.locator('main').getByRole('button', { name: 'Cancel', exact: true }).last().click();
    await expect(page).toHaveURL(/\/reservations$/, { timeout: 20_000 });
    expect(blocked).toEqual([]);
  });
});

test.describe(`Reservation - ${R3.ref}`, () => {
  let blocked: string[];
  test.beforeEach(async ({ page }) => {
    blocked = await blockWrites(page);
    await page.goto(R3.path);
    // build of 2 Jan 2027: the accessible name of these tabs is their (i) text, so they are found by what is written on them
    await expect(page.getByRole('tab').filter({ hasText: /^Summary/ })).toBeVisible({ timeout: 90_000 });
    await page.waitForTimeout(2500);
  });
  test.afterEach(() => expect(blocked, 'nothing may be saved').toEqual([]));
  const tab = (page: Page, t: string | RegExp) => page.getByRole('tab').filter({ hasText: typeof t === 'string' ? new RegExp('^' + t) : t });
  const icon = (page: Page, label: string) => page.locator(`main [aria-label="${label}"]:visible`).first();
  /** the AED amount right after a label in the visible text of <main> (labels such as TOTAL are upper-cased by CSS) */
  const after = async (page: Page, label: string) => {
    const re = new RegExp(label + '\\s+AED\\s+([\\d,]+\\.\\d\\d)', 'i');
    let v = NaN;
    // the cards load a moment after the tab - keep reading until the amount is there
    await expect.poll(async () => { const m = clean(await page.locator('main').innerText()).match(re); v = m ? money(m[1]) : NaN; return !Number.isNaN(v); },
      { message: `amount after "${label}"`, timeout: 20_000 }).toBe(true);
    return v;
  };
  /** a card value: the text of the label's card without the label */
  const card = async (page: Page, label: string) => clean(await page.locator('main').getByText(label, { exact: true }).last().locator('xpath=../..').innerText());
  /** Pricing tab lines: [product, sell, cost, margin, margin %] (last line = Total) */
  const pricing = async (page: Page) => {
    await tab(page, 'Pricing').click();
    const t = page.locator('main table:visible', { hasText: 'Margin' }).last();
    await expect(t.locator('tbody tr').first()).toBeVisible({ timeout: 20_000 });
    return (await t.locator('tbody tr').evaluateAll(rs => rs.map(r => Array.from(r.querySelectorAll('td')).map(td => (td as HTMLElement).innerText.trim()))))
      .map(c => { const [m, pct] = c[3].split(/\s+/); return { product: c[0], sell: money(c[1]), cost: money(c[2]), margin: money(m), pct: money(pct) }; });
  };

  test('TC-RES-20: Header - 000003, Confirmed, Total AED 3,456.00, agent Sahil Chauhan; Documents, Copy reference, Audit History, Send Feedback Form, Data Retention, Edit', async ({ page }) => {
    const main = page.locator('main');
    await expect(main.getByText(R3.ref, { exact: true }).first()).toBeVisible();
    await expect(visible(main.getByRole('button', { name: 'Confirmed' }))).toBeVisible();
    expect(await after(page, 'TOTAL')).toBe(3456);
    expect(clean(await main.innerText())).toMatch(/AGENT\s+S?\s*Sahil Chauhan/i);
    await expect(visible(main.getByRole('button', { name: 'Documents', exact: true }))).toBeVisible();
    for (const l of ['Copy reference', 'Audit History', 'Send Feedback Form', 'Data Retention']) await expect(icon(page, l), l).toBeVisible();
    await expect(visible(main.getByRole('button', { name: 'Edit', exact: true }))).toBeVisible();
  });

  test('TC-RES-21: Tabs Summary / Itinerary 2 / Travellers 2/2 / Pricing / Accounting Due / Emails / Amendments / Feedback', async ({ page }) => {
    const names = (await page.locator('main').getByRole('tab').allInnerTexts()).map(clean);
    for (const t of ['Summary', 'Itinerary 2', 'Travellers 2/2', 'Pricing', 'Accounting Due', 'Emails', 'Amendments', 'Feedback']) expect(names, t).toContain(t);
  });

  test('TC-RES-22: Summary cards - Booked in Agent portal, 2 products All settled; Margin = Pricing sell - cost (AED and % of sell)', async ({ page }) => {
    expect(await card(page, 'Booked in')).toContain('Agent portal');
    expect(await card(page, 'Products')).toContain('2 products');
    expect(await card(page, 'Products')).toContain('All settled');
    const margin = await card(page, 'Margin');
    const lines = await pricing(page);
    const total = lines[lines.length - 1];
    expect(margin).toContain(`AED ${(total.sell - total.cost).toFixed(2)}`);
    expect(margin).toContain(`${(total.sell ? (total.sell - total.cost) / total.sell * 100 : 0).toFixed(1)}% of sell`);
  });

  test('TC-RES-23: Itinerary - 2 confirmed contracted hotel stays (Marina Bay Hotel); footer total = Pricing total; Product Search / Add Package / Re-price all / Add Product', async ({ page }) => {
    await tab(page, 'Itinerary').click();
    const main = page.locator('main');
    for (const t of ['All (2)', 'Active (2)', 'Confirmed (2)']) await expect(main.getByRole('tab', { name: t, exact: true }), t).toBeVisible();
    const rows = main.locator('table:visible', { hasText: 'VOUCHER' }).last().locator('tbody tr', { hasText: 'Marina Bay Hotel' });
    await expect(rows).toHaveCount(2);
    for (let i = 0; i < 2; i++) {
      const c = (await rows.nth(i).locator('td').allInnerTexts()).map(clean);
      expect(c.slice(2, 5), `row ${i + 1}`).toEqual(['Hotel', 'Contracted', 'Marina Bay Hotel — Deluxe Room Marina View – Twin']);
      expect(c[8], `row ${i + 1} status`).toBe('Confirmed');
    }
    const foot = clean(await main.innerText()).match(/Margin ([\d,.]+) Total ([\d,]+\.\d\d) ([\d,]+\.\d\d)/);
    expect(foot, 'itinerary footer: Margin m Total cost sell').not.toBeNull();
    expect([money(foot![2]), money(foot![3])], 'footer cost, sell').toEqual([3456, 3456]);
    expect(money(foot![1]), 'footer margin = sell - cost').toBe(round2(money(foot![3]) - money(foot![2])));
    for (const b of ['Product Search', 'Add Package', 'Re-price all', 'Add Product']) await expect(main.locator('button:visible').filter({ hasText: new RegExp(`^\\s*${b}\\s*$`) }).first(), b).toBeVisible();
  });

  test('TC-RES-24: Travellers - 2 of 2 named, lead traveller marked, both Adult with 2 services; Add Traveller', async ({ page }) => {
    await tab(page, 'Travellers').click();
    const main = page.locator('main');
    await expect(main.getByText('2 of 2 named')).toBeVisible();
    const t = main.locator('table:visible', { hasText: 'Date of birth' }).last();
    expect((await t.locator('thead th').allInnerTexts()).map(clean).filter(Boolean)).toEqual(['Name', 'Type', 'Age', 'Date of birth', 'Contact', 'Products']);
    const rows = (await t.locator('tbody tr').allInnerTexts()).map(clean);
    expect(rows).toHaveLength(2);
    expect(rows.filter(r => / Lead /.test(r + ' ')), 'exactly one lead').toHaveLength(1);
    for (const r of rows) { expect(r).toContain('Adult'); expect(r).toContain('2 services'); }
    await expect(visible(main.getByRole('button', { name: 'Add Traveller', exact: true }))).toBeVisible();
  });

  test('TC-RES-25: Pricing - Margin = Sell - Cost and Margin % = Margin / Sell per line; Total line adds up and equals the header Total', async ({ page }) => {
    const lines = await pricing(page);
    const total = lines.pop()!;
    expect(total.product).toBe('Total · AED');
    expect(lines.length).toBe(2);
    for (const l of [...lines, total]) {
      expect(round2(l.sell - l.cost), `margin of ${l.product}`).toBe(round2(l.margin));
      expect(l.pct, `margin % of ${l.product}`).toBe(round2(l.sell ? Math.round(l.margin / l.sell * 1000) / 10 : 0));
    }
    expect(round2(lines.reduce((a, l) => a + l.sell, 0))).toBe(round2(total.sell));
    expect(round2(lines.reduce((a, l) => a + l.cost, 0))).toBe(round2(total.cost));
    expect(round2(total.sell)).toBe(3456);
  });

  test('TC-RES-26: Accounting - Due = Billed - Received; Transactions add up to the Cash position = Received; Payable lines add up, all Unpaid', async ({ page }) => {
    await tab(page, 'Accounting').click();
    const main = page.locator('main');
    await expect(visible(main.getByRole('button', { name: 'Record Receipt', exact: true }))).toBeVisible({ timeout: 20_000 });
    await expect(visible(main.getByRole('button', { name: 'Pay Supplier', exact: true }))).toBeVisible();
    const amount = (label: string) => after(page, label);
    const due = await amount('DUE FROM AGENT'), billed = await amount('BILLED'), received = await amount('RECEIVED');
    console.log({ due, billed, received });
    expect(round2(billed - received)).toBe(round2(due));
    expect(billed).toBe(3456);
    await expect(main.getByText('Part paid', { exact: true }).last()).toBeVisible();
    await expect(main.getByRole('tab', { name: /^(Receivable|Agent)/ })).toContainText(`AED ${due.toLocaleString('en-US', { minimumFractionDigits: 2 })} due`);

    await main.getByRole('tab', { name: /^Transactions/ }).click();
    const tx = main.locator('table:visible', { hasText: 'Mode · reference' }).last();
    await expect(tx.locator('tbody tr').first()).toBeVisible({ timeout: 20_000 });
    const txText = (await tx.locator('tbody tr').allInnerTexts()).map(clean);
    const amounts = txText.map(t => { const m = t.match(/([+−-])\s*AED\s*([\d,.]+)/); return m ? (m[1] === '+' ? 1 : -1) * money(m[2]) : NaN; });
    const cash = await amount('Cash position');
    console.log({ txText, amounts, cash });
    expect(amounts.every(a => !Number.isNaN(a)), 'every transaction has a signed amount').toBe(true);
    expect(round2(amounts.reduce((a, b) => a + b, 0))).toBe(round2(cash));
    expect(round2(cash)).toBe(round2(received));

    await main.getByRole('tab', { name: /^(Payable|Suppliers)/ }).click();
    const pay = main.locator('table:visible', { hasText: 'Paid' }).last();
    await expect(pay.locator('tbody tr').first()).toBeVisible({ timeout: 20_000 });
    const lines = (await pay.locator('tbody tr').evaluateAll(rs => rs.map(r => Array.from(r.querySelectorAll('td')).map(td => (td as HTMLElement).innerText.trim()))));
    let cost = 0, dueSup = 0;
    for (const c of lines) {
      expect(round2(money(c[1]) - money(c[2])), `due of ${c[0]}`).toBe(round2(money(c[3])));
      expect(c[4]).toBe('Unpaid');
      cost += money(c[1]); dueSup += money(c[3]);
    }
    expect(round2(await amount('DUE TO SUPPLIERS'))).toBe(round2(dueSup));
    expect(round2(await amount('COST'))).toBe(round2(cost));
  });

  test('TC-RES-27: Amendments - AMD-3 Completed: the accepted change is logged step by step (quoted, charges accepted, new booking, old booking released, refunded, completed)', async ({ page }) => {
    await tab(page, 'Amendments').click();
    const main = page.locator('main');
    await expect(main.getByText('AMD-3', { exact: true }).first()).toBeVisible({ timeout: 20_000 });
    for (const t of ['Quoted', 'Charges accepted by the agent', 'New booking made', 'Old booking released', 'Refunded', 'Reservation updated', 'Completed'])
      await expect(main.getByText(t, { exact: true }).first(), t).toBeVisible();
    await expect(main.getByText(/AED 672\.00 refunded/).first()).toBeVisible();
  });

  test('TC-RES-28: Audit History shows readable values (no raw JSON, no internal ids)', async ({ page }) => {
    await icon(page, 'Audit History').click();
    const panel = page.locator('[role=dialog]:visible, .MuiDrawer-paper:visible').last();
    await expect(panel.getByText(/created itinerary item/).first()).toBeVisible({ timeout: 20_000 });
    const ids = await panel.getByText(/-9223372036854\d+/).count(), json = await panel.getByText(/"itemId"/).count();
    test.info().annotations.push({ type: 'history check', description: `internal ids (BUG-108): ${ids}, raw JSON (BUG-109): ${json}` });
    await page.screenshot({ path: test.info().outputPath('reservation-history.png'), fullPage: true });
    expect(ids, 'internal ids like "Reservation -9223372036854774807" (BUG-108)').toBe(0);
    expect(json, 'raw JSON like "itemId": ... (BUG-109)').toBe(0);
  });

  test('TC-RES-29: Documents - 8 document types, whole reservation or chosen products, 3 layouts, 6 languages; actions wait for a document; Cancel', async ({ page }) => {
    await visible(page.getByRole('button', { name: 'Documents', exact: true })).click();
    const d = openDialog(page);
    await expect(d.getByText(`${R3.ref} · Sahil Chauhan`, { exact: true })).toBeVisible({ timeout: 20_000 });
    const opts = async (i: number) => {
      await d.getByRole('combobox').nth(i).click();
      const o = (await page.getByRole('option').allInnerTexts()).map(clean);
      await page.keyboard.press('Escape');
      return o;
    };
    expect(await opts(0)).toEqual(['Itinerary', 'Customer invoice', 'Agent invoice', 'Receipt', 'Credit note', 'Service voucher', 'Booking confirmation', 'Payment statement']);
    expect(await opts(1)).toHaveLength(2);
    expect(await opts(2)).toEqual(['One document', 'One page summary', 'Service-wise']);
    expect(await opts(3)).toEqual(['English', 'Arabic', 'French', 'German', 'Spanish', 'Hindi']);
    for (const b of ['Download', 'Email', 'View']) await expect(d.getByRole('button', { name: b, exact: true }), `${b} waits for a document`).toBeDisabled();
    await d.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(d).toBeHidden();
  });

  test('TC-RES-30: Data Retention - Now / In some days, All personal data / Only some fields, Message* required; Cancel saves nothing', async ({ page }) => {
    await icon(page, 'Data Retention').click();
    const d = openDialog(page);
    await expect(d).toContainText('Remove personal data from 000003', { timeout: 20_000 });
    for (const b of ['Now', 'In some days', 'All personal data', 'Only some fields']) await expect(d.getByRole('button', { name: b, exact: true }), b).toBeVisible();
    await expect(d.getByText(/^Message/).first()).toBeVisible();
    await expect(d.getByRole('button', { name: 'Schedule' }), 'Schedule stays off until a message is written').toBeDisabled();
    expect(blocked).toEqual([]);
    await d.getByRole('button', { name: 'Cancel' }).click();
    await expect(d).toBeHidden();
  });

  test('TC-RES-31: Each itinerary line shows the same stay dates as its booking (Documents products list, service dates)', async ({ page }) => {
    // the Documents dialog lists every product with its booked stay; the Itinerary row must show the same dates and nights
    await visible(page.getByRole('button', { name: 'Documents', exact: true })).click();
    const d = openDialog(page);
    await d.getByRole('combobox').nth(1).click();
    const booked = (await page.getByRole('option').allInnerTexts()).map(clean).map(s => s.split(' · ').pop()!);
    await page.keyboard.press('Escape');
    await d.getByRole('button', { name: 'Cancel', exact: true }).click();
    await tab(page, 'Itinerary').click();
    const shown = (await page.locator('main table:visible', { hasText: 'VOUCHER' }).last().locator('tbody tr', { hasText: 'Marina Bay Hotel' }).locator('td:nth-child(1)').allInnerTexts()).map(clean);
    console.log({ booked, shown });
    // booked "1 Nov – 3 Nov 2026" -> itinerary must read "1 Nov – 3 Nov · 2N"
    const expected = booked.map(b => {
      const m = b.match(/^(\d+ \w+) – (\d+ \w+) (\d{4})$/)!;
      const n = Math.round((new Date(`${m[2]} ${m[3]}`).getTime() - new Date(`${m[1]} ${m[3]}`).getTime()) / 864e5);
      return `${m[1]} – ${m[2]} · ${n}N`;
    });
    expect(shown.sort(), 'BUG-296 (KAN-210): the Itinerary shows each stay one night short').toEqual(expected.sort());
  });
});
