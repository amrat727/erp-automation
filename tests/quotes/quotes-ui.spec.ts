import { test, expect } from '../../fixtures';
import { Page, Locator } from '@playwright/test';
import { blockWrites } from '../../pages/MasterListPage';
import { visible, openDialog } from '../../pages/FormHelpers';

/*
 * QUOTES MODULE (menu "Quotes" -> /quotes) on company DMC - screens of the 2 Jan 2027 build:
 *   list: quick filters, filters inside the column headers, Columns menu, Active switch; Add Quote form;
 *   quote QT-000229 (Sharma family, 4 versions, converted to reservation 000828): header, Summary, Itinerary, Pricing,
 *   Follow-ups, Versions, History, Document; quote QT-000249 (still open): the buttons of a quote that can be changed.
 * The amounts are compared with each other, so only the facts in QT are fixed.
 * SAFETY: every save is BLOCKED - nothing can change.
 */
const QT = {
  ref: 'QT-000229', path: '/quotes/229', name: 'Sharma family - Dubai 5 nights, 18-23 Apr 2027', agent: 'Arabian Gulf Holidays LLC',
  total: 8356.68, services: 4, pax: 4, versions: 4, contact: 'Neha Sharma', reservation: '000828',
};
const OPEN = { ref: 'QT-000249', path: '/quotes/249' };
const BLOCKED_AGENT = 'Shree Balaji Travels Pvt Ltd, Kochi';          // AG id 842, Blocked + inactive

const money = (s: string) => Number(s.replace(/[^\d.-]/g, ''));
const round2 = (n: number) => Math.round(n * 100) / 100;
const fmt = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** one space between words; the invisible joiners inside "AED 8,356.68" are dropped */
const clean = (s: string) => s.replace(/[\u200b\u2060]/g, '').replace(/\s+/g, ' ').trim();
const sum = (a: number[]) => round2(a.reduce((x, y) => x + y, 0));

class QuotesModule {
  constructor(readonly page: Page) {}
  get rows() { return this.page.locator('main tbody tr:visible'); }
  get range() { return this.page.getByText(/^\d+–\d+ of \d+$/); }
  button(text: string) { return this.page.locator('main button:visible').filter({ hasText: new RegExp('^' + text) }).first(); }
  th(name: string) { return this.page.locator('main thead th').filter({ hasText: new RegExp('^' + name) }).first(); }
  async total() { return Number((await this.range.innerText()).split(' of ')[1]); }
  /** the filter inside a column header shows when the mouse is over the header */
  async headerCombo(name: string) { const th = this.page.locator('main thead th').filter({ has: this.page.getByRole('button', { name: `Sort by ${name}` }) }).first(); await th.hover(); return th.locator('[role=combobox]').first(); }
  async search(column: 'Ref' | 'Name', value: string) {
    const th = this.page.locator('main thead th').filter({ has: this.page.getByPlaceholder(`Search ${column.toLowerCase()}`) }).first();
    await th.hover();
    await this.page.getByPlaceholder(`Search ${column.toLowerCase()}`).fill(value);
  }
  async open() {
    await this.page.goto('/quotes');
    await expect(this.page.getByRole('heading', { name: 'Quotes', exact: true })).toBeVisible({ timeout: 90_000 });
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
  /** cells of every visible row: [Ref, Name, Status, Date, Agent, Active, Share] */
  async cells() { return (await this.rows.evaluateAll(rs => rs.map(x => Array.from(x.querySelectorAll('td')).map(td => (td as HTMLElement).innerText.trim())))).filter(c => c.length > 3); }
}

test.describe('Quotes - list', () => {
  let q: QuotesModule;
  let blocked: string[];
  test.beforeEach(async ({ page }) => { blocked = await blockWrites(page); q = new QuotesModule(page); await q.open(); });
  test.afterEach(() => expect(blocked, 'nothing may be saved').toEqual([]));

  test('TC-QT-01: Opens from the menu "Quotes"; quick filters, Add Quote, Audit History, Columns @smoke', async ({ page }) => {
    await page.goto('/dashboard');
    await page.locator('nav').getByText('Quotes', { exact: true }).first().click({ timeout: 30_000 });
    await expect(page).toHaveURL(/\/quotes$/);
    for (const b of ['All', 'Quoted Today', 'Last 7 Days', 'Last 30 Days', 'Follow-up Due', 'Add Quote', 'Audit History', 'Columns']) await expect(q.button(b), b).toBeVisible({ timeout: 30_000 });
  });

  test('TC-QT-02: Columns Ref, Name, Status, Date, Agent, Active; the Columns menu also offers Progress, Next follow-up, Currency, Source, SIC, Created', async ({ page }) => {
    const shown = (await page.locator('main thead th').evaluateAll(ths => ths.map(th => (th.querySelector('span[role=button]') as HTMLElement | null)?.innerText ?? ''))).map(clean).filter(Boolean);
    expect(shown).toEqual(['Ref', 'Name', 'Status', 'Date', 'Agent', 'Active']);
    await q.button('Columns').click();
    const menu = page.locator('.MuiPopover-paper:visible, .MuiMenu-paper:visible').last();
    await expect(menu).toContainText('Show All');
    expect(clean(await menu.innerText())).toBe('Show All Ref Name Progress Status Date Agent Next follow-up Currency Source SIC Created Active');
    await page.keyboard.press('Escape');
  });

  test('TC-QT-03: Quick filters Quoted Today / Last 7 Days / Last 30 Days show only quotes of those days; each one holds the one before; All shows everything', async ({ page }) => {
    const all = await q.total();
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const daysAgo = (s: string) => Math.round((today.getTime() - new Date(s).getTime()) / 864e5);
    const counts: number[] = [];
    for (const [f, max] of [['Quoted Today', 0], ['Last 7 Days', 7], ['Last 30 Days', 30]] as [string, number][]) {
      await q.button(f).click();
      await page.waitForTimeout(2500);
      const rows = await q.cells(), n = await q.total();
      counts.push(n);
      expect(rows.length, `${f}: rows on the page`).toBe(Math.min(n, 10));
      for (const c of rows) { const d = daysAgo(c[3]); expect(d >= 0 && d <= max, `${f}: ${c[0]} quoted ${c[3]}`).toBe(true); }
    }
    console.log({ all, counts });
    expect([...counts, all], 'every filter holds the shorter one').toEqual([...counts, all].sort((a, b) => a - b));
    await q.button('All').click();
    await expect(async () => expect(await q.total()).toBe(all)).toPass({ timeout: 20_000 });
  });

  test('TC-QT-04: Status filter offers All / Open / Cancelled / Accepted and "Accepted" shows only accepted quotes', async ({ page }) => {
    const status = await q.headerCombo('Status');
    expect(await q.options(status)).toEqual(['All', 'Open', 'Cancelled', 'Accepted']);
    await (await q.headerCombo('Status')).click();
    await page.getByRole('option', { name: 'Accepted', exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(async () => expect(new Set((await q.cells()).map(c => c[2]))).toEqual(new Set(['Accepted']))).toPass({ timeout: 20_000 });
  });

  test('TC-QT-05: Active filter offers All / Active / Inactive; Agent filter offers the agents', async () => {
    expect(await q.options(await q.headerCombo('Active'))).toEqual(['All', 'Active', 'Inactive']);
    expect(await q.options(await q.headerCombo('Agent'))).toContain('Sahil Chauhan');
  });

  test('TC-QT-06: Search by Ref and by Name (part of it, any case); no match gives 0–0 of 0', async () => {
    await q.search('Ref', QT.ref.slice(3));
    await expect(q.rows).toHaveCount(1, { timeout: 20_000 });
    await expect(q.rows.first()).toContainText(QT.ref);
    await q.search('Ref', '');
    await q.search('Name', 'sharma FAMILY');
    await expect(q.rows.filter({ hasText: QT.ref })).toBeVisible({ timeout: 20_000 });
    await expect(async () => { for (const c of await q.cells()) expect(c[1].toLowerCase(), 'every row matches the name').toContain('sharma family'); }).toPass({ timeout: 20_000 });
    await q.search('Name', 'zzzqqq');
    await expect(q.range).toHaveText('0–0 of 0', { timeout: 20_000 });
  });

  test('TC-QT-07: Active switch asks "Deactivate Quote?"; Cancel keeps it active; the list offers no Delete', async ({ page }) => {
    await q.search('Ref', OPEN.ref.slice(3));
    await expect(q.rows).toHaveCount(1, { timeout: 20_000 });
    const sw = q.rows.first().locator('input[aria-label=Active]');
    await expect(sw).toBeChecked();
    await sw.click();
    const pop = page.locator('.swal2-popup:visible');
    await expect(pop.locator('.swal2-title')).toHaveText('Deactivate Quote?');
    await expect(pop).toContainText('This will mark the quote as inactive.');
    await expect(pop.getByRole('button', { name: 'Yes, Deactivate' })).toBeVisible();
    await pop.getByRole('button', { name: 'Cancel' }).click();
    await expect(pop).toBeHidden();
    await expect(sw).toBeChecked();
    await expect(page.locator('main').getByRole('button', { name: /delete/i })).toHaveCount(0);
  });

  test('TC-QT-08: Opening /quotes while logged out goes to the login page', async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const fresh = await ctx.newPage();
    await fresh.goto('/quotes');
    await expect(fresh).toHaveURL(/login/, { timeout: 60_000 });
    await ctx.close();
  });
});

test.describe('Quotes - Add Quote (nothing is saved)', () => {
  let blocked: string[];
  const save = (page: Page) => page.locator('main').getByRole('button', { name: 'Save Quote' }).last();
  test.beforeEach(async ({ page }) => {
    blocked = await blockWrites(page);
    await page.goto('/quotes/new');
    await expect(save(page)).toBeVisible({ timeout: 90_000 });
    await page.waitForTimeout(1500);
  });
  test.afterEach(() => expect(blocked, 'nothing may be saved').toEqual([]));
  const combo = (page: Page, name: string) => page.locator('main').getByRole('combobox', { name, exact: true }).last();
  const pick = async (page: Page, name: string) => {
    await combo(page, name).click();
    await expect(page.getByRole('option').first()).toBeVisible({ timeout: 15_000 });
    const o = (await page.getByRole('option').allInnerTexts()).map(clean);
    await page.keyboard.press('Escape');
    return o;
  };

  test('TC-QT-10: Form has Date*, Valid Until, Agent*, Currency*, Name*, Source, Exchange type*, Configuration, Contact person, SIC', async ({ page }) => {
    const main = page.locator('main');
    for (const l of ['Date', 'Agent', 'Currency', 'Name', 'Exchange type']) await expect(main.locator('label:visible', { hasText: new RegExp(`^${l}\\s*\\*$`) }).last(), `${l} *`).toBeVisible();
    for (const l of ['Valid Until', 'Source', 'Contact person name', 'SIC']) await expect(main.locator('label:visible', { hasText: new RegExp(`^${l}$`) }).last(), l).toBeVisible();
    for (const t of ['Configuration', 'Pax', 'Escorts', 'Driver', 'Guide', 'Additional']) await expect(main.getByText(t, { exact: true }).last(), t).toBeVisible();
    for (const b of ['No SIC', 'SIC']) await expect(visible(page.getByRole('button', { name: b, exact: true })), b).toBeVisible();
  });

  test('TC-QT-11: Currency stays locked until an agent is chosen; Source is "Build Now"; Date is today and Valid Until one week later', async ({ page }) => {
    await expect(combo(page, 'Select an agent first')).toBeDisabled();
    await expect(combo(page, 'Source')).toHaveValue('Build Now');
    const [from, until] = await page.getByPlaceholder('DD MMM YYYY').evaluateAll(i => i.map(x => (x as HTMLInputElement).value));
    const today = new Date(); today.setHours(0, 0, 0, 0);
    expect(new Date(from).getTime(), `Date ${from}`).toBe(today.getTime());
    expect(Math.round((new Date(until).getTime() - new Date(from).getTime()) / 864e5), `Valid Until ${until}`).toBe(7);
  });

  test('TC-QT-12: Empty Save - Agent, Currency, Name and Exchange type are required; nothing is sent', async ({ page }) => {
    await save(page).click();
    for (const m of ['Agent is required', 'Currency is required', 'Name is required', 'Exchange type is required']) await expect(page.getByText(m, { exact: true }).first(), m).toBeVisible();
    expect(blocked).toEqual([]);
  });

  test('TC-QT-13: Exchange type offers the company\'s rates; Source offers Build Now / Existing Quote / Artificial Intelligence', async ({ page }) => {
    expect(await pick(page, 'Exchange type')).toContain('Corporate Rate');
    expect(await pick(page, 'Source')).toEqual(['Build Now', 'Existing Quote', 'Artificial Intelligence']);
  });

  test('TC-QT-14: Pax starts at 2 with Escorts / Driver / Guide 0', async ({ page }) => {
    const n = await page.locator('main input:visible').evaluateAll(i => i.map(x => x as HTMLInputElement).filter(x => !x.placeholder && !x.getAttribute('aria-label')).map(x => x.value));
    expect(n.slice(-4), 'Pax, Escorts, Driver, Guide').toEqual(['2', '0', '0', '0']);
  });

  test('TC-QT-15: Agent list finds an approved agent but never a Blocked one', async ({ page }) => {
    const agent = combo(page, 'Agent');
    await agent.click();
    await agent.fill(QT.agent);
    await expect(page.getByRole('option').filter({ hasText: QT.agent }).first(), 'an approved agent is offered').toBeVisible({ timeout: 20_000 });
    await agent.fill(BLOCKED_AGENT);
    await page.waitForTimeout(3000);
    expect((await page.getByRole('option').allInnerTexts()).filter(s => s.includes(BLOCKED_AGENT)), 'BUG-107: Blocked agents must not be offered for a new quote').toEqual([]);
  });

  test('TC-QT-16: Cancel goes back to the list and saves nothing', async ({ page }) => {
    await visible(page.locator('main').getByRole('button', { name: 'Cancel', exact: true })).click();
    await expect(page).toHaveURL(/\/quotes$/, { timeout: 20_000 });
  });
});

const tab = (page: Page, t: string) => page.getByRole('tab').filter({ hasText: new RegExp('^' + t), visible: true }).first();
/** the visible text of the open quote (the list stays behind it in the same page) */
const record = async (page: Page, ref: string) => { const t = clean(await page.locator('main').innerText()); const i = t.indexOf(ref + ' ·'); return i < 0 ? '' : t.slice(i); };
const openQuote = async (page: Page, x: { ref: string; path: string }) => {
  await page.goto(x.path);
  await expect(tab(page, 'Summary')).toBeVisible({ timeout: 90_000 });
  await expect.poll(() => record(page, x.ref), { timeout: 30_000 }).toMatch(/Total AED [\d,.]+/);
};

test.describe(`Quotes - ${QT.ref}`, () => {
  let blocked: string[];
  test.beforeEach(async ({ page }) => { blocked = await blockWrites(page); await openQuote(page, QT); });
  test.afterEach(() => expect(blocked, 'nothing may be saved').toEqual([]));
  /** rows of the last visible table that has this column */
  const table = async (page: Page, column: string) => {
    const t = page.locator('main table:visible').filter({ hasText: column }).last();
    await expect(t.locator('tbody tr').first()).toBeVisible({ timeout: 20_000 });
    return (await t.locator('tr').evaluateAll(rs => rs.map(r => Array.from(r.querySelectorAll('td')).map(td => (td as HTMLElement).innerText)))).map(r => r.map(clean)).filter(r => r.length);
  };

  test('TC-QT-20: Header - name, version, Accepted, agent, steps Draft > Published > Quoted > Re-quoted > Accepted > Booked; a booked quote can only be copied', async ({ page }) => {
    const main = page.locator('main');
    await expect(main.getByText(QT.name).last()).toBeVisible();
    const t = await record(page, QT.ref);
    expect(t).toContain(`${QT.ref} · Quoted 23 Dec 2026 · Build Now · Converted to ${QT.reservation}`);
    expect(t).toContain(QT.agent);
    expect(t).toContain('Draft Published Quoted Re-quoted Accepted Booked');
    expect(t).toContain('This quote is already booked. Make changes on its reservation, or copy the quote to start a new one.');
    for (const b of [`Open Reservation ${QT.reservation}`, 'Document', 'Preview']) await expect(visible(page.getByRole('button', { name: b, exact: true })), b).toBeVisible();
    await expect(visible(page.getByRole('button', { name: 'Copy quote' }))).toBeVisible();
    await expect(main.locator('button:visible').filter({ hasText: /^(Edit|Send to Customer)$/i }), 'no Edit or Send on a booked quote').toHaveCount(0);
  });

  test('TC-QT-21: Tabs Summary / Itinerary / Pricing / Follow-ups / Versions / History with their counts', async ({ page }) => {
    const names = (await page.getByRole('tab').filter({ visible: true }).allInnerTexts()).map(clean);
    for (const t of ['Summary', `Itinerary ${QT.services}`, 'Pricing', 'Follow-ups', `Versions ${QT.versions}`, 'History']) expect(names, t).toContain(t);
  });

  test('TC-QT-22: Summary - travel dates, party, services, total, margin and % of sell, source, contact, version, reservation', async ({ page }) => {
    const t = await record(page, QT.ref);
    expect(t).toContain(`Travel 18 – 23 Apr 2027 5 nights Party ${QT.pax} pax No escorts or crew Services ${QT.services} services Converted to ${QT.reservation}`);
    expect(t).toContain(`Total AED ${fmt(QT.total)}`);
    const m = t.match(/Margin AED ([\d,.]+) ([\d.]+)% of sell/)!;
    expect(money(m[2]), 'margin % = margin / total').toBe(Math.round(money(m[1]) / QT.total * 1000) / 10);
    for (const x of ['Source Build Now', `Contact person ${QT.contact}`, `Version V${QT.versions}`, `Reservation ${QT.reservation}`, 'Currency UAE Dirham', 'Exchange type Corporate Rate']) expect(t, x).toContain(x);
  });

  test('TC-QT-23: Itinerary - hotel and 3 activities; footer cost, margin and sell add up and equal the quote total', async ({ page }) => {
    await tab(page, 'Itinerary').click();
    // [dates, pax, type, city, partner, product, meal, cost, sell, status, actions]
    const lines = (await table(page, 'Pax / Rooms')).filter(c => c.length > 8);
    expect(lines).toHaveLength(QT.services);
    expect(lines.map(c => c[2]).sort()).toEqual(['Activity', 'Activity', 'Activity', 'Hotel']);
    expect(lines.map(c => c[0])).toEqual(['18 – 23 Apr · 5N', 'Mon 19 Apr', 'Tue 20 Apr', 'Wed 21 Apr']);
    for (const c of lines) expect(money(c[1]), `travellers of ${c[5]}`).toBe(QT.pax);
    const foot = (await record(page, QT.ref)).match(/Total Cost ([\d,.]+) Margin ([\d,.]+) Total Sell ([\d,.]+)/);
    expect(foot, 'footer').not.toBeNull();
    const [cost, margin, sell] = foot!.slice(1).map(money);
    expect([cost, sell], 'footer = sum of the lines').toEqual([sum(lines.map(c => money(c[7]))), sum(lines.map(c => money(c[8])))]);
    expect(margin, 'margin = sell - cost').toBe(round2(sell - cost));
    expect(sell).toBe(QT.total);
  });

  test('TC-QT-24: Pricing - Base + Taxes = Sell, Margin = Sell - Cost, Margin % per line; the Total line adds up', async ({ page }) => {
    await tab(page, 'Pricing').click();
    const rows = (await table(page, 'Margin %')).filter(c => c.length >= 7).map(c => { const [base, taxes, sell, cost, margin, pct] = c.slice(-6).map(x => x === '—' ? 0 : money(x)); return { product: c.find(x => x) ?? '', base, taxes, sell, cost, margin, pct }; });
    const total = rows.pop()!;
    expect(total.product).toBe('Total · AED');
    expect(rows).toHaveLength(QT.services);
    for (const l of [...rows, total]) {
      expect(round2(l.base + l.taxes), `base + taxes of ${l.product}`).toBe(l.sell);
      expect(round2(l.sell - l.cost), `margin of ${l.product}`).toBe(l.margin);
      expect(l.pct, `margin % of ${l.product}`).toBe(Math.round(l.margin / l.sell * 1000) / 10);
    }
    for (const k of ['base', 'taxes', 'sell', 'cost', 'margin'] as const) expect(sum(rows.map(l => l[k])), `total ${k}`).toBe(total[k]);
    expect(total.sell).toBe(QT.total);
  });

  test('TC-QT-25: Pricing - Complete breakup: base fare + taxes & fees = grand total; margin = grand total - total cost', async ({ page }) => {
    await tab(page, 'Pricing').click();
    await expect.poll(() => record(page, QT.ref), { timeout: 20_000 }).toContain('Complete breakup');
    const t = await record(page, QT.ref);
    const b = t.slice(t.indexOf('Complete breakup'));
    const val = (label: string) => money(b.match(new RegExp(label.replace(/[().&]/g, '\\$&') + ' AED ([\\d,.]+)'))![1]);
    const base = val('Total base fare'), tax = val('Total taxes & fees'), grand = val('Grand total'), cost = val('Total cost (incl. cost tax)'), margin = val('Margin');
    console.log({ base, tax, grand, cost, margin });
    expect(round2(base + tax)).toBe(grand);
    expect(round2(grand - cost)).toBe(margin);
    expect(grand).toBe(QT.total);
  });

  test('TC-QT-26: Follow-ups show who called, the outcome and the next date; Versions keep services, total and margin of each version', async ({ page }) => {
    await tab(page, 'Follow-ups').click();
    const f = await table(page, 'Recorded by');
    expect(f).toHaveLength(1);
    expect(f[0].slice(0, 4)).toEqual(['23 Dec 2026', 'Open', '28 Dec 2026', 'Amrat']);
    expect(f[0][4]).toContain(QT.contact);
    await tab(page, 'Versions').click();
    const v = await table(page, 'Remarks');
    expect(v.map(c => c[0])).toEqual(['V4', 'V3', 'V2', 'V1']);
    expect(v.find(c => c[0] === 'V1')!.slice(2, 5)).toEqual(['3', 'AED 7,625.88', 'AED 1,117.98']);
    expect(v.find(c => c[0] === 'V2')!.slice(2, 5), 'the version the client accepted = the quote').toEqual([String(QT.services), `AED ${fmt(QT.total)}`, 'AED 1,239.78']);
  });

  test('TC-QT-27: History lists the documents and who created / updated the quote, its services and versions', async ({ page }) => {
    await tab(page, 'History').click();
    await expect.poll(() => record(page, QT.ref), { timeout: 20_000 }).toMatch(/Status Quoted Accepted/);
    const t = await record(page, QT.ref);
    for (const x of ['Quote document Printed / PDF', 'saved version 4', 'created service', 'Stage Published Booked']) expect(t, x).toContain(x);
  });

  test('TC-QT-28: History shows readable values (no internal ids like "Quote -9223372036854774807", no raw JSON)', async ({ page }) => {
    await tab(page, 'History').click();
    await expect(page.locator('main').getByText(/created service/).first()).toBeVisible({ timeout: 20_000 });
    const t = await record(page, QT.ref);
    expect(t, 'BUG-108: internal number instead of the quote').not.toMatch(/-?9223372036854\d+/);
    expect(t, 'raw JSON').not.toMatch(/\{"|"itemId"/);
  });

  test('TC-QT-30: "Open Reservation 000828" opens the reservation made from this quote with the same total', async ({ page }) => {
    await visible(page.getByRole('button', { name: `Open Reservation ${QT.reservation}` })).click();
    await expect(page).toHaveURL(/\/reservations\/\d+/, { timeout: 30_000 });
    await expect.poll(() => record(page, QT.reservation), { timeout: 60_000 }).toContain(`Total AED ${fmt(QT.total)}`);
    expect(await record(page, QT.reservation)).toContain(`From ${QT.name}`);
  });
});

test('TC-QT-29: Document - services, Price per service, Include alternatives; Print, Download PDF and E-mail; Cancel', async ({ page }) => {
  const blocked = await blockWrites(page);
  await openQuote(page, QT);
  await visible(page.getByRole('button', { name: 'Document', exact: true })).click();
  const d = openDialog(page);
  await expect(d).toContainText('Quote Document', { timeout: 20_000 });
  for (const t of ['Services', 'Price per service', 'Include alternatives']) await expect(d.getByText(t, { exact: true }).first(), t).toBeVisible();
  for (const b of ['Print', 'Download PDF', 'E-mail']) await expect(d.getByRole('button', { name: b, exact: true }), b).toBeVisible();
  await d.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(d).toBeHidden();
  // the preview itself is asked for with a POST, which the safety block stops
  expect(blocked.filter(u => !/document|preview/i.test(u)), 'nothing may be saved').toEqual([]);
  console.log('preview call: ' + JSON.stringify(blocked));
});

test(`TC-QT-31: ${OPEN.ref} is still open - Edit, Document, Preview, Send to Customer; products, follow-ups and versions can be added`, async ({ page }) => {
  const blocked = await blockWrites(page);
  await openQuote(page, OPEN);
  const has = async (b: string) => expect(page.locator('main button:visible').filter({ hasText: new RegExp(`^${b}$`, 'i') }).first(), b).toBeVisible({ timeout: 20_000 });
  for (const b of ['Edit', 'Document', 'Preview', 'Send to Customer']) await has(b);
  await tab(page, 'Itinerary').click();
  await has('Add Product');
  await tab(page, 'Follow-ups').click();
  await has('Add Follow-up');
  await tab(page, 'Versions').click();
  await has('Save Version');
  expect(blocked, 'nothing may be saved').toEqual([]);
});
