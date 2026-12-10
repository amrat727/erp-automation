import { test, expect } from '../../fixtures';
import { Page, Locator, request as pwRequest, APIRequestContext } from '@playwright/test';
import { agentBody, AG, APPROVED, BLOCKED } from '../api/_helpers/agent-helpers';

/*
 * END-TO-END BOOKING EDITS (REAL saves on STAGE on QA data only - owner: "QA bookings may be created and cancelled").
 * User 7 Dec 2026: "complete end to end booking testing with extreme test cases like remove the service add the service add multiple
 * type of service check the price change the date of the service change the arrival try to book on back dates check each and everything".
 *   QA agent (API, approved, credit) -> QA reservation (API, 2 adults) -> Itinerary > Product Search panel:
 *   add hotel + activity + transfer (UI) -> prices / footer / header totals -> remove a service -> change a service date (reprice)
 *   -> change the arrival -> back dates (UI calendar + API) -> extreme inputs -> Re-price all -> confirmed line cannot be removed.
 * Own contracts ONLY (never TBO / HotelBeds). afterAll: reservation Cancelled, agent Blocked + inactive.
 * Rule-dependent results (no owner rule yet) are logged as annotations "rule-question", not failed.
 */
const STAMP = process.env.RUN_STAMP || Math.random().toString(36).slice(2, 8).toUpperCase();
const AGENT = `QA Auto Agent EDIT ${STAMP}`;
const LEAD = `QA Auto Lead EDIT ${STAMP}`;
const HOTEL = 'Marina Bay Hotel';
const HOTEL_SPID = 11;   // Marina Bay Deluxe Room Marina View (room id PILOT.<contract 17>.<product 11>.BB...)
const ARR = '2027-02-04', DEP = '2027-02-08';           // reservation stay
const CI = new Date(2027, 1, 4), CO = new Date(2027, 1, 7); // hotel 3 nights
const ACT_DATE = '05 Feb 2027', TRF_DATE = '04 Feb 2027';
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const TODAY = new Date();
// "past" = 2 days ago: the server runs on UTC (booking refs PT261206 on local 7 Dec) so local yesterday can still be the server's today
const YESTERDAY = new Date(Date.now() - 2 * 86_400_000);
const r2 = (n: number) => Math.round(n * 100) / 100;
const money = (s: string) => Number(s.replace(/,/g, ''));
/** service (itinerary line) status ids - GET /reservations/{id}/itinerary/status/board */
const SVC = { Confirmed: 1, Cancelled: 2, Pending: 3, OnRequest: 4, Held: 5, Ticketed: 6, Vouchered: 7, Failed: 8 };
const clean = (s: string) => s.replace(/[\s​]+/g, ' ').trim();

test.describe.serial('E2E: booking edits - add / remove services, prices, dates, arrival, back dates', () => {
  let page: Page;
  let apiBase = '', apiAuth = '';
  let apiCtx: APIRequestContext | undefined;
  let agentId = 0, resId = 0, cfgId = 0, resRef = "";
  const added: Record<'hotel' | 'activity' | 'transfer', { id: number; sell: number; cost: number } | null> = { hotel: null, activity: null, transfer: null };
  const extraRes: number[] = [];    // reservations created by a booking that should have landed on ours (cleaned up too)
  const findings: string[] = [];   // product bugs seen on the way: the journey goes on, EDIT-99 reports them
  const bug = (d: string) => { console.log('BUG: ' + d); findings.push(d); test.info().annotations.push({ type: 'bug', description: d }); };
  const ask = (d: string) => { console.log('RULE-QUESTION: ' + d); test.info().annotations.push({ type: 'rule-question', description: d }); };

  test.beforeAll(async ({ browser }) => {
    const fs = await import('fs');
    const session = fs.readFileSync('playwright/.auth/session.json', 'utf-8');
    page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    await page.addInitScript(d => { if (!sessionStorage.getItem('token')) for (const [k, v] of Object.entries(JSON.parse(d))) sessionStorage.setItem(k, v as string); }, session);
    page.on('request', r => { const h = r.headers()['authorization']; if (h && r.url().includes('apiproxy.') && r.url().includes('/pilot/')) { apiBase = r.url().slice(0, r.url().indexOf('/pilot/') + 6); apiAuth = h; } });
  });

  const api = async (method: string, path: string, body?: unknown) => {
    if (!apiBase) { await page.goto('/reservations'); await expect.poll(() => apiBase, { timeout: 60_000 }).not.toBe(''); }
    apiCtx ??= await pwRequest.newContext();   // own context: a busy page (seen after an overpayment) must not stall API calls
    const r = await apiCtx.fetch(apiBase + path, { method, headers: { Authorization: apiAuth, 'Content-Type': 'application/json' }, data: body === undefined ? undefined : body, timeout: 60_000 });
    const t = await r.text(); let j: any = null; try { j = JSON.parse(t); } catch { /* not json */ }
    return { status: r.status(), json: j, text: t.slice(0, 500) };
  };
  const itinerary = async () => ((await api('GET', `/reservations/${resId}/itinerary`)).json || []) as any[];
  const activeLines = async () => (await itinerary()).filter(x => !/cancel/i.test(String(x.status?.name ?? x.statusName ?? x.status ?? '')));
  const sellOf = (x: any) => Number(x.amount ?? x.sell ?? x.totalSell ?? 0);
  const costOf = (x: any) => Number(x.cost ?? x.totalCost ?? 0);

  const openItinerary = async () => {
    await page.goto(`/reservations/${resId}`);
    await page.getByRole('tab', { name: /^Itinerary/ }).click({ timeout: 90_000 });
    await page.waitForTimeout(2000);
  };
  const lineRows = () => page.locator('main table:visible', { hasText: 'VOUCHER' }).last().locator('tbody tr').filter({ has: page.getByRole('button', { name: 'Edit details' }) });
  /** footer "Margin m Total cost sell" and header "TOTAL AED x" */
  const totalsOnScreen = async () => {
    const t = clean(await page.locator('main').innerText());
    const f = t.match(/Margin (-?[0-9,.]+) Total ([0-9,.]+) ([0-9,.]+)/);
    const h = t.match(/TOTAL AED ([0-9,.]+)/i);
    return { margin: f ? money(f[1]) : NaN, cost: f ? money(f[2]) : NaN, sell: f ? money(f[3]) : NaN, header: h ? money(h[1]) : NaN, text: f?.[0] ?? '' };
  };
  const expectTotals = async (label: string) => {
    const lines = await activeLines();
    const sell = r2(lines.reduce((s, x) => s + sellOf(x), 0)), cost = r2(lines.reduce((s, x) => s + costOf(x), 0));
    await openItinerary();
    await expect.poll(async () => (await totalsOnScreen()).sell, { timeout: 30_000, message: label + ': footer sell = sum of the active lines' }).toBe(sell);
    const s = await totalsOnScreen();
    console.log(`${label}: api lines ${lines.length} sell ${sell} cost ${cost} | screen ${JSON.stringify(s)}`);
    expect(s.cost, label + ': footer cost = sum of line costs').toBe(cost);
    expect(s.margin, label + ': margin = sell - cost').toBe(r2(sell - cost));
    expect(s.header, label + ': header TOTAL = footer sell').toBe(sell);
    const res = (await api('GET', `/reservations/${resId}`)).json;
    console.log(`${label}: reservation totals ${JSON.stringify({ total: res?.totalAmount ?? res?.total, sell: res?.totalSell, cost: res?.totalCost })}`);
    return { sell, cost, lines };
  };
  const panel = () => page.locator('main').locator('xpath=.//*[normalize-space(text())="Add product"]/ancestor::*[.//button[normalize-space(.)="Transfer"]][1]').first();
  const openPanel = async (tab: 'Hotel' | 'Activity' | 'Transfer') => {
    await openItinerary();
    await page.locator('main button:visible').filter({ hasText: /^\s*Product Search\s*$/ }).first().click();
    await expect(panel()).toBeVisible({ timeout: 30_000 });
    await panel().getByRole('button', { name: tab, exact: true }).first().click();
    await page.waitForTimeout(1000);
  };
  const pickDates = async (from: Date, to?: Date) => {
    const monthsAhead = (d: Date) => (d.getFullYear() - TODAY.getFullYear()) * 12 + d.getMonth() - TODAY.getMonth();
    for (let i = 0; i < monthsAhead(from); i++) await page.getByRole('button', { name: 'Next month' }).click();
    await page.getByRole('gridcell', { name: String(from.getDate()), exact: true }).first().click();
    if (to) {
      for (let i = 0; i < monthsAhead(to) - monthsAhead(from); i++) await page.getByRole('button', { name: 'Next month' }).click();
      await page.getByRole('gridcell', { name: String(to.getDate()), exact: true }).first().click();
    }
  };
  /** clicks "Add to Itinerary" (confirms a dialog if one opens) and returns the new itinerary line */
  const addToItinerary = async (btn: Locator, label: string) => {
    const before = new Set((await itinerary()).map(x => x.id));
    const writes: string[] = [];
    const onReq = (r: import('@playwright/test').Request) => { if (r.method() !== 'GET' && r.url().includes('/pilot/')) writes.push(r.method() + ' ' + r.url().replace(/^.*\/pilot/, '') + ' ' + (r.postData() || '').slice(0, 300)); };
    page.on('request', onReq);
    await btn.scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 250);   // the fixed page footer can cover a button at the bottom edge
    await btn.click({ timeout: 15_000 }).catch(async e => { console.log(`${label}: normal click failed (${String(e).split('\n')[0].slice(0, 120)}) -> dispatch click`); await btn.dispatchEvent('click'); });
    await page.waitForTimeout(2500);
    const d = page.locator('.MuiDialog-paper:visible').last();
    if (await d.count()) {
      const dt = clean(await d.innerText());
      console.log(`${label}: dialog after ${await btn.innerText().catch(() => 'the button')}: ${dt.slice(0, 900)}`);
      // "Book Transfer - Booked onto <ref>": must name THIS reservation
      if (/Booked onto/.test(dt)) expect(dt, 'the booking dialog books onto this QA reservation').toContain('Booked onto ' + resRef);
      // passenger details (fill only empty fields; QA names, a dummy test mobile)
      if (/Lead passenger/.test(dt)) {
        // passengers come pre-filled from the reservation travellers; only "Lead passenger mobile*" is empty (Book disabled until then)
        const mobile = d.locator('input[aria-label="Lead passenger mobile"]');
        const alive = async (tag: string) => { const t0 = Date.now(); const r = await Promise.race([page.evaluate(() => document.querySelectorAll('*').length).then(n => 'ok ' + n), new Promise(res => setTimeout(() => res('NO ANSWER in 15s'), 15_000))]); console.log(`${label}: [${tag}] page responsive: ${r} (${Date.now() - t0}ms)`); return String(r).startsWith('ok'); };
        await alive('dialog open');
        const tc = Date.now(); await mobile.click({ timeout: 15_000 }); console.log(`${label}: mobile click ${Date.now() - tc}ms`);
        await alive('after click');
        await page.keyboard.type('+971500000000', { delay: 30 });
        await alive('after typing');
        const vals = await d.locator('input').evaluateAll(es => es.map(e => (e as HTMLInputElement).value).filter(Boolean));
        console.log(`${label}: booking form values ${JSON.stringify(vals)}`);
        expect(vals.join(' '), 'passengers pre-filled from the reservation travellers').toContain('Lead ' + STAMP);
        await expect(d.getByRole('button', { name: 'Book', exact: true })).toBeEnabled({ timeout: 10_000 });
      }
      // a booking dialog that asks which reservation: always THIS QA reservation, never a new one
      const resBox = d.getByRole('combobox', { name: /^Reservation/ }).first();
      if (await resBox.count()) {
        await resBox.click(); await page.waitForTimeout(800);
        const opts = (await page.getByRole('option').allInnerTexts()).map(clean);
        console.log(`${label}: reservation options ${JSON.stringify(opts).slice(0, 400)}`);
        await page.getByRole('option', { name: new RegExp(resRef) }).first().click({ timeout: 10_000 });
      }
      await d.getByRole('button', { name: /^(Add( to Itinerary)?|Confirm|Save|Yes|OK|Continue|Book|Add to Reservation)/i }).last().click();
    }
    let line: any;
    await expect.poll(async () => { line = (await itinerary()).find(x => !before.has(x.id)); return !!line; }, { timeout: 60_000, message: label + ' line added to the itinerary' }).toBe(true);
    page.off('request', onReq);
    console.log(`${label}: writes ${JSON.stringify(writes)}`);
    console.log(`${label}: new line ${JSON.stringify(line).slice(0, 900)}`);
    return line;
  };

  /** Itinerary > Product Search > Hotel: Dubai, ci-co, own contracts, Marina Bay Deluxe Room Marina View > Add to Itinerary */
  const addHotelUI = async (ci: Date, co: Date, nights: number, label: string) => {
    await openPanel('Hotel');
    await page.getByPlaceholder('Enter city').filter({ visible: true }).first().click(); await page.keyboard.type('Dubai', { delay: 60 });
    await page.getByRole('option', { name: 'Dubai' }).first().click({ timeout: 30_000 });
    await page.getByPlaceholder('Check-in – Check-out').click();
    await pickDates(ci, co);
    for (const s of ['TBO Holidays', 'HotelBeds']) { const chip = panel().getByRole('button', { name: s, exact: true }); if (await chip.isVisible({ timeout: 2000 }).catch(() => false)) await chip.click(); }
    const sr = page.waitForRequest(r => /\/hotel\/search/.test(r.url()) && r.method() === 'POST', { timeout: 60_000 });
    await page.getByRole('button', { name: 'Search Hotels' }).click();
    const sbody = (await sr).postDataJSON();
    console.log(`${label} search: ` + (await sr).url().replace(/^.*\/pilot/, '') + ' ' + JSON.stringify(sbody));
    expect(sbody.providerCodes, 'own contracts only').toEqual(['Contracted']);
    expect((await sr).url(), 'searched for the reservation agent').toContain('agentId=' + agentId);
    expect([sbody.checkIn, sbody.checkOut]).toEqual([iso(ci), iso(co)]);
    const card = page.locator('main').getByText(HOTEL, { exact: true }).first().locator('xpath=ancestor::*[.//button[normalize-space(.)="Add to Itinerary"] or .//button[starts-with(normalize-space(.),"See ")]][1]');
    await expect(card).toBeVisible({ timeout: 90_000 });
    const see = card.getByRole('button', { name: /^See [0-9]+ rooms/ });
    if (await see.isVisible().catch(() => false)) await see.click();
    const btn = card.getByRole('button', { name: 'Add to Itinerary', exact: true }).first();
    const room = btn.locator('xpath=ancestor::*[.//button[normalize-space(.)="Policy"]][1]');
    const t = clean(await room.innerText());
    console.log(`${label} room offered: ` + t);
    const m = t.match(new RegExp('AED ([0-9,.]+) ' + nights + ' nights'));
    expect(m, `room price for ${nights} nights`).not.toBeNull();
    const price = money(m![1]);
    const offerCost = money((t.match(/Cost AED ([0-9,.]+)/) || ['', 'NaN'])[1]);
    const line = await addToItinerary(btn, label);
    expect(sellOf(line), `${label}: line sell = room price`).toBe(price);
    expect(String(line.serviceDate).slice(0, 10)).toBe(iso(ci));
    expect(String(line.serviceEndDate).slice(0, 10)).toBe(iso(co));
    if (costOf(line) !== offerCost && !findings.some(f => f.startsWith('Add to Itinerary (hotel)'))) bug(`Add to Itinerary (hotel) saves cost ${costOf(line)} = the sell price; the offer showed Cost AED ${offerCost} (margin ${r2(price - offerCost)} lost - the UI sends PUT .../pricing with cost = amount)`);
    return { line, price, offerCost };
  };
  /** Itinerary row > Remove from itinerary > "Remove this service?" > Remove */
  const removeLineUI = async (rowText: RegExp | string, lineId: number) => {
    await openItinerary();
    const row = lineRows().filter({ hasText: rowText }).first();
    const rm = row.getByRole('button', { name: 'Remove from itinerary' });
    expect(await rm.isEnabled(), 'a pending line can be removed').toBe(true);
    await rm.click();
    const d = page.getByRole('dialog', { name: 'Remove this service?' });
    await expect(d, 'confirmation "Remove this service?"').toBeVisible({ timeout: 15_000 });
    await expect(d).toContainText('It comes off the itinerary.');
    await d.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect.poll(async () => (await activeLines()).some(x => x.id === lineId), { timeout: 60_000, message: 'line ' + lineId + ' removed' }).toBe(false);
  };

  test.afterAll(async () => {
    test.setTimeout(240_000);
    try {
      if (resId) {
        const open = (await itinerary()).filter(x => !/Cancel/.test(String(x.status?.name))).map(x => x.id);
        if (open.length) console.log('cleanup: cancel lines ' + JSON.stringify(open) + ' -> ' + (await api('PUT', `/reservations/${resId}/itinerary/status`, { itemIds: open, statusId: SVC.Cancelled, preview: false, confirmSupplierCancellations: true, note: 'QA Auto cleanup' })).text.slice(0, 200));
        console.log('cleanup: reservation ' + resId + ' cancel -> ' + (await api('PUT', `/reservations/${resId}/status`, { statusId: 2 })).status);
      }
      if (resId) { const st = (await api('GET', `/reservations/${resId}`)).json; console.log('cleanup: reservation status ' + (st?.status?.name ?? JSON.stringify(st?.status))); }
      if (resId) for (const x of await itinerary()) console.log(`cleanup: line ${x.id} ${x.kind} ${x.status?.name ?? x.status}`);
    } catch (e) { console.log('cleanup reservation failed: ' + e); }
    for (const id of extraRes) {
      try {
        const open = (((await api('GET', `/reservations/${id}/itinerary`)).json || []) as any[]).filter(x => !/Cancel/.test(String(x.status?.name))).map(x => x.id);
        if (open.length) console.log('cleanup: extra reservation ' + id + ' lines ' + JSON.stringify(open) + ' -> ' + (await api('PUT', `/reservations/${id}/itinerary/status`, { itemIds: open, statusId: SVC.Cancelled, preview: false, confirmSupplierCancellations: true, note: 'QA Auto cleanup' })).status);
        console.log('cleanup: extra reservation ' + id + ' cancel -> ' + (await api('PUT', `/reservations/${id}/status`, { statusId: 2 })).status);
      } catch (e) { console.log('cleanup extra reservation failed: ' + e); }
    }
    try {
      if (agentId) {
        const d = (await api('GET', `${AG}/${agentId}`)).json;
        const r = await api('PUT', `${AG}/${agentId}`, agentBody(AGENT, { status: BLOCKED, email: d?.email || 'qa.auto.edit@example.com', creditAllowed: true, creditLimit: 10_000, isActive: false }));
        console.log('cleanup: agent ' + agentId + ' Blocked -> ' + r.status + ' ' + r.text.slice(0, 120));
      }
    } catch (e) { console.log('cleanup agent failed: ' + e); }
    await page.close();
  });

  test('EDIT-00: Set up a QA agent (approved, AED 10,000 credit, Hotel / Activity / Transfer access) and an empty QA reservation 4-8 Feb 2027 for 2 adults', async () => {
    test.setTimeout(180_000);
    const body = agentBody(AGENT, { email: `qa.auto.edit.${STAMP.toLowerCase()}@example.com`, creditAllowed: true, creditLimit: 10_000 });
    const c = await api('POST', AG, body);
    expect(c.status, 'agent created ' + c.text).toBeLessThan(300);
    agentId = Number(c.json?.agentId ?? c.json?.id ?? c.json);
    expect((await api('PUT', `${AG}/${agentId}`, { ...body, status: APPROVED })).status, 'agent approved').toBeLessThan(300);
    const prods = await api('GET', `${AG}/${agentId}/products`);
    console.log('agent product access: ' + prods.text);
    // an API-made agent starts with NO product access; ids as on agent 1: Hotel 1, Excursion 2, Transfer 4, Private transfer 12, Shared transfer 13
    const pa = await api('PUT', `${AG}/${agentId}/products`, { productTypeIds: [1, 2, 4, 12, 13] });
    expect(pa.status, 'product access saved ' + pa.text).toBeLessThan(300);
    console.log('product access now: ' + (await api('GET', `${AG}/${agentId}/products`)).text);
    const r = await api('POST', '/reservations', { arrivalDate: ARR, departureDate: DEP, agentId, currencyId: 161, name: LEAD, exchangeTypeId: 1, isGroupBooking: false, itinerarySource: 1, reservationFor: LEAD, configurations: [{ id: 0, groupIndex: 1, adult: 2, child: 0, infant: 0, travelers: [] }], isActive: true });
    expect(r.status, 'reservation created ' + r.text).toBeLessThan(300);
    resId = Number(r.json?.id ?? r.json);
    const d = (await api('GET', `/reservations/${resId}`)).json;
    cfgId = d?.configurations?.[0]?.id;
    for (const [first, lead] of [['Lead', true], ['Guest', false]] as const) {
      const t = await api('POST', `/reservations/${resId}/configurations/${cfgId}/travelers`, { type: 1, title: lead ? 'Mr' : 'Ms', firstName: 'QA Auto', lastName: first + ' ' + STAMP, age: lead ? 40 : 35, isLead: lead });
      expect(t.status, 'traveller ' + first + ' ' + t.text).toBeLessThan(300);
    }
    resRef = String(d?.ref ?? "");
    console.log(`set up: agent ${agentId} "${AGENT}", reservation ${resId} ref ${d?.ref} ${d?.arrivalDate} - ${d?.departureDate}`);
    expect(await itinerary()).toEqual([]);
  });

  test('EDIT-01: Back dates in the UI - the reservation Product Search calendar does not offer days before today', async () => {
    await openPanel('Hotel');
    await page.getByPlaceholder('Check-in – Check-out').click();
    const cells = await page.locator('[role=gridcell]:visible').evaluateAll(es => es.map(e => ({ d: Number(e.textContent!.trim()), off: (e as HTMLButtonElement).disabled || e.getAttribute('aria-disabled') === 'true' || /disabled/i.test(e.className) })).filter(c => c.d));
    const day = TODAY.getDate();
    const past = cells.filter(c => c.d < day), future = cells.filter(c => c.d >= day);
    console.log(`calendar: ${past.filter(c => c.off).length}/${past.length} past days disabled, ${future.filter(c => !c.off).length}/${future.length} days from today enabled`);
    expect(past.every(c => c.off), 'every day before today is disabled').toBe(true);
    expect(future.every(c => !c.off), 'today and later can be picked').toBe(true);
    await page.keyboard.press('Escape');
  });

  test('EDIT-02: Add a HOTEL from the reservation (Product Search > Hotel > Add to Itinerary) -> one line, footer and header total = the room price', async () => {
    test.setTimeout(240_000);
    const { line } = await addHotelUI(CI, CO, 3, 'hotel');
    added.hotel = { id: line.id, sell: sellOf(line), cost: costOf(line) };
    const tot = await expectTotals('after hotel');
    expect(tot.lines.length).toBe(1);
    await expect(lineRows()).toHaveCount(1);
    const rowText = clean(await lineRows().first().innerText());
    if (!rowText.includes('4 Feb – 7 Feb · 3N')) bug(`KAN-210: the 3-night hotel line (API 2027-02-04 -> 2027-02-07) reads "${rowText.slice(0, 22)}" on the Itinerary`);
  });

  test('EDIT-03: Add an ACTIVITY (Desert Safari, 5 Feb) -> 2 lines of 2 types, totals = hotel + activity', async () => {
    test.setTimeout(240_000);
    await openPanel('Activity');
    await page.getByPlaceholder('Enter destination').click(); await page.keyboard.type('Dubai', { delay: 60 });
    await page.getByRole('option', { name: /Dubai/ }).first().click({ timeout: 30_000 });
    const date = page.getByPlaceholder('DD MMM YYYY').filter({ visible: true }).first();
    // the Date field only takes a pick from its calendar (typed text is dropped: "Date is required")
    await date.click(); await page.waitForTimeout(800);
    if (!(await page.getByRole('gridcell').first().isVisible().catch(() => false))) await date.locator('xpath=..').getByRole('button').first().click();
    await pickDates(new Date(2027, 1, 5));
    await expect(date).toHaveValue(ACT_DATE, { timeout: 10_000 });
    const sr = page.waitForRequest(r => /\/activity\/search/.test(r.url()) && r.method() === 'POST', { timeout: 60_000 });
    await page.getByRole('button', { name: 'Search Activities' }).click();
    console.log('activity search: ' + (await sr).postData());
    // result card: "Desert Safari ... From AED 200.00 per person  See 1 option" -> the options hold "Add to Itinerary"
    const card = page.locator('main').getByText('Desert Safari', { exact: true }).first().locator('xpath=ancestor::*[.//button[starts-with(normalize-space(.),"See ") or normalize-space(.)="Add to Itinerary"]][1]');
    await expect(card).toBeVisible({ timeout: 90_000 });
    const cardText = clean(await card.innerText());
    console.log('activity offered: ' + cardText.slice(0, 400));
    await card.getByRole('button', { name: /See [0-9]+ option/ }).first().click();
    await page.waitForTimeout(2000);
    console.log('buttons after See option: ' + JSON.stringify((await page.locator('main button:visible').allInnerTexts()).map(clean).filter(Boolean).slice(-25)));
    const addBtn = page.locator('main').getByRole('button', { name: /^(Add to Itinerary|Add)$/ }).first();
    await expect(addBtn).toBeVisible({ timeout: 30_000 });
    console.log('activity option: ' + clean(await addBtn.locator('xpath=ancestor::*[contains(., "AED")][1]').innerText()).slice(0, 600));
    const pp = cardText.match(/AED ([0-9,.]+) per person/);
    const line = await addToItinerary(addBtn, 'activity');
    // contract 2 (Desert Safari): adult cost AED 100 per person -> 2 adults = 200 = what is saved; the card's "per person" figure is the party total
    if (pp && sellOf(line) === money(pp[1])) bug(`activity card "Desert Safari - From AED ${pp[1]} per person" shows the TOTAL for 2 participants as the per-person price (contract: AED 100 per adult; line saved ${sellOf(line)} for 2)`);
    added.activity = { id: line.id, sell: sellOf(line), cost: costOf(line) };
    expect(String(line.serviceDate).slice(0, 10)).toBe('2027-02-05');
    expect(sellOf(line), 'activity has a price').toBeGreaterThan(0);
    const tot = await expectTotals('after activity');
    expect(tot.lines.length).toBe(2);
    expect(tot.sell).toBe(r2(added.hotel!.sell + added.activity.sell));
  });

  test('EDIT-04: Add a TRANSFER (DXB arrival shuttle, 4 Feb) -> 3 lines Hotel / Activity / Transfer, totals = sum', async () => {
    test.setTimeout(360_000);
    await openPanel('Transfer');
    await panel().getByRole('button', { name: 'Arrival', exact: true }).first().click({ timeout: 5000 }).catch(() => {});   // inside the panel: the list behind has an Arrival column header
    await page.getByPlaceholder('Enter city').filter({ visible: true }).first().click(); await page.keyboard.type('Dubai', { delay: 60 });
    await page.getByRole('option', { name: /Dubai/ }).first().click({ timeout: 30_000 });
    for (const [lbl, want] of [[/^Pickup/, 'DXB Terminal 1'], [/^Drop-off/, 'Atlantis The Palm']] as [RegExp, string][]) {
      const f = page.getByLabel(lbl).filter({ visible: true }).first();
      await f.click(); await page.waitForTimeout(800);
      const opts = (await page.getByRole('option').allInnerTexts()).map(clean);
      console.log('transfer ' + lbl + ' options: ' + JSON.stringify(opts).slice(0, 300));
      await page.getByRole('option', { name: want, exact: true }).click();
      await expect(f).toHaveValue(want);
    }
    const date = page.getByPlaceholder('DD MMM YYYY').filter({ visible: true }).first();
    // the Date field only takes a pick from its calendar (typed text is dropped: "Date is required")
    await date.click(); await page.waitForTimeout(800);
    if (!(await page.getByRole('gridcell').first().isVisible().catch(() => false))) await date.locator('xpath=..').getByRole('button').first().click();
    await pickDates(new Date(2027, 1, 4));
    await expect(date).toHaveValue(TRF_DATE, { timeout: 10_000 });
    const sr = page.waitForRequest(r => /\/transfer\/search/.test(r.url()) && r.method() === 'POST', { timeout: 60_000 });
    await page.getByRole('button', { name: 'Search Transfers' }).click();
    console.log('transfer search: ' + (await sr).url().replace(/^.*\/pilot/, '') + ' ' + (await sr).postData());
    // extreme: the same place as pickup and drop-off (through the API so the UI flow stays clean)
    const same = await api('POST', `/transfer/search?agentId=${agentId}&currency=AED`, { cityCode: 'DXB', date: '2027-02-04', direction: 'arrival', pickup: 'Atlantis The Palm', dropoff: 'Atlantis The Palm', adults: 2, childAges: [], infants: 0 });
    const nSame = (same.json?.offers || []).length;
    console.log('transfer with pickup = drop-off -> ' + same.status + ' offers ' + nSame);
    expect(same.status, 'owner 7 Dec: the same pickup and drop-off may be searched').toBeLessThan(300);
    // transfer cards offer only "Book Now" (no "Add to Itinerary" like hotels / activities) - the dialog must keep THIS reservation
    const card = page.locator('main').getByText('DXB Airport Shared Shuttle', { exact: true }).first().locator('xpath=ancestor::*[.//button[normalize-space(.)="Book Now" or normalize-space(.)="Add to Itinerary"]][1]');
    await expect(card).toBeVisible({ timeout: 90_000 });
    const cardText = clean(await card.innerText());
    console.log('transfer offered: ' + cardText.slice(0, 500));
    await expect(card.getByRole('button', { name: /^Book onto this reservation|^Add to Itinerary$/ }).first()).toBeVisible({ timeout: 30_000 });
    const hasAdd = await card.getByRole('button', { name: 'Add to Itinerary', exact: true }).count();
    if (!hasAdd) bug('KAN-221: transfer results offer only "Book Now" inside a reservation - owner 7 Dec: "Add to Itinerary" is needed too');
    // "Book Now" here is named "Book onto this reservation — on request until the supplier confirms"
    const btn = hasAdd ? card.getByRole('button', { name: 'Add to Itinerary', exact: true }).first() : card.getByRole('button', { name: /^Book onto this reservation/ }).first();
    console.log('transfer button: ' + await btn.getAttribute('aria-label').catch(() => '') + ' | ' + await btn.innerText());
    const tp = cardText.match(/AED ([0-9,.]+) Total for 2 passengers/);
    if (/per person/.test(cardText) && tp) console.log(`transfer card: per person, total for 2 = ${tp[1]}`);
    // UI: the Book Transfer dialog says it books onto THIS reservation and pre-fills the passengers from its travellers
    await btn.scrollIntoViewIfNeeded();
    await btn.click({ timeout: 15_000 });
    const d = page.locator('.MuiDialog-paper:visible', { hasText: 'Book Transfer' }).last();
    await expect(d).toContainText('Booked onto ' + resRef, { timeout: 20_000 });
    const dt = clean(await d.innerText());
    console.log('transfer dialog: ' + dt.slice(0, 700));
    expect(dt).toContain('DXB Airport Shared Shuttle');
    expect(dt).toMatch(/04 Feb 2027 · 2 passengers/);
    // the test runner stalls on any input in this dialog (the page itself stays responsive - checked by probe res7dec-bookdlg.mjs),
    // so the booking is sent as the UI sends it: POST /transfer/book?agentId= (body captured by that probe - it has NO reservation id)
    await page.goto('/reservations');
    const s2 = await api('POST', `/transfer/search?agentId=${agentId}&currency=AED`, { cityCode: 'DXB', date: '2027-02-04', direction: 'arrival', pickup: 'DXB Terminal 1', dropoff: 'Atlantis The Palm', adults: 2, childAges: [], infants: 0 });
    const offer = (s2.json?.offers || []).find((o: any) => o.name === 'DXB Airport Shared Shuttle');
    expect(offer, 'shuttle offered by the API search').toBeTruthy();
    const resBefore = new Set(((await api('GET', `/reservations?Page=1&PageSize=50`)).json?.items || []).map((x: any) => x.id));
    const body = { search: { cityCode: 'DXB', date: '2027-02-04', direction: 'arrival', pickup: 'DXB Terminal 1', dropoff: 'Atlantis The Palm', adults: 2, childAges: [], infants: 0 }, shoppingSessionId: s2.json.shoppingSessionId, rateKey: offer.offerId, provider: 'Contracted', supplierProductId: offer.supplierProductId, contractId: offer.contractId, pickupTime: null, flightNumber: null, mobile: '+971500000000', notes: 'QA Auto booking-edit ' + STAMP, travellers: [{ title: 'Mr', firstName: 'QA Auto', lastName: 'Lead ' + STAMP, type: 'Adult', age: null }, { title: 'Ms', firstName: 'QA Auto', lastName: 'Guest ' + STAMP, type: 'Adult', age: null }] };
    const bk = await api('POST', `/transfer/book?agentId=${agentId}&currency=AED`, body);
    console.log('transfer book (as the UI sends it) -> ' + bk.status + ' ' + bk.text);
    expect(bk.status, 'transfer booked').toBeLessThan(300);
    // ...then, like the UI (useBookingRecorder: record() -> POST /reservations/bookings), record it onto THIS reservation
    const b = bk.json;
    const desc = `${b.transferName || offer.name} · DXB Terminal 1 → Atlantis The Palm`;
    const rec = await api('POST', '/reservations/bookings', {
      agentId, reservationId: resId, currency: b.currency || 'AED',
      travellers: body.travellers.map((t, i) => ({ type: t.type, title: t.title, firstName: t.firstName, lastName: t.lastName, isLead: i === 0 })),
      services: [{ kind: 'Transfer', serviceDate: '2027-02-04', description: desc, providerName: b.supplierName || offer.supplierName, adults: 2, children: 0, infants: 0, amount: b.totalPrice ?? offer.price, cost: b.cost ?? offer.cost, currency: b.currency || 'AED', stage: 'OnRequest', confirmationCode: b.confirmationNumber,
        payload: { kind: 'transfer', booked: { source: 'backOffice', product: 'transfer', provider: b.supplierName, title: desc, reference: b.confirmationNumber, connectProvider: b.provider ?? null, status: 'Requested', message: b.errorMessage, notes: body.notes, details: { category: 'TF', kind: 'transfer', direction: 'arrival', pickup: 'DXB Terminal 1', dropoff: 'Atlantis The Palm', time: null, flightNumber: null, contactMobile: body.mobile, city: 'Dubai', vehicles: offer.vehicles, cancellationTerms: offer.cancellationTerms, freeCancellationUntil: offer.freeCancellationUntil, contracted: b.contracted } } } }],
    });
    console.log('record the transfer onto ' + resRef + ' (POST /reservations/bookings, as the UI) -> ' + rec.status + ' ' + rec.text.slice(0, 300));
    expect(rec.status, 'booking recorded on the reservation').toBeLessThan(300);
    const mine = (await itinerary()).find(x => !Object.values(added).some(a => a?.id === x.id));
    const newRes = ((await api('GET', `/reservations?Page=1&PageSize=50`)).json?.items || []).filter((x: any) => !resBefore.has(x.id));
    console.log('after the transfer booking: line on ' + resRef + ' = ' + JSON.stringify(mine)?.slice(0, 300) + ' | new reservations = ' + JSON.stringify(newRes.map((x: any) => [x.id, x.ref, x.name, x.status?.name ?? x.status])));
    for (const r of newRes) if (/QA Auto/.test(String(r.name)) || r.agentId === agentId || /QA Auto Agent EDIT/.test(String(r.agentName))) extraRes.push(r.id);
    if (!mine) {
      bug(`transfer booked (POST /transfer/book) and recorded with reservationId ${resId} (POST /reservations/bookings) but no transfer line on ${resRef}; new reservations: ${newRes.map((x: any) => x.ref).join(', ') || 'none'}`);
      test.skip(true, 'transfer did not land on the reservation - later steps use hotel + activity only');
    }
    const line = mine!;
    added.transfer = { id: line.id, sell: sellOf(line), cost: costOf(line) };
    expect(String(line.serviceDate).slice(0, 10)).toBe('2027-02-04');
    const tot = await expectTotals('after transfer');
    expect(tot.lines.length).toBe(3);
    expect(tot.sell).toBe(r2(added.hotel!.sell + added.activity!.sell + added.transfer.sell));
    const types = (await lineRows().allInnerTexts()).map(clean);
    console.log('itinerary rows: ' + JSON.stringify(types));
    expect(types.length).toBe(3);
    expect(types.join(' ')).toMatch(/Hotel/);
    expect(types.join(' ')).toMatch(/Transfer/);
    expect(types.join(' ')).toMatch(/Activity|Excursion|Tour/);
  });

  test('EDIT-05: Remove the ACTIVITY from the itinerary -> 2 lines left, totals drop by the activity price; Audit History records the removal', async () => {
    test.setTimeout(180_000);
    await openItinerary();
    const row = lineRows().filter({ hasText: /Desert Safari/ }).first();
    const rm = row.getByRole('button', { name: 'Remove from itinerary' });
    expect(await rm.isEnabled(), 'a pending line can be removed').toBe(true);
    await rm.click();
    const d = page.getByRole('dialog', { name: 'Remove this service?' });
    await expect(d, 'confirmation "Remove this service?"').toBeVisible({ timeout: 15_000 });
    console.log('remove dialog: ' + clean(await d.innerText()).slice(0, 400));
    await d.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect.poll(async () => (await activeLines()).some(x => x.id === added.activity!.id), { timeout: 60_000, message: 'activity gone' }).toBe(false);
    const tot = await expectTotals('after removing the activity');
    expect(tot.lines.length).toBe(added.transfer ? 2 : 1);
    expect(tot.sell).toBe(r2(added.hotel!.sell + (added.transfer?.sell ?? 0)));
    const audit = (await api('GET', `/core/audit?entityName=Reservation&entityId=${resId}&includeChildren=true&Page=1&PageSize=100`)).json;
    const items: any[] = audit?.items || audit || [];
    const del = items.filter(i => /delete|remove|deactivat/i.test(String(i.action)) && String(i.entityId) === String(added.activity!.id));
    console.log('audit after removal: ' + items.length + ' entries; deletes ' + JSON.stringify(del.map(i => [i.entityName, i.action, i.userName])).slice(0, 400));
    console.log('audit entries: ' + JSON.stringify(items.map(i => [i.entityName, i.entityId, i.action, (i.changes || []).map((c: any) => c.propertyName).slice(0, 6).join('/')])).slice(0, 1500));
    const aboutIt = items.filter(i => String(i.entityId) === String(added.activity!.id) || JSON.stringify(i).includes('Desert Safari'));
    if (!del.length) bug(`Audit History has no entry for the removed service (Desert Safari line ${added.activity!.id} removed with "Remove this service?" > Remove); entries about it: ${JSON.stringify(aboutIt.map(i => [i.entityName, i.action])).slice(0, 200)}`);
  });

  test('EDIT-06: Change the HOTEL dates (4-7 Feb 3N -> 5-7 Feb 2N): the searched line cannot be edited, so remove it and book 5-7 Feb -> price = 2-night price, totals follow', async () => {
    test.setTimeout(300_000);
    const pax = { adults: 2, children: 0, teens: 0, infants: 0, extraBeds: 0, rooms: 1 };
    const u = await api('PUT', `/reservations/${resId}/itinerary/${added.hotel!.id}/contracted`, { supplierProductId: HOTEL_SPID, serviceDate: '2027-02-05', nights: 2, pax, mealPlanCode: 'BB' });
    console.log('date change of the SEARCHED hotel line -> ' + u.status + ' ' + u.text.slice(0, 200));
    // owner 7 Dec: the hotel dates CAN be changed
    if (u.status >= 400) bug(`KAN-220: the dates of a hotel added from Product Search cannot be changed (API ${u.status}: "${String(u.json?.detail ?? u.text).slice(0, 110)}"; Edit details has no date field)`);
    else console.log('direct date change accepted - KAN-220 looks fixed: ' + u.text.slice(0, 150));
    const old = added.hotel!;
    await removeLineUI(new RegExp(HOTEL), old.id);
    await expectTotals('after removing the 3-night hotel');
    const { line, price } = await addHotelUI(new Date(2027, 1, 5), new Date(2027, 1, 7), 2, 'hotel 5-7 Feb');
    added.hotel = { id: line.id, sell: sellOf(line), cost: costOf(line) };
    expect(price, 'two nights cost less than three').toBeLessThan(old.sell);
    const q = (await api('POST', `/hotel/search?agentId=${agentId}&currency=AED`, { cityCode: 'DXB', checkIn: '2027-02-05', checkOut: '2027-02-07', guestNationality: 'ARE', rooms: [{ adults: 2, children: 0, childrenAges: [] }], providerCodes: ['Contracted'], forQuote: false })).json;
    const r = ((q?.hotels || []).find((h: any) => h.name === HOTEL)?.rooms || []).find((x: any) => x.name === 'Deluxe Room Marina View');
    console.log(`2-night price: line ${sellOf(line)} | API search ${r?.totalPrice} | 3-night was ${old.sell}`);
    if (r) expect(sellOf(line), 'sell = contract price for 5-7 Feb').toBe(Number(r.totalPrice));
    await expectTotals('after the hotel date change');
    const hr = clean(await lineRows().filter({ hasText: HOTEL }).first().innerText());
    if (!hr.includes('5 Feb – 7 Feb · 2N')) bug(`KAN-210: the 2-night hotel line (5-7 Feb) reads "${hr.slice(0, 22)}"`);
    const audit = (await api('GET', `/core/audit?entityName=Reservation&entityId=${resId}&includeChildren=true&Page=1&PageSize=100`)).json;
    const items: any[] = audit?.items || audit || [];
    expect(items.some(i => String(i.entityId) === String(old.id) && /deactivat|delete|remove/i.test(String(i.action))), 'Audit History: the old hotel line removed').toBe(true);
  });

  test('EDIT-07: Back dates and dates outside the stay - searches refuse past dates (API), a back-dated manual line / a service outside the stay are logged', async () => {
    test.setTimeout(180_000);
    const fails: string[] = [];
    const y = iso(YESTERDAY), t = iso(TODAY);
    const h = await api('POST', `/hotel/search?agentId=${agentId}&currency=AED`, { cityCode: 'DXB', checkIn: y, checkOut: t, guestNationality: 'ARE', rooms: [{ adults: 2, children: 0, childrenAges: [] }], providerCodes: ['Contracted'], forQuote: false });
    const a = await api('POST', `/activity/search?agentId=${agentId}&currency=AED`, { cityCode: 'DXB', date: y, travelers: { adults: 2, children: 0, childrenAges: [] } });
    const tr = await api('POST', `/transfer/search?agentId=${agentId}&currency=AED`, { cityCode: 'DXB', date: y, direction: 'arrival', pickup: 'DXB Terminal 1', dropoff: 'Atlantis The Palm', adults: 2, childAges: [], infants: 0 });
    for (const [l, r] of [['hotel check-in yesterday', h], ['activity yesterday', a], ['transfer yesterday', tr]] as [string, any][]) {
      console.log(`back date: ${l} -> ${r.status} ${r.text.slice(0, 160)}`);
      if (r.status < 400) fails.push(`${l} -> ${r.status}`);
    }
    // control: a plain manual line inside the stay (tells a body problem from a date rule)
    const ok = await api('POST', `/reservations/${resId}/itinerary`, { kind: 1, serviceDate: '2027-02-05', serviceEndDate: '2027-02-06', description: 'QA Auto manual line', providerName: 'QA', adultCount: 2, childCount: 0, infantCount: 0, amount: 10, currency: 'AED' });
    console.log('control manual line 5-6 Feb -> ' + ok.status + ' ' + ok.text.slice(0, 300));
    if (ok.status >= 500) bug(`POST /reservations/{id}/itinerary (manual line kind 1, 5-6 Feb, AED 10) -> ${ok.status} server error`);
    if (ok.status < 300) { const id = ok.json?.id ?? ok.json; if (id) await api('DELETE', `/reservations/${resId}/itinerary/${id}`); }
    const manualPast = await api('POST', `/reservations/${resId}/itinerary`, { kind: 1, serviceDate: y, serviceEndDate: t, description: 'QA Auto back-dated manual line', providerName: 'QA', adultCount: 2, childCount: 0, infantCount: 0, amount: 10, currency: 'AED' });
    console.log('manual line for yesterday -> ' + manualPast.status + ' ' + manualPast.text.slice(0, 200));
    if (manualPast.status >= 500) bug(`manual line dated ${y} -> ${manualPast.status} server error (should be a 4xx or accepted)`);
    if (manualPast.status < 300) { ask(`a MANUAL itinerary line dated yesterday (${y}) is accepted (${manualPast.status}) on a Feb 2027 reservation - allowed?`); const id = manualPast.json?.id ?? manualPast.json; if (id) await api('DELETE', `/reservations/${resId}/itinerary/${id}`); }
    const manualOut = await api('POST', `/reservations/${resId}/itinerary`, { kind: 1, serviceDate: '2027-03-10', serviceEndDate: '2027-03-11', description: 'QA Auto manual line outside the stay', providerName: 'QA', adultCount: 2, childCount: 0, infantCount: 0, amount: 10, currency: 'AED' });
    console.log('manual line on 10 Mar (stay 4-8 Feb) -> ' + manualOut.status + ' ' + manualOut.text.slice(0, 200));
    if (manualOut.status >= 500) bug(`manual line outside the stay (10 Mar) -> ${manualOut.status} server error`);
    if (manualOut.status < 300) { ask(`a service OUTSIDE the reservation stay (stay 4-8 Feb, line 10-11 Mar) is accepted (${manualOut.status}) - should it be refused, or should the stay grow?`); const id = manualOut.json?.id ?? manualOut.json; if (id) await api('DELETE', `/reservations/${resId}/itinerary/${id}`); }
    await expectTotals('after the back-date checks (nothing left behind)');
    expect(fails, 'searches must refuse past dates').toEqual([]);
  });

  test('EDIT-08: Extreme inputs are refused - hotel search (0 adults, check-out before check-in, 0 nights, no rooms, 9 rooms for 2, child age 30) and manual lines (end before start, negative amount, unknown currency)', async () => {
    test.setTimeout(180_000);
    const fails: string[] = [];
    const hs = (o: object) => api('POST', `/hotel/search?agentId=${agentId}&currency=AED`, { cityCode: 'DXB', checkIn: '2027-02-05', checkOut: '2027-02-07', guestNationality: 'ARE', rooms: [{ adults: 2, children: 0, childrenAges: [] }], providerCodes: ['Contracted'], forQuote: false, ...o });
    for (const [l, o] of [
      ['0 adults', { rooms: [{ adults: 0, children: 0, childrenAges: [] }] }], ['-1 adults', { rooms: [{ adults: -1, children: 0, childrenAges: [] }] }],
      ['check-out before check-in', { checkIn: '2027-02-07', checkOut: '2027-02-05' }], ['0 nights (same day)', { checkIn: '2027-02-05', checkOut: '2027-02-05' }],
      ['no rooms', { rooms: [] }], ['child age 30', { rooms: [{ adults: 2, children: 1, childrenAges: [30] }] }], ['1 child without an age', { rooms: [{ adults: 2, children: 1, childrenAges: [] }] }],
      ['unknown city', { cityCode: 'ZZZ' }],
    ] as [string, object][]) {
      const r = await hs(o);
      const n = (r.json?.hotels || []).length;
      console.log(`extreme hotel search ${l} -> ${r.status} hotels ${n} ${r.text.slice(0, 140)}`);
      if (r.status >= 500) fails.push(`${l} -> server error ${r.status}`);
      else if (r.status < 400 && n > 0) fails.push(`${l} -> ${r.status} with ${n} hotels offered`);
    }
    for (const [l, b] of [
      ['manual line end before start', { kind: 1, serviceDate: '2027-02-06', serviceEndDate: '2027-02-05', description: 'QA', adultCount: 2, childCount: 0, infantCount: 0, amount: 10, currency: 'AED' }],
      ['manual line amount -10', { kind: 1, serviceDate: '2027-02-05', description: 'QA', adultCount: 2, childCount: 0, infantCount: 0, amount: -10, currency: 'AED' }],
      ['manual line in a currency that does not exist', { kind: 1, serviceDate: '2027-02-05', description: 'QA', adultCount: 2, childCount: 0, infantCount: 0, amount: 10, currency: 'ZZZ' }],
      ['manual line for 0 people', { kind: 1, serviceDate: '2027-02-05', description: 'QA', adultCount: 0, childCount: 0, infantCount: 0, amount: 10, currency: 'AED' }],
    ] as [string, any][]) {
      const r = await api('POST', `/reservations/${resId}/itinerary`, b);
      console.log(`extreme ${l} -> ${r.status} ${r.text.slice(0, 160)}`);
      if (r.status < 400) { fails.push(`${l} -> ${r.status}`); const id = r.json?.id ?? r.json; if (id) await api('DELETE', `/reservations/${resId}/itinerary/${id}`); }
    }
    await expectTotals('after the extreme inputs (nothing changed)');
    for (const f of fails) bug('extreme input accepted: ' + f);
  });

  test('EDIT-09: Change the reservation ARRIVAL (Summary > Edit) - arrival after the hotel check-in / departure before arrival', async () => {
    test.setTimeout(180_000);
    const d = (await api('GET', `/reservations/${resId}`)).json;
    const save = (o: object) => api('PUT', `/reservations/${resId}`, { ...d, ...o });
    const bad = await save({ arrivalDate: '2027-02-09', departureDate: '2027-02-08' });
    console.log('departure before arrival -> ' + bad.status + ' ' + bad.text.slice(0, 200));
    expect(bad.status, 'departure before arrival refused').toBeGreaterThanOrEqual(400);
    const pastArr = await save({ arrivalDate: iso(YESTERDAY), departureDate: DEP, rowVersion: (await api('GET', `/reservations/${resId}`)).json?.rowVersion });
    console.log('arrival yesterday -> ' + pastArr.status + ' ' + pastArr.text.slice(0, 200));
    expect(pastArr.status, 'owner 7 Dec: the arrival may be moved to a past date').toBeLessThan(300);
    const late = await save({ arrivalDate: '2027-02-06', departureDate: DEP, rowVersion: (await api('GET', `/reservations/${resId}`)).json?.rowVersion });
    console.log('arrival 6 Feb (after the hotel check-in 5 Feb and the transfer 4 Feb) -> ' + late.status + ' ' + late.text.slice(0, 200));
    expect(late.status, 'owner 7 Dec: the arrival may be moved after the services start').toBeLessThan(300);
    // the UI form
    await page.goto(`/reservations/${resId}`);
    await page.getByRole('tab', { name: /^Summary/ }).click({ timeout: 90_000 });
    await page.locator('main button:visible').filter({ hasText: /^\s*Edit\s*$/ }).first().click();
    const form = page.locator('main');
    await expect(form.getByText('Travel Dates')).toBeVisible({ timeout: 30_000 });
    const field = form.getByText('Travel Dates').locator('xpath=following::input[not(@type="checkbox") and not(@type="radio") and not(@type="hidden")][1]');
    console.log('travel dates field: ' + await field.inputValue());
    await field.click(); await page.waitForTimeout(800);
    const cells = await page.locator('[role=gridcell]:visible').evaluateAll(es => es.map(e => ({ d: Number(e.textContent!.trim()), off: (e as HTMLButtonElement).disabled || e.getAttribute('aria-disabled') === 'true' })).filter(c => c.d));
    console.log('edit calendar: ' + cells.filter(c => c.off).length + ' of ' + cells.length + ' days disabled');
    await page.keyboard.press('Escape');
    await form.getByRole('button', { name: 'Cancel', exact: true }).first().click().catch(() => {});
    // restore the stay
    const fix = await save({ arrivalDate: ARR, departureDate: DEP, rowVersion: (await api('GET', `/reservations/${resId}`)).json?.rowVersion });
    expect(fix.status, 'stay restored ' + fix.text).toBeLessThan(300);
  });

  test('EDIT-10: A back-dated RESERVATION (API, arrival yesterday) - logged; a contracted service on it must be refused', async () => {
    test.setTimeout(120_000);
    const r = await api('POST', '/reservations', { arrivalDate: iso(YESTERDAY), departureDate: iso(new Date(Date.now() + 86_400_000)), agentId, currencyId: 161, name: LEAD + ' PAST', exchangeTypeId: 1, isGroupBooking: false, itinerarySource: 1, reservationFor: LEAD, configurations: [{ id: 0, groupIndex: 1, adult: 2, child: 0, infant: 0, travelers: [] }], isActive: true });
    console.log('reservation arriving yesterday -> ' + r.status + ' ' + r.text.slice(0, 200));
    const id = r.status < 300 ? Number(r.json?.id ?? r.json) : 0;
    expect(r.status, 'owner 7 Dec: a back-dated reservation may be created').toBeLessThan(300);
    if (id) {
      const s = await api('POST', `/reservations/${id}/itinerary/contracted`, { supplierProductId: HOTEL_SPID, serviceDate: iso(YESTERDAY), nights: 1, pax: { adults: 2, children: 0, teens: 0, infants: 0, extraBeds: 0, rooms: 1 }, mealPlanCode: 'BB' });
      console.log('contracted hotel yesterday on it -> ' + s.status + ' ' + s.text.slice(0, 200));
      console.log('cleanup past reservation ' + id + ' -> ' + (await api('PUT', `/reservations/${id}/status`, { statusId: 2 })).status);
      expect(s.status, 'a contracted hotel night in the past is refused').toBeGreaterThanOrEqual(400);
    }
  });

  test('EDIT-11: Re-price all (today\'s contracts, same dates and party) -> prices unchanged', async () => {
    test.setTimeout(120_000);
    const before = await expectTotals('before re-price');
    await page.getByRole('button', { name: 'Re-price all' }).click();
    const d = page.getByRole('dialog').filter({ hasText: 'Re-price every line?' }).or(page.locator('div:visible').filter({ has: page.getByText('Re-price every line?', { exact: true }) }).filter({ has: page.getByRole('button', { name: 'Re-price', exact: true }) }).last()).first();
    await expect(d).toContainText('Re-price every line?', { timeout: 15_000 });
    const sent = page.waitForResponse(r => r.url().includes('/pilot/') && r.request().method() !== 'GET', { timeout: 30_000 }).catch(() => null);
    await d.getByRole('button', { name: 'Re-price', exact: true }).click();
    const rep = await sent;
    console.log('re-price -> ' + rep?.request().method() + ' ' + rep?.url().replace(/^.*\/pilot/, '') + ' ' + rep?.status());
    await page.waitForTimeout(3000);
    const after = await expectTotals('after re-price');
    expect(after.sell).toBe(before.sell);
    expect(after.cost).toBe(before.cost);
  });

  test('EDIT-12: A CONFIRMED line cannot be removed or copied (UI buttons off, API delete refused)', async () => {
    test.setTimeout(180_000);
    const tgt = (added.transfer ?? added.hotel)!; const rowHas = added.transfer ? /Transfer/ : new RegExp(HOTEL);
    const s = await api('PUT', `/reservations/${resId}/itinerary/${tgt.id}/status`, { statusId: SVC.Confirmed, confirmationCode: 'QA-CONF-' + STAMP });
    console.log('line -> Confirmed: ' + s.status + ' ' + s.text.slice(0, 200));
    if (s.status >= 300) {
      await openItinerary();
      const row = lineRows().filter({ hasText: rowHas }).first();
      await row.getByRole('button', { name: /Change status/ }).click();
      await page.getByRole('menuitem', { name: 'Confirmed', exact: true }).or(page.getByRole('option', { name: 'Confirmed', exact: true })).first().click();
      const d = page.locator('.MuiDialog-paper:visible, [role=dialog]:visible').last();
      if (await d.isVisible({ timeout: 5000 }).catch(() => false)) { console.log('confirm dialog: ' + clean(await d.innerText()).slice(0, 300)); await d.getByRole('button', { name: /^(Save( \d+)? change|Yes|Confirm)/i }).last().click(); }
    }
    await expect.poll(async () => String((await itinerary()).find(x => x.id === tgt.id)?.status?.name ?? ''), { timeout: 60_000 }).toMatch(/Confirmed/);
    await openItinerary();
    const row = lineRows().filter({ hasText: rowHas }).first();
    await expect(row.getByRole('button', { name: 'Remove from itinerary' })).toBeDisabled();
    await expect(row.getByRole('button', { name: 'Copy this service' })).toBeDisabled();
    const del = await api('DELETE', `/reservations/${resId}/itinerary/${tgt.id}`);
    console.log('API delete of the confirmed line -> ' + del.status + ' ' + del.text.slice(0, 200));
    expect(del.status, 'confirmed line cannot be deleted through the API').toBeGreaterThanOrEqual(400);
    expect((await activeLines()).some(x => x.id === tgt.id)).toBe(true);
    await expectTotals('after confirming a line');
  });

  test('EDIT-99: Product bugs seen during the journey (each also logged where it happened)', async () => {
    console.log('FINDINGS: ' + JSON.stringify(findings, null, 1));
    expect(findings, 'bugs seen on the way').toEqual([]);
  });
});
