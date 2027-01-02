import { test, expect } from '../../fixtures';
import { Page, Locator, Response, request as pwRequest, APIRequestContext } from '@playwright/test';
import { AgentPage } from '../../pages/AgentPage';
import { buttonNamed, waitForSave } from '../../pages/FormHelpers';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

/*
 * END-TO-END BOOKING FLOW across modules (REAL saves on STAGE - approved by the product owner:
 * "QA bookings may be created and cancelled").
 *   Agent (create + approve) -> Product Search (own contracts ONLY, never TBO / HotelBeds)
 *   -> Book hotel -> Reservation (list, summary, pricing, travellers, accounting) -> cancel -> agent Blocked.
 * Data: agent "QA Auto Agent E2E <STAMP>" (example.com e-mail), guests "QA Auto <STAMP>".
 * afterAll ALWAYS sets every "QA Auto Agent ..." that is not Blocked to Blocked.
 */
const STAMP = process.env.RUN_STAMP!;
// E2E_AGENT = an existing APPROVED agent to book for (then the agent is neither created nor blocked by this run)
const USE_AGENT = process.env.E2E_AGENT || '';
const AGENT = USE_AGENT || `QA Auto Agent E2E ${STAMP}`;
const EMAIL = process.env.E2E_EMAIL || `qa.auto.e2e.${STAMP.toLowerCase()}@example.com`;
const HOTEL = process.env.E2E_HOTEL || 'Marina Bay Hotel';
/** text of the hotel's row on the Itinerary grid (v1.0.2 on DMC shows the ROOM there, e.g. "Rover Room", not the hotel) */
const LINE_TEXT = process.env.E2E_LINE_TEXT || HOTEL;
// DMC (10 Dec 2026, real data): realistic guests / references with an existing agent, e.g.
//   E2E_GUESTS="Mr|Khalid|Al Mansoori;Mrs|Noura|Al Mansoori" E2E_REF=CCT E2E_AGENT_ID=762
const GUESTS = (process.env.E2E_GUESTS || `Mr|QA Auto|Lead ${STAMP};Mrs|QA Auto|Second ${STAMP}`).split(';').map(g => g.split('|'));
const LEAD_FULL = GUESTS[0][1] + ' ' + GUESTS[0][2], SECOND_FULL = GUESTS[1][1] + ' ' + GUESTS[1][2];
const REF = process.env.E2E_REF || 'QA';
const WHY = USE_AGENT ? '' : 'QA Auto: ';
/** E2E_PAUSE_FILE: after TC-E2E-06 the run waits until this file holds "go" (other checks run on the booking meanwhile) */
const PAUSE_FILE = process.env.E2E_PAUSE_FILE || '';
/** E2E_RES_ID: go on with a booking already made by an earlier run (no new booking); E2E_HOLDS_BEFORE="active,used" read before it */
const RES_ID = process.env.E2E_RES_ID || '';
const NIGHTS = 3;
// check-in 60 days ahead (inside the hotel contract, outside release / early-bird windows of 21 days)
// CANCEL_DAYS=12 CANCEL_PCT=25: check-in 12 days ahead = inside the contract's 25% cancellation window (policy: free until 15 days
// before, 25% from 14, 50% from 7, 100% from 2) -> the cancellation steps check the charge instead of a free cancellation (owner rules 6 Dec)
const CANCEL_DAYS = Number(process.env.CANCEL_DAYS || 0);
const CANCEL_PCT = Number(process.env.CANCEL_PCT || 0);
// CANCEL_NIGHTS=1: the policy band charges N nights instead of a % (DMC Rove Downtown: 14-21 days before arrival = one night)
const CANCEL_NIGHTS = Number(process.env.CANCEL_NIGHTS || 0);
const chargeOf = (amount: number) => r2(CANCEL_NIGHTS ? amount / NIGHTS * CANCEL_NIGHTS : amount * CANCEL_PCT / 100);
const CHARGED = CANCEL_DAYS > 0;
const CHECK_IN = new Date(Date.now() + (CHARGED ? CANCEL_DAYS : 60) * 864e5);
const CHECK_OUT = new Date(CHECK_IN.getTime() + NIGHTS * 864e5);
// BOOK_CUR=USD: the agent also gets USD and the booking is made in USD (prices converted from the AED contract at the booking-date rate;
// money entries only in the booking currency; ONE shared AED credit line - owner rules 6 Dec 2026). Default: AED.
const CUR = (process.env.BOOK_CUR || 'AED').toUpperCase();
/** v1.0.2 shows USD amounts as "$599.93" (no code) and AED as "AED 2,203.20": regex token for the booking currency */
/** part receipt / supplier payment used by the money steps: below the sell / cost in either currency (USD sell ~$600) */
const RCPT = CUR === 'AED' ? 1000 : 200, PAY = CUR === 'AED' ? 500 : 100;
const CUR_RX = CUR === 'USD' ? '(?:USD|[$])' : CUR;
/** Record dialog amount label once the booking currency is loaded: "Amount (AED)" / "Amount (USD)" or "Amount ($)" */
const AMOUNT_LABEL = CUR === 'USD' ? /Amount \((USD|[$])\)/ : new RegExp('Amount \\(' + CUR + '\\)');
/** how an amount in the booking currency is written on screen */
const curText = (n: number) => (CUR === 'USD' ? '$' : CUR + ' ') + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (s: string) => Number(s.replace(/[^\d.-]/g, ''));
const r2 = (n: number) => Math.round(n * 100) / 100;

test.describe.configure({ mode: 'serial' });
test.describe('E2E: agent -> product search -> booking -> reservation', () => {
  let page: Page;
  let a: AgentPage;
  let agentUrl = process.env.E2E_AGENT_ID ? '/agents/' + process.env.E2E_AGENT_ID : '';
  let creditBase = NaN;   // existing agent: available credit before this booking
  const fullCredit = (c: { limit: number }) => (USE_AGENT ? creditBase : c.limit);
  let reservationUrl = '';
  const offer = { room: '', price: 0, cost: 0, margin: 0, was: 0, save: 0 };
  let confirmation = '';

  test.beforeAll(async ({ browser }) => {
    const fs = await import('fs');
    const session = fs.readFileSync('playwright/.auth/session.json', 'utf-8');
    page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
    await page.addInitScript(d => { if (!sessionStorage.getItem('token')) for (const [k, v] of Object.entries(JSON.parse(d))) sessionStorage.setItem(k, v as string); }, session);
    a = new AgentPage(page);
    page.on('request', r => { const h = r.headers()['authorization']; if (h && r.url().includes('apiproxy.') && r.url().includes('/pilot/')) { apiBase = r.url().slice(0, r.url().indexOf('/pilot/') + 6); apiAuth = h; } });
  });

  const vbtn = (name: string): Locator => buttonNamed(page, name);
  /** Dashboard allotment figures (KAN-174: a cancelled booking must give its rooms back) */
  const holds = async () => page.evaluate(async () => {
    // API base: apiproxy.<...>.workers.dev/pilot (28 Nov build) or pilottest.runasp.net (older builds)
    const urls = [...performance.getEntriesByType('resource')].map(e => e.name);
    const proxy = urls.find(u => /apiproxy\./.test(u));
    const host = urls.find(u => /pilottest/.test(u)) || '';
    const base = proxy ? new URL(proxy).origin + '/pilot' : host.slice(0, host.indexOf('/', host.indexOf('pilottest')));
    const tok = (sessionStorage.getItem('token') || '').replace(/^"|"$/g, '');
    const d = await (await fetch(base + '/dashboard/ops/allotments', { headers: { Authorization: 'Bearer ' + tok } })).json();
    return { activeHolds: d.activeHolds, used: d.used };
  });
  let holdsBefore: { activeHolds: number; used: number } | null = null;
  const saved = async (click: () => Promise<unknown>, what: RegExp): Promise<Response> => (await waitForSave(page, click, what, { timeout: 90_000, required: true }))!;
  const setStatus = async (status: 'Approved' | 'Blocked') => {
    await page.goto(`${agentUrl}/overview`);
    await expect(page.getByRole('tab', { name: 'Overview', exact: true }).first()).toBeVisible({ timeout: 90_000 });
    await page.waitForTimeout(2000);
    await vbtn('Edit').click();
    // v1.0.2: the value reads "On hold" (lower-case h)
    await page.locator('main input[value="Approved"], main input[value="On Hold"], main input[value="On hold"], main input[value="Blocked"]').first().click();
    await page.getByRole('option', { name: status, exact: true }).click();
    if (await vbtn('Save').isEnabled()) return saved(() => vbtn('Save').click(), /agent/i);
    await vbtn('Cancel').click();
    return null;
  };

  // ---- v1.0.2 reservation screens (6 Dec 2026) ----
  /** list filtered by the Name column (its search box shows when the mouse is over the header) */
  const listByName = async (name: string) => {
    await page.keyboard.press('Escape').catch(() => {});   // a dialog left open by a failed step
    await page.goto('/reservations');
    await expect(page.locator('main tbody tr').first()).toBeVisible({ timeout: 90_000 });
    await page.waitForTimeout(1500);
    await expect(async () => {
      await page.keyboard.press('Escape').catch(() => {});
      await page.mouse.move(5, 5);
      // a Name filter kept from an earlier visit shows as a chip ("Name: X - change filter") instead of the box: clear it first
      const chip = page.getByRole('button', { name: 'Clear Name filter' }).first();
      if (await chip.isVisible().catch(() => false)) { await chip.click(); await page.waitForTimeout(1500); }
      await page.locator('main thead th').filter({ hasText: /^Name/ }).first().hover();
      await page.getByPlaceholder('Search name').fill(name, { timeout: 5_000 });
    }).toPass({ timeout: 30_000 });
    await page.waitForTimeout(3500);
  };
  /**
   * the reservation status menu in the header (each itinerary line has its own "Change service status").
   * v1.0.2: "Cancelled" opens the "Cancel Reservation" dialog - every product, charges / refunds (a preview PUT with preview:true),
   * confirmed with "Save N change(s)" (the real PUT /reservations/{id}/itinerary/status, preview:false)
   */
  const setReservationStatus = async (status: string) => {
    await page.locator('main [aria-label="Change reservation status"] button').first().click({ timeout: 60_000 });
    const isReal = (r: Response) => /\/reservations\/\d+/.test(r.url()) && r.request().method() !== 'GET' && !/"preview":true/.test(r.request().postData() || '');
    let done = page.waitForResponse(isReal, { timeout: 30_000 }).catch(() => null);
    await page.getByRole('menuitem', { name: status, exact: true }).click();
    const dlg = page.locator('.MuiDialog-paper:visible, .swal2-popup:visible').last();
    const asked = await dlg.waitFor({ timeout: 5_000 }).then(() => true).catch(() => false);
    let dialogText = '';
    let chargeShown: string | null = null;
    if (asked) {
      // the dialog opens before its content (from the preview PUT) has loaded: wait for the product list or a question
      await expect.poll(async () => (await dlg.innerText().catch(() => '')).replace(/\s+/g, ' '), { timeout: 30_000 })
        .toMatch(/Every product below|Are you sure|\?/).catch(() => {});
      dialogText = (await dlg.innerText()).replace(/\s+/g, ' ');
      // back-office cancel: "Cancellation charge (AED)" - owner rule 6 Dec: it must come from the contract policy automatically
      const chargeInput = dlg.getByLabel(/Cancellation charge/i).first();
      if (await chargeInput.count()) chargeShown = await chargeInput.inputValue().catch(() => null);
      if (CHARGED) await page.screenshot({ path: test.info().outputPath('cancel-dialog.png') });
      done = page.waitForResponse(isReal, { timeout: 60_000 }).catch(() => null);
      await dlg.getByRole('button', { name: /^(Save( \d+)? change|Yes|Confirm|Cancel booking|Cancel reservation)/i }).first().click();
    }
    return { asked, dialogText, chargeShown, reply: await done };
  };
  /** the AED amount right after a label in the visible text of <main> (labels such as TOTAL are upper-cased by CSS) */
  const amountAfter = async (label: string) => {
    let v = NaN;
    await expect.poll(async () => { const m = (await page.locator('main').innerText()).replace(/\s+/g, ' ').match(new RegExp(label + '\\s+' + CUR_RX + '\\s*([\\d,]+\\.\\d\\d)', 'i')); v = m ? money(m[1]) : NaN; return !Number.isNaN(v); },
      { message: 'amount after "' + label + '"', timeout: 20_000 }).toBe(true);
    return v;
  };

  // ---- money (6 Dec 2026): receipts, supplier payments, refunds, agent credit ----
  /** like amountAfter, keeps a minus sign ("- AED 1,000.00", "AED -1,000.00", "−AED ...") */
  const signedAfter = async (label: string) => {
    let v = NaN;
    await expect.poll(async () => {
      const m = (await page.locator('main').innerText()).replace(/\s+/g, ' ').match(new RegExp(label + '\\s+([−-])?\\s*' + CUR_RX + '\\s*([−-])?\\s*([\\d,]+\\.\\d\\d)', 'i'));
      v = m ? (m[1] || m[2] ? -1 : 1) * money(m[3]) : NaN; return !Number.isNaN(v);
    }, { message: 'signed amount after "' + label + '"', timeout: 20_000 }).toBe(true);
    return v;
  };
  /** call the ERP API outside the page (Playwright request client) with the base URL and token the page itself last used */
  let apiBase = '', apiAuth = '';
  let apiCtx: APIRequestContext | undefined;
  const apiCall = async (method: string, path: string, body?: unknown) => {
    if (!apiBase) { await page.goto(reservationUrl || '/reservations'); await expect.poll(() => apiBase, { timeout: 60_000 }).not.toBe(''); }
    apiCtx ??= await pwRequest.newContext();   // own context: a busy page (seen after an overpayment) must not stall API calls
    const r = await apiCtx.fetch(apiBase + path, { method, headers: { Authorization: apiAuth, 'Content-Type': 'application/json' }, data: body === undefined ? undefined : body, timeout: 60_000 });
    const t = await r.text(); let j: any = null; try { j = JSON.parse(t); } catch { /* not json */ }
    return { status: r.status(), json: j, text: t.slice(0, 400) };
  };
  const resId = () => Number(reservationUrl.match(/reservations\/(\d+)/)![1]);
  /** Agent > Financials: "Credit: X AED available of Y AED" */
  const agentCredit = async () => {
    await page.goto(`${agentUrl}/overview`);
    await page.getByRole('tab', { name: 'Financials', exact: true }).first().click({ timeout: 90_000 });
    let r = { available: NaN, limit: NaN, text: '' };
    await expect.poll(async () => {
      const t = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
      const m = t.match(/Credit: ([\d,]+\.\d\d) AED available of ([\d,]+\.\d\d) AED/);
      r = { available: m ? money(m[1]) : NaN, limit: m ? money(m[2]) : NaN, text: t.slice(t.indexOf('Currencies'), t.indexOf('Currencies') + 400) };
      return !Number.isNaN(r.available);
    }, { message: 'agent credit figures', timeout: 30_000 }).toBe(true);
    return r;
  };
  /** with accounting set up, money dialogs need "Bank / cash account*" (chart of accounts: 1200 Bank Online Payments) */
  const pickBankAccount = async (d: Locator) => {
    const bank = d.getByLabel(/^Bank \/ cash account/).first();
    if (!(await bank.count())) return;
    await bank.click();
    const opt = page.getByRole('option', { name: /1200|Bank Online Payments/ }).first();
    await opt.click({ timeout: 10_000 }).catch(async () => { await page.getByRole('option').first().click(); });
    await page.waitForTimeout(500);
  };
  type TxKind ='Agent receipt' | 'Agent refund' | 'Supplier payment' | 'Supplier refund';
  /** Accounting > Record Receipt dialog: pick the kind, amount, mode, reference -> Record. Returns the POST reply (null = nothing was sent) */
  const recordTx = async (kind: TxKind, amount: number | string, opts: { mode?: string; ref?: string; keepOpen?: boolean } = {}) => {
    await openTab(/^Accounting/);
    await page.locator('main').getByRole('button', { name: 'Record Receipt' }).first().click();
    const d = page.locator('.MuiDialog-paper:visible, [role=dialog]:visible', { hasText: /Record (Agent|Supplier) (Receipt|Refund|Payment)/ }).last();
    await expect(d).toContainText('Amount', { timeout: 20_000 });
    const kindBtn = d.getByRole('button', { name: kind, exact: true }).or(d.getByRole('radio', { name: kind, exact: true })).or(d.getByRole('tab', { name: kind, exact: true })).first();
    await kindBtn.click();
    await page.waitForTimeout(1200);
    // the booking currency loads a moment later ("Amount (AED)*"); filling before it leaves "Currency is required" and no bank account
    await expect(d, 'Record dialog loaded the booking currency').toContainText(AMOUNT_LABEL, { timeout: 20_000 }).catch(async () => {
      await d.getByRole('button', { name: 'Cancel', exact: true }).click().catch(() => page.keyboard.press('Escape'));
      await page.reload(); await openTab(/^Accounting/);
      await page.locator('main').getByRole('button', { name: 'Record Receipt' }).first().click();
      await d.getByRole('button', { name: kind, exact: true }).or(d.getByRole('radio', { name: kind, exact: true })).or(d.getByRole('tab', { name: kind, exact: true })).first().click();
      await expect(d, 'Record dialog loaded the booking currency (after a reload)').toContainText(AMOUNT_LABEL, { timeout: 20_000 });
    });
    const amt = d.getByLabel(/^Amount/).first();
    const prefilled = await amt.inputValue();
    await amt.fill(String(amount));
    if (opts.mode) {
      await d.locator('input[value="Bank transfer"], input[value="Cash"], input[value="Card"], input[value="Cheque"], input[value="Online"], input[value="Adjustment"]').first().click();
      await page.getByRole('option', { name: opts.mode, exact: true }).click();
    }
    if (opts.ref) await d.getByPlaceholder('UTR, cheque or card ref').fill(opts.ref);
    // with accounting set up the dialog needs "Bank / cash account*" (chart of accounts: 1200 Bank Online Payments)
    await pickBankAccount(d);
    // any write the dialog sends (an invoiced booking may post its receipt somewhere else than /transactions)
    const sent: string[] = [];
    const onReq = (r: import('@playwright/test').Request) => { if (r.method() !== 'GET' && r.url().includes('/pilot/')) sent.push(r.method() + ' ' + r.url().replace(/^.*\/pilot/, '') + ' ' + (r.postData() || '').slice(0, 200)); };
    page.on('request', onReq);
    const posted = page.waitForResponse(r => r.url().includes('/pilot/') && r.request().method() !== 'GET' && /transaction|receipt|payment|refund|allocation/i.test(r.url()), { timeout: 15_000 }).catch(() => null);
    const rec = d.getByRole('button', { name: 'Record', exact: true });
    const enabled = await rec.isEnabled();
    if (enabled) await rec.click();
    const reply = enabled ? await posted : null;
    await page.waitForTimeout(1500);
    page.off('request', onReq);
    // the dialog closes after a save: innerText on a gone dialog waits for the whole test timeout
    const stillOpen = await d.isVisible().catch(() => false);
    const dialogText = stillOpen ? (await d.innerText({ timeout: 5_000 }).catch(() => '')).replace(/\s+/g, ' ') : '';
    console.log(`recordTx ${kind} ${amount}: sent ${JSON.stringify(sent)} | reply ${reply?.status()} ${reply?.url().replace(/^.*\/pilot/, '')} | open ${stillOpen} | ${stillOpen ? dialogText.slice(0, 300) : ''}`);
    if (stillOpen && !opts.keepOpen) await d.getByRole('button', { name: 'Cancel', exact: true }).click().catch(() => page.keyboard.press('Escape'));
    return { reply, enabled, prefilled, dialogText, stillOpen };
  };
  let moneyRecorded = false, moneySettled = false;   // receipts/payments made by this run; refunds recorded
  let creditBefore = { available: NaN, limit: NaN, text: '' };
  let invoiceId = NaN;
  let cancelCharge = 0;   // CANCEL_DAYS mode: the charge expected from the contract policy
  const transactions = async () => (await apiCall('GET', `/reservations/${resId()}/transactions`)).json as any[];

  test.afterAll(async () => {
    test.setTimeout(400_000);
    // money left on this run's booking by a failed run (receipts / payments without their refunds) -> void them
    try {
      if (reservationUrl) {
        const tx = (await transactions()) || [];
        const open = tx.filter(t => !t.isVoided);
        if (moneyRecorded && !moneySettled && invoiceId) console.log('cleanup: cancel invoice ' + invoiceId + ' -> ' + (await apiCall('POST', `/accounts/agent-invoices/${invoiceId}/cancel`, { reason: WHY + 'cleanup (failed run)' })).status);
        if (moneyRecorded && !moneySettled) for (const t of open) console.log('cleanup: void transaction ' + t.id + ' -> ' + (await apiCall('PUT', `/reservations/${resId()}/transactions/${t.id}/void`, { reason: WHY + 'cleanup (failed run)' })).status);
      }
    } catch (e) { console.log('money cleanup failed: ' + e); }
    // ALWAYS: every QA booking ("QA Auto Lead ...") that is not Cancelled -> Cancelled
    // this run's booking first, by its own page (does not depend on the list search)
    try {
      if (reservationUrl) {
        await page.keyboard.press('Escape').catch(() => {});
        await page.goto(reservationUrl);
        const st = page.locator('main [aria-label="Change reservation status"] button').first();
        await st.waitFor({ timeout: 90_000 });
        if (!/Cancelled/.test(await st.innerText())) { const { reply } = await setReservationStatus('Cancelled'); console.log('cleanup: ' + reservationUrl + ' -> Cancelled (' + reply?.status() + ')'); }
      }
    } catch (e) { console.log('booking cleanup (own) failed: ' + e); }
    try {
      for (let i = 0; i < 5; i++) {
        await listByName('QA Auto Lead');
        const open = page.locator('main tbody tr', { hasText: 'QA Auto Lead' }).filter({ hasNotText: 'Cancelled' });
        if (await open.count() === 0) break;
        await open.first().locator('td').first().click();
        await page.waitForURL(/\/reservations\/\d+/, { timeout: 60_000 });
        await page.getByRole('tab').filter({ hasText: /^Summary/ }).first().waitFor({ timeout: 90_000 });
        const { reply } = await setReservationStatus('Cancelled');
        console.log('cleanup: ' + page.url() + ' -> Cancelled (' + reply?.status() + ')');
      }
    } catch (e) { console.log('booking cleanup failed: ' + e); }
    // this run's agent first, by its own page (does not depend on the list search)
    try {
      if (agentUrl && !USE_AGENT) { await setStatus('Blocked'); console.log(`cleanup: ${agentUrl} -> Blocked`); }
    } catch (e) { console.log('agent cleanup failed: ' + e); }
    // then any other E2E agent left open by an earlier run
    try {
      for (let i = 0; i < 5; i++) {
        await a.open();
        // v1.0.2: the Name search box shows on hover; 10 rows a page - older runs' agents sit on later pages
        await expect(async () => {
          await page.mouse.move(5, 5);
          // a Name filter kept from an earlier visit shows as a chip instead of the search box: clear it first
          const chip = page.getByRole('button', { name: 'Clear Name filter' }).first();
          if (await chip.isVisible().catch(() => false)) { await chip.click(); await page.waitForTimeout(1500); }
          await page.locator('main thead th').filter({ hasText: /^Name/ }).first().hover();
          await page.getByPlaceholder(/Search name/i).fill('QA Auto Agent E2E', { timeout: 5_000 });
        }).toPass({ timeout: 30_000 });
        await page.waitForTimeout(3500);
        await a.showAllRows();
        await page.waitForTimeout(2000);
        const open = a.rows.filter({ hasText: 'QA Auto Agent E2E' }).filter({ hasNotText: 'Blocked' });   // v1.0.2: Status is no longer the 5th column
        if (await open.count() === 0) break;
        await open.first().locator('td').first().click();
        await expect(page.getByRole('tab', { name: 'Overview', exact: true }).first()).toBeVisible({ timeout: 60_000 });
        agentUrl = page.url().replace(/\/(overview|edit).*/, '').replace(/\/$/, '');
        await setStatus('Blocked');
        console.log(`cleanup: ${agentUrl} -> Blocked`);
      }
    } catch (e) { console.log('cleanup failed: ' + e); } finally { await page.close(); }
  });

  test(`TC-E2E-01: Create the agent "${AGENT}" (UAE, AED, credit 10,000) and approve it`, async () => {
    test.skip(!!USE_AGENT, 'books for the existing agent E2E_AGENT');
    test.setTimeout(240_000);
    await a.openAdd();
    await a.name.fill(AGENT);
    await a.email.fill(EMAIL);
    // v1.0.2 (6 Dec 2026) Add Agent form: "Search ..." pickers, Account manager* and Payment due* required, Credit switch, Save button
    const main = page.locator('main');
    const pick = async (input: Locator, typed?: string, option?: string) => {
      await input.click();
      if (typed) await page.keyboard.type(typed, { delay: 30 });
      await page.waitForTimeout(1200);
      await (option ? page.getByRole('option', { name: option }) : page.getByRole('option')).first().click();
    };
    const after = (label: RegExp) => main.locator('label:visible', { hasText: label }).first().locator('xpath=following::input[1]');
    await pick(main.locator('input[placeholder="Search exchange types"]:visible').first());
    await pick(a.country, 'United Arab');
    await pick(main.locator('input[placeholder="Search users"]:visible').first());          // Account manager
    await pick(main.locator('input[placeholder="Select a currency"]:visible').first(), undefined, 'UAE Dirham');
    await main.locator('input[aria-label="Credit"]').check();
    await page.waitForTimeout(800);
    const limit = main.locator('input[aria-label="Credit limit"]:visible, input[placeholder*="limit" i]:visible').first();
    if (await limit.count()) await limit.fill('10000'); else console.log('no credit limit field after the Credit switch');
    await pick(after(/^Payment due/));
    const r = await saved(() => main.getByRole('button', { name: 'Save', exact: true }).last().click(), /\/agent\/agents$/);
    expect(r.ok(), `create failed ${r.status()} ${await r.text().catch(() => '')}`).toBe(true);
    await expect(page.getByRole('tab', { name: 'Overview', exact: true }).first()).toBeVisible({ timeout: 60_000 });
    agentUrl = page.url().replace(/\/(overview|edit).*/, '').replace(/\/$/, '');
    expect(agentUrl).toMatch(/\/agents\/\d+$/);
    const s = await setStatus('Approved');
    expect(s?.ok(), 'approve failed').toBe(true);
    await a.open(); await a.search(AGENT);
    await expect(a.rows.filter({ hasText: AGENT })).toContainText('Approved');
  });

  test('TC-E2E-01b: Access > Products - a new agent has no hotel access; give it Hotel only -> "1 of N on"', async () => {
    test.skip(!!USE_AGENT, 'books for the existing agent E2E_AGENT');
    await page.goto(`${agentUrl}/access`);
    await expect(page.getByRole('tab', { name: 'Access', exact: true }).first()).toBeVisible({ timeout: 90_000 });
    const main = page.locator('main');
    // v1.0.2 (6 Dec 2026): one Edit for the whole Access tab; a new agent starts with "Flight + Accommodation" and "Multi-center" on (asked the owner)
    const before = await main.getByText(/^\d+ of \d+ on$/).first().innerText({ timeout: 30_000 });
    console.log('new agent product access: ' + before);
    await expect(main.getByText('This agent has no hotels, activities or transfers to search.', { exact: false }).first()).toBeVisible();
    await main.getByRole('button', { name: 'Edit', exact: true }).first().click();
    const products = ['Hotel', 'Villa', 'Excursion', 'Flight', 'Flight + Accommodation', 'Multi-center', 'Transfer', 'Private transfer', 'Shared transfer', 'Packages'];
    for (const p of products) {
      const cb = main.getByRole('checkbox', { name: p, exact: true });
      if (p === 'Hotel') await cb.check(); else if (await cb.isChecked()) await cb.uncheck();
    }
    const sent = page.waitForRequest(q => /\/agents\/\d+\/products/.test(q.url()) && q.method() === 'PUT', { timeout: 60_000 }).catch(() => null);
    const r = await saved(() => main.getByRole('button', { name: 'Save', exact: true }).first().click(), /agent/i);
    expect(r.ok(), `product access save failed ${r.status()}`).toBe(true);
    console.log('product access PUT body: ' + ((await sent)?.postData() ?? '(not seen)'));
    await page.reload();
    await main.getByRole('button', { name: 'Edit', exact: true }).first().waitFor({ timeout: 60_000 });
    const after = await main.getByText(/^\d+ of \d+ on$/).first().innerText();
    console.log('product access after saving "Hotel only": ' + after);
    // 6 Dec 2026: "Flight + Accommodation" / "Multi-center" stay on after being switched off (3 of 10 instead of 1) - noted, asked the owner;
    // the booking only needs Hotel, so the flow checks Hotel and goes on
    if (!/^1 of/.test(after)) test.info().annotations.push({ type: 'finding', description: `Hotel only saved, the page shows "${after}"` });
    await main.getByRole('button', { name: 'Edit', exact: true }).first().click();
    await expect(main.getByRole('checkbox', { name: 'Hotel', exact: true })).toBeChecked();
    await main.getByRole('button', { name: 'Cancel', exact: true }).last().click();
  });

  test(`TC-E2E-01c: ${CUR !== 'AED' ? 'Give the agent a second currency (' + CUR + ') next to AED' : 'Second currency (only with BOOK_CUR)'} - one shared AED credit line`, async () => {
    test.skip(CUR === 'AED', 'single-currency run');
    const id = agentUrl.match(/agents\/(\d+)/)![1];
    const curId = { USD: 160, EUR: 163, INR: 159 }[CUR as 'USD'];
    const r = await apiCall('POST', `/agent/agents/${id}/currencies`, { currencyId: curId, isDefault: false, paymentTermValue: 0, paymentTerm: 1, creditAllowed: true, creditLimit: 0 });
    console.log(`add ${CUR} to the agent: ${r.status} ${r.text}`);
    expect(r.status, 'currency added').toBeLessThan(300);
    const w = (await apiCall('GET', `/agent/agents/${id}/wallet`)).json as any[];
    console.log('agent wallet after adding ' + CUR + ': ' + JSON.stringify(w));
    expect(w.map(x => x.code).sort()).toEqual(['AED', CUR].sort());
    const c = await agentCredit();
    expect(c.limit, 'still one AED credit line of 10,000').toBe(10_000);
  });

  test('TC-E2E-02: Product Search - the approved agent finds own-contract hotels in Dubai; price = was - save and margin = price - cost', async () => {
    test.setTimeout(240_000);
    if (USE_AGENT) { creditBase = (await agentCredit()).available; console.log('existing agent: available credit before booking ' + creditBase); }
    if (RES_ID) {
      const it = ((await apiCall('GET', `/reservations/${RES_ID}/itinerary`)).json as any[])[0];
      Object.assign(offer, { room: it.description, price: Number(it.amount), cost: Number(it.cost), margin: r2(Number(it.amount) - Number(it.cost)) });
      confirmation = it.confirmationCode; reservationUrl = '/reservations/' + RES_ID;
      const [h1, h2] = (process.env.E2E_HOLDS_BEFORE || '0,0').split(',').map(Number); holdsBefore = { activeHolds: h1, used: h2 };
      console.log(`existing booking ${RES_ID}: ${JSON.stringify(offer)} confirmation ${confirmation}`);
      return;
    }
    await page.goto('/product-search');
    await expect(page.getByRole('heading', { name: 'Select an agent to continue' })).toBeVisible({ timeout: 90_000 });
    await page.locator('main').getByRole('combobox').first().click();
    await page.keyboard.type(AGENT, { delay: 20 });
    await page.getByRole('option', { name: new RegExp(AGENT) }).first().click({ timeout: 30_000 });
    await page.getByRole('button', { name: 'Continue' }).last().click();
    await page.getByRole('button', { name: 'Hotel', exact: true }).click({ timeout: 60_000 });
    await page.getByPlaceholder('Enter city').click(); await page.keyboard.type('Dubai', { delay: 60 });
    await page.getByRole('option', { name: 'Dubai' }).first().click({ timeout: 30_000 });
    await page.getByPlaceholder('Check-in – Check-out').click();
    const now = new Date();
    const monthsAhead = (d: Date) => (d.getFullYear() - now.getFullYear()) * 12 + d.getMonth() - now.getMonth();
    for (let i = 0; i < monthsAhead(CHECK_IN); i++) await page.getByRole('button', { name: 'Next month' }).click();
    await page.getByRole('gridcell', { name: String(CHECK_IN.getDate()), exact: true }).first().click();
    for (let i = 0; i < monthsAhead(CHECK_OUT) - monthsAhead(CHECK_IN); i++) await page.getByRole('button', { name: 'Next month' }).click();
    await page.getByRole('gridcell', { name: String(CHECK_OUT.getDate()), exact: true }).first().click();
    // own contracts ONLY - never send a booking to an outside supplier
    // (build of 25 Nov 2026: only "Own contracts" is offered - intended for now, user 26 Nov 2026)
    for (const s of ['TBO Holidays', 'HotelBeds']) {
      const chip = page.getByRole('button', { name: s, exact: true });
      if (await chip.isVisible({ timeout: 3000 }).catch(() => false)) await chip.click();
    }
    const search = page.waitForRequest(r => /\/hotel\/search/.test(r.url()) && r.method() === 'POST');
    await page.getByRole('button', { name: 'Search Hotels' }).click();
    expect((await search).postDataJSON().providerCodes, 'only own contracts are searched').toEqual(['Contracted']);
    // the first room line: "<room> <meal> Refundable ... Policy ... CUR was Save CUR x CUR price N nights · incl. taxes Cost CUR c · Margin CUR m Select Book"
    const readOffer = async (cur: string) => {
      const room = page.locator('main').getByRole('button', { name: 'Book', exact: true }).first().locator('xpath=ancestor::*[.//button[normalize-space(.)="Policy"]][1]');
      // Product Search shows USD as "$705.80" (no code, no space); AED as "AED 2,592.00"
      const c = cur === 'USD' ? '(?:USD ?|[$])' : cur + ' ';
      await expect(room).toContainText(cur === 'USD' ? /(USD|[$])\s?[0-9]/ : new RegExp(cur + '\\s?[0-9]'), { timeout: 60_000 });
      const t = (await room.innerText()).replace(/\s+/g, ' ');
      console.log('room (' + cur + '): ' + t);
      const n = '([0-9,.]+)';
      // "was / Save" only when a promotion applies (early bird needs 21 days ahead - not in CANCEL_DAYS mode)
      const m = t.match(new RegExp(`(?:${c}${n} Save ${c}${n} )?${c}${n} ([0-9]+) nights.*?Cost ${c}${n} · Margin ${c}${n}`));
      expect(m, 'room line in ' + cur + ': (was, save), price, nights, cost, margin').not.toBeNull();
      expect(Number(m![4])).toBe(NIGHTS);
      const price = money(m![3]);
      return { room: t.split(/ (?:Room Only|Breakfast|Half Board|Full Board) /)[0].trim(), was: m![1] ? money(m![1]) : price, save: m![2] ? money(m![2]) : 0, price, cost: money(m![5]), margin: money(m![6]) };
    };
    const openRooms = async () => {
      const card = page.locator('main').getByText(HOTEL, { exact: true }).first().locator('xpath=ancestor::*[.//button[starts-with(normalize-space(.),"See ") or starts-with(normalize-space(.),"Hide Rooms")]][1]');
      await expect(card).toBeVisible({ timeout: 90_000 });
      await expect(card).toContainText('Own contract');
      const see = card.getByRole('button', { name: /^See \d+ rooms/ });
      if (await see.isVisible().catch(() => false)) await see.click();
    };
    await openRooms();
    Object.assign(offer, await readOffer('AED'));
    if (CUR !== 'AED') {
      // switch the search currency (chip next to the agent) and read the same room again in the booking currency
      const aedOffer = { ...offer };
      const again = page.waitForRequest(r => /\/hotel\/search/.test(r.url()) && r.method() === 'POST', { timeout: 30_000 }).catch(() => null);
      await page.getByText(/^AED$/).first().click();
      await page.getByRole('option', { name: CUR, exact: true }).or(page.getByRole('menuitem', { name: CUR, exact: true })).first().click();
      let req = await again;
      console.log('search after switching to ' + CUR + ': ' + (req ? req.url().replace(/^.*\/pilot/, '') + ' ' + JSON.stringify(req.postDataJSON()).slice(0, 300) : 'no new search request'));
      if (!req) {
        // the results still show AED: search again (results page: Modify Search > Search Hotels)
        await page.screenshot({ path: test.info().outputPath('after-currency-switch.png') });
        const shownAfterSwitch = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
        console.log(`after switching to ${CUR} the results still read AED: ${/AED [0-9]/.test(shownAfterSwitch)} | ${CUR} shown: ${new RegExp(CUR + ' [0-9]').test(shownAfterSwitch)}`);
        const re = page.waitForRequest(r => /\/hotel\/search/.test(r.url()) && r.method() === 'POST', { timeout: 30_000 }).catch(() => null);
        await page.getByRole('button', { name: 'Modify Search' }).click().catch(() => {});
        await page.getByRole('button', { name: 'Search Hotels' }).click({ timeout: 15_000 }).catch(() => {});
        req = await re;
        console.log('search again after the switch: ' + (req ? req.url().replace(/^.*\/pilot/, '') + ' ' + JSON.stringify(req.postDataJSON()).slice(0, 200) : 'none'));
      }
      await openRooms();
      Object.assign(offer, await readOffer(CUR));
      const today = new Date().toISOString().slice(0, 10);
      const rate = (await apiCall('GET', `/accounts/exchangerates/resolve?exchangeTypeId=1&from=AED&to=${CUR}&date=${today}`)).json;
      console.log(`rate AED->${CUR} on the booking date: ${JSON.stringify(rate)} | AED offer ${JSON.stringify(aedOffer)} | ${CUR} offer ${JSON.stringify(offer)}`);
      expect(rate?.found, 'a Default Exchange rate AED->' + CUR + ' exists for today').toBe(true);
      for (const k of ['price', 'cost'] as const) {
        const expected = r2(aedOffer[k] * rate.rate);
        test.info().annotations.push({ type: 'conversion', description: `${k}: AED ${aedOffer[k]} x ${rate.rate} = ${expected}; shown ${CUR} ${offer[k]}` });
        expect(Math.abs(offer[k] - expected), `${CUR} ${k} = AED ${k} x booking-date rate ${rate.rate} (owner rule 6 Dec)`).toBeLessThanOrEqual(0.01);
      }
    }
    expect(r2(offer.was - offer.save), 'price = was - save').toBe(offer.price);
    expect(r2(offer.price - offer.cost), 'margin = price - cost').toBe(offer.margin);
  });

  test('TC-E2E-03: Book the room for the agent as a NEW reservation (2 QA guests) -> reservation created', async () => {
    test.skip(!!RES_ID, 'existing booking E2E_RES_ID');
    test.setTimeout(240_000);
    holdsBefore = await holds().catch(() => null);
    console.log('allotment before booking: ' + JSON.stringify(holdsBefore));
    await page.locator('main').getByRole('button', { name: 'Book', exact: true }).first().click();
    const d = page.getByRole('dialog').last();
    await expect(d.getByText('Book hotel')).toBeVisible();
    await expect(d.getByRole('textbox', { name: 'Agent' })).toHaveValue(AGENT);
    await expect(d.getByRole('combobox', { name: 'Reservation' }).or(d.locator('input[aria-label="Reservation"]')).first()).toHaveValue(/^New reservation$/i);   // "New Reservation" (Title Case) since 27 Nov
    const shownPrice = offer.price.toLocaleString('en-US', { minimumFractionDigits: 2 });
    if (CUR === 'USD') await expect(d).toContainText(new RegExp(`(USD\\s?|[$])${shownPrice.replace(/[.]/g, '[.]')}`));   // Product Search shows "$599.93"
    else await expect(d).toContainText(`${CUR} ${shownPrice}`);
    await d.locator('input[aria-label="Email"]').fill(EMAIL);
    await d.locator('input[aria-label="Mobile"]').fill('+971500000000');
    const guests = GUESTS;
    for (let i = 0; i < guests.length; i++) {
      // build of 27 Nov 2026: the guest fields lost their aria-labels - find each by its visible label inside 'Guest N · Adult'
      const card = d.getByText(new RegExp(`^Guest ${i + 1} · `)).first().locator('xpath=ancestor::*[.//input][1]');
      const field = (lab: string) => card.locator(`xpath=.//*[normalize-space(text())="${lab}"]/following::input[1]`).first();
      await field('Title').click();
      await page.getByRole('option', { name: guests[i][0], exact: true }).click();
      await field('First Name').fill(guests[i][1]);
      await field('Last Name').fill(guests[i][2]);
    }
    const book = d.getByRole('button', { name: 'Book', exact: true });
    await expect(book).toBeEnabled();
    const r = await saved(() => book.click(), /book|reservation/i);
    const body = await r.text().catch(() => '');
    console.log(`booking reply ${r.status()} ${r.url()} ${body.slice(0, 600)}`);
    const json = JSON.parse(body || '{}');
    expect(json.success, 'booking success').toBe(true);
    expect(json.onRequest, 'instant confirmation (allotment available)').toBe(false);
    expect(json.totalPrice, 'booked price = offered price').toBe(offer.price);
    confirmation = json.confirmationNumber;
    expect(confirmation).toBeTruthy();
    expect(r.ok(), `booking failed ${r.status()} ${body.slice(0, 300)}`).toBe(true);
    await page.waitForTimeout(5000);
    console.log('after booking: ' + page.url() + ' | ' + (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 800));
  });

  test('TC-E2E-04: The reservation is listed for the agent with the travel dates', async () => {
    test.skip(!!RES_ID, 'existing booking E2E_RES_ID');
    await listByName(LEAD_FULL);
    const row = page.locator('main tbody tr', { hasText: LEAD_FULL });
    await expect(row).toHaveCount(1, { timeout: 30_000 });
    console.log('row: ' + (await row.innerText()).replace(/\s+/g, ' '));
    await expect(row).toContainText('Confirmed');
    const ci = CHECK_IN.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    await expect(row).toContainText(ci);
    await row.locator('td').first().click();
    await page.waitForURL(/\/reservations\/\d+/, { timeout: 60_000 });
    reservationUrl = page.url().replace(/\/(summary|itinerary|edit).*/, '');
    console.log('reservation: ' + reservationUrl);
  });

  const openTab = async (name: RegExp) => {
    await page.goto(reservationUrl);
    await page.getByRole('tab').filter({ hasText: name }).first().click({ timeout: 90_000 });
    await page.waitForTimeout(2500);
    return (await page.locator('main').innerText()).replace(/\s+/g, ' ');
  };
  /** an amount as the screens show it in the booking currency, e.g. "AED 2,203.20" / "USD 599.93" */
  const aed = curText;   // "AED 2,203.20" / "$599.93"
  /** regex source for an amount in the booking currency: USD is "$599.93" on reservation screens and "USD 599.93" on accounts screens */
  const amtRx = (n: number) => '(?:' + CUR_RX + ')\\s?' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/[.]/g, '[.]');

  test('TC-E2E-05: Reservation money = the booked offer - header Total, Margin card, Pricing (sell - cost = margin) and Accounting (agent owes sell, supplier is owed cost)', async () => {
    const sum = await openTab(/^Summary/);
    expect(await amountAfter('TOTAL'), 'header total = offer price').toBe(offer.price);
    expect(sum).toMatch(new RegExp(NIGHTS + ' nights'));
    expect(sum).toMatch(new RegExp('Margin ' + amtRx(offer.margin)));
    await openTab(/^Pricing/);
    const t = page.locator('main table:visible', { hasText: 'Margin' }).last();
    const total = (await t.locator('tbody tr', { hasText: /^Total/ }).last().locator('td').allInnerTexts()).map(x => x.trim());
    console.log('pricing total: ' + JSON.stringify(total));
    expect([money(total[1]), money(total[2])], 'pricing total sell, cost').toEqual([offer.price, offer.cost]);
    const pct = Math.round(offer.margin / offer.price * 1000) / 10;
    expect(total[3].replace(/\s+/g, ' '), 'margin and margin % = margin / sell').toBe(offer.margin.toLocaleString('en-US', { minimumFractionDigits: 2 }) + ' ' + pct.toFixed(1) + '%');
    await openTab(/^Accounting/);
    expect(await amountAfter('DUE FROM AGENT'), 'agent owes the sell price').toBe(offer.price);
    expect(await amountAfter('BILLED')).toBe(offer.price);
    expect(await amountAfter('RECEIVED')).toBe(0);
    await page.locator('main').getByRole('tab', { name: /^(Payable|Suppliers)/ }).click();
    expect(await amountAfter('DUE TO SUPPLIERS'), 'supplier is owed the cost').toBe(offer.cost);
    expect(await amountAfter('PAID')).toBe(0);
    const trav = await openTab(/^Travellers/);
    expect(trav).toContain(LEAD_FULL);
    expect(trav).toContain(SECOND_FULL);
  });

  test('TC-E2E-06: The booked hotel line shows the supplier confirmation, cost / sell, nights and a cancellation table that only goes up to 100%', async () => {
    await openTab(/^Itinerary/);
    const line = page.locator('main table:visible', { hasText: 'VOUCHER' }).last().locator('tbody tr', { hasText: LINE_TEXT }).first();
    await expect(line).toBeVisible({ timeout: 30_000 });
    // existing agent (real data): a mismatch here is logged as a FINDING and the journey goes on (the money steps must still run)
    try {
    await line.locator('[aria-label="Open product detail"]').click();
    const d = page.locator('.MuiDialog-paper:visible, [role=dialog]:visible').last();
    await expect(d).toContainText('Booked with the supplier', { timeout: 30_000 });
    const t = (await d.innerText()).replace(/\s+/g, ' ');
    console.log('product detail: ' + t.slice(0, 1500));
    expect(t).toContain('Supplier confirmation ' + confirmation);
    expect(t).toMatch(new RegExp('Cost ' + amtRx(offer.cost) + ' Sell ' + amtRx(offer.price)));
    expect(t).toContain('Nights ' + NIGHTS);
    const canc = t.slice(t.indexOf('Cancellation'));
    const table = [...canc.replace(/Cancelling now costs \d+%/, '').matchAll(/(\d{1,3})%/g)].map(x => Number(x[1]));
    console.log('cancellation: ' + canc.slice(0, 300) + ' | charges ' + table.join(' -> '));
    expect(table.length).toBeGreaterThan(0);
    for (let i = 1; i < table.length; i++) expect(table[i], 'charges never go down').toBeGreaterThanOrEqual(table[i - 1]);
    expect(table[table.length - 1]).toBe(100);
    await d.getByRole('button', { name: 'Close', exact: true }).last().click().catch(() => page.keyboard.press('Escape'));
    await expect(d).toBeHidden();
    } catch (e) { if (!USE_AGENT) throw e; console.log('FINDING TC-E2E-06: ' + String(e).split(/\r?\n/).slice(0, 6).join(' | ')); test.info().annotations.push({ type: 'finding', description: String(e).slice(0, 300) }); await page.keyboard.press('Escape').catch(() => {}); }
  });

  test('TC-E2E-06-pause: (only with E2E_PAUSE_FILE) wait while other checks run on this booking', async () => {
    test.skip(!PAUSE_FILE, 'no pause asked');
    test.setTimeout(3_600_000);
    fs.writeFileSync(PAUSE_FILE, 'reservation ' + resId() + ' ' + reservationUrl);
    console.log('PAUSED on reservation ' + resId() + ' - write "go" into ' + PAUSE_FILE + ' to continue');
    await expect.poll(() => fs.readFileSync(PAUSE_FILE, 'utf8').trim(), { timeout: 3_500_000, intervals: [10_000] }).toBe('go');
  });

  test('TC-E2E-06b: An ERP booking alone does not use the agent credit (rule: the credit is used when the invoice is raised) - available = limit', async () => {
    creditBefore = await agentCredit();
    const w = (await apiCall('GET', `/agent/agents/${agentUrl.match(/agents\/(\d+)/)![1]}/wallet/ledger`)).json;
    console.log('agent credit after booking: ' + JSON.stringify(creditBefore) + ' | wallet ledger entries: ' + (w?.totalCount ?? '?'));
    if (!USE_AGENT) expect(creditBefore.limit, 'credit limit given in TC-E2E-01').toBe(10_000);
    expect(creditBefore.available, 'no invoice yet -> credit untouched').toBe(fullCredit(creditBefore));
  });

  test('TC-E2E-06b2: Raise the agent invoice from Accounts > Agent Invoices > To Invoice -> invoice posted for the sell price, the booking leaves the To Invoice list, the agent credit drops by the invoice (user rule 6 Dec)', async () => {
    const ref = (await apiCall('GET', `/reservations/${resId()}`)).json.ref as string;
    await page.goto('/agentinvoices');
    await page.locator('main').getByRole('button', { name: /^To Invoice/ }).first().click({ timeout: 90_000 });
    const list = page.locator('.MuiDialog-paper:visible, [role=dialog]:visible').last();
    const row = list.locator('tr', { hasText: ref }).first();
    await expect(row, 'booking ' + ref + ' waits to be invoiced').toBeVisible({ timeout: 30_000 });
    const rowText = (await row.innerText()).replace(/\s+/g, ' ');
    console.log('to invoice row: ' + rowText);
    expect(rowText).toContain(AGENT);
    expect(rowText).toMatch(new RegExp(amtRx(offer.price) + ' 0\\.00 ' + offer.price.toLocaleString('en-US', { minimumFractionDigits: 2 }).replace(/\./g, '\\.')));
    await row.getByRole('button', { name: 'Raise Invoice' }).click();
    const d = page.locator('.MuiDialog-paper:visible, [role=dialog]:visible', { hasText: 'Raise Agent Invoice' }).last();
    await expect(d).toContainText('Services for reservation ' + ref, { timeout: 20_000 }).catch(async () => expect(await d.locator('input[value="Services for reservation ' + ref + '"]').count()).toBe(1));
    const form = (await d.innerText()).replace(/\s+/g, ' ');
    console.log('invoice form: ' + form.slice(0, 400));
    expect(form, 'invoice total = sell price').toMatch(new RegExp('Total ' + amtRx(offer.price)));
    const posted = page.waitForResponse(r => /\/accounts\/agent-invoices$/.test(r.url()) && r.request().method() === 'POST', { timeout: 60_000 });
    await d.getByRole('button', { name: 'Post Invoice' }).click();
    const reply = await posted;
    const body = await reply.text();
    console.log('invoice POST ' + reply.status() + ' ' + body.slice(0, 400));
    if (reply.status() === 400 && /ACCOUNTING_NOT_SET_UP/.test(body)) {
      await d.getByRole('button', { name: 'Cancel', exact: true }).click().catch(() => page.keyboard.press('Escape'));
      test.info().annotations.push({ type: 'blocked', description: 'Sandbox company: ACCOUNTING_NOT_SET_UP (Complete Accounts > Accounting Settings first) - no agent invoice can be posted, so the invoice / credit rules cannot be tested yet' });
      test.skip(true, 'ACCOUNTING_NOT_SET_UP - invoice step blocked until Accounts > Accounting Settings is filled in');
    }
    expect(reply.ok(), 'invoice posted').toBe(true);
    invoiceId = Number((JSON.parse(body || '{}') as any).id) || NaN;
    moneyRecorded = true;
    const inv = (await apiCall('GET', `/accounts/agent-invoices?Page=1&PageSize=50`)).json;
    const mine = (inv?.items || []).find((x: any) => x.reservationId === resId() || x.reservationRef === ref);
    console.log('invoice in the list: ' + JSON.stringify(mine));
    if (!invoiceId && mine) invoiceId = mine.id;
    expect(mine, 'invoice listed').toBeTruthy();
    const un = (await apiCall('GET', '/accounts/agent-invoices/uninvoiced')).json as any[];
    expect(un.some(x => x.reservationId === resId()), 'fully invoiced booking leaves To Invoice').toBe(false);
    // ONE shared AED credit line: an invoice in another currency uses it at the exchange rate (owner rule 6 Dec)
    let useAed = offer.price;
    if (CUR !== 'AED') {
      const rate = (await apiCall('GET', `/accounts/exchangerates/resolve?exchangeTypeId=1&from=${CUR}&to=AED&date=${new Date().toISOString().slice(0, 10)}`)).json;
      useAed = r2(offer.price * rate.rate);
      console.log(`invoice ${aed(offer.price)} = AED ${useAed} at ${rate.rate}`);
    }
    const want = r2((USE_AGENT ? creditBase : 10_000) - useAed);
    // give the system up to 30 s (no delay is expected, but rule it out before calling it a bug)
    let credit = await agentCredit();
    for (let i = 0; i < 6 && Math.abs(credit.available - want) > 0.05; i++) { await page.waitForTimeout(5000); credit = await agentCredit(); }
    const wallet = (await apiCall('GET', `/agent/agents/${agentUrl.match(/agents\/(\d+)/)![1]}/wallet`)).json;
    console.log('agent credit after the invoice: ' + JSON.stringify(credit) + ' | wallet API: ' + JSON.stringify(wallet));
    await page.screenshot({ path: test.info().outputPath('credit-after-invoice.png'), fullPage: true });
    const used = Math.abs(credit.available - want) <= (CUR === 'AED' ? 0 : 0.05);
    test.fail(!used, 'KAN-215 (BUG-301): agent invoice posted but the agent credit is not used (owner rule 6 Dec: an ERP booking uses the credit once invoiced)');
    expect(used, `available credit = limit - invoice in AED (${useAed}) -> ${want}`).toBe(true);
    creditBefore = credit;
  });

  test('TC-E2E-06c: Record Receipt - the amount starts at what is due; 0 and a negative amount are refused, nothing is posted', async () => {
    test.setTimeout(240_000);
    const before = (await transactions()).filter(x => !x.isVoided).length;
    const zero = await recordTx('Agent receipt', 0);
    const neg = await recordTx('Agent receipt', -5);
    console.log('receipt prefilled: ' + zero.prefilled + ' | amount 0: enabled ' + zero.enabled + ' reply ' + zero.reply?.status() + ' | -5: enabled ' + neg.enabled + ' reply ' + neg.reply?.status());
    expect(money(zero.prefilled), 'Amount starts at the amount due').toBe(offer.price);
    // money entries only in the booking currency (owner rule 6 Dec) - the Currency list of the receipt dialog
    await openTab(/^Accounting/);
    await page.locator('main').getByRole('button', { name: 'Record Receipt' }).first().click();
    const rd = page.locator('.MuiDialog-paper:visible, [role=dialog]:visible', { hasText: /Record (Agent|Supplier) (Receipt|Refund|Payment)/ }).last();
    await rd.locator('input[value="' + CUR + '"]').first().click();
    const curOpts = (await page.getByRole('option').allInnerTexts()).map(x => x.trim());
    console.log('receipt currency options: ' + JSON.stringify(curOpts));
    await page.keyboard.press('Escape');
    await rd.getByRole('button', { name: 'Cancel', exact: true }).click().catch(() => page.keyboard.press('Escape'));
    expect(curOpts, 'only the booking currency can be chosen').toEqual([CUR]);
    expect(zero.reply?.ok() ?? false, 'amount 0 must not be posted').toBe(false);
    expect(neg.reply?.ok() ?? false, 'a negative amount must not be posted').toBe(false);
    expect((await transactions()).filter(x => !x.isVoided).length, 'nothing posted by the refused amounts').toBe(before);
  });

  test('TC-E2E-06c2: An overpayment (receipt of the amount due + 1,000) is refused (owner rule 6 Dec) - KAN-214', async () => {
    test.setTimeout(180_000);
    const amount = r2(offer.price + 1000);
    const over = await recordTx('Agent receipt', amount);
    const accepted = !!over.reply?.ok();
    console.log('overpayment ' + amount + ': enabled ' + over.enabled + ' reply ' + over.reply?.status());
    // void it at once so the next steps start clean
    for (const x of (await transactions()).filter(x => !x.isVoided && Math.abs(x.amount - amount) < 0.001)) await apiCall('PUT', `/reservations/${resId()}/transactions/${x.id}/void`, { reason: WHY + 'overpayment check (KAN-214)' });
    test.fail(accepted, 'KAN-214 (BUG-300): Record Agent Receipt accepts an overpayment');
    expect(accepted, 'a receipt above the amount due must be refused').toBe(false);
  });

  test('TC-E2E-06d: A part receipt from the agent (AED 1,000 by bank transfer) -> Received 1,000, Due = sell - 1,000, Part paid, listed in Transactions', async () => {
    const ref = REF + '-RCPT-' + STAMP;
    const r = await recordTx('Agent receipt', RCPT, { mode: 'Bank transfer', ref });
    expect(r.reply, 'receipt posted').not.toBeNull();
    expect(r.reply!.ok(), 'receipt ' + r.reply!.status() + ' ' + (await r.reply!.text()).slice(0, 200)).toBe(true);
    moneyRecorded = true;
    await openTab(/^Accounting/);
    expect(await amountAfter('RECEIVED')).toBe(RCPT);
    expect(await amountAfter('DUE FROM AGENT')).toBe(r2(offer.price - RCPT));
    await expect(page.locator('main')).toContainText('Part paid');
    await page.locator('main').getByRole('tab', { name: /^Transactions/ }).click();
    const t = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    console.log('transactions after receipt: ' + t.slice(t.indexOf('Cash position'), t.indexOf('Cash position') + 400));
    expect(t).toMatch(new RegExp('Receipt from agent ' + AGENT + ' Bank transfer · ' + ref + ' \\+ ' + amtRx(RCPT)));
    expect(await amountAfter('Cash position')).toBe(RCPT);
    const tx = (await transactions()).find(x => x.reference === ref);
    console.log('receipt in the API: ' + JSON.stringify(tx));
    const credit = await agentCredit();
    console.log('agent credit after the receipt: ' + JSON.stringify(credit) + ' | before: ' + creditBefore.available);
    test.info().annotations.push({ type: 'note', description: `available credit after a 1,000 receipt: ${credit.available} (before ${creditBefore.available})` });
    expect(credit.available, 'a receipt never lowers the available credit').toBeGreaterThanOrEqual(creditBefore.available);
  });

  test('TC-E2E-06e: A part payment to the supplier (AED 500 on the hotel line) -> Paid 500, Due to suppliers = cost - 500, line Part paid', async () => {
    const ref = REF + '-PAY-' + STAMP;
    await openTab(/^Accounting/);
    await page.locator('main').getByRole('tab', { name: /^(Payable|Suppliers)/ }).click();
    await page.locator('main').getByRole('button', { name: 'Pay Supplier' }).first().click();
    const d = page.locator('.MuiDialog-paper:visible, [role=dialog]:visible').last();
    await expect(d).toContainText('Itinerary line', { timeout: 20_000 });
    const line = (await d.locator('input').first().inputValue());
    console.log('pay supplier - line: ' + line + ' | amount starts at: ' + await d.getByLabel(/^Amount/).first().inputValue());
    expect(line).toContain(HOTEL);
    await d.getByLabel(/^Amount/).first().fill(String(PAY));
    await d.getByPlaceholder('UTR, cheque or card ref').fill(ref);
    await pickBankAccount(d);
    const posted = page.waitForResponse(r => /\/reservations\/\d+\/transactions$/.test(r.url()) && r.request().method() === 'POST', { timeout: 30_000 });
    await d.getByRole('button', { name: 'Record', exact: true }).click();
    const reply = await posted;
    expect(reply.ok(), 'supplier payment ' + reply.status() + ' ' + (await reply.text()).slice(0, 200)).toBe(true);
    moneyRecorded = true;
    await openTab(/^Accounting/);
    await page.locator('main').getByRole('tab', { name: /^(Payable|Suppliers)/ }).click();
    expect(await amountAfter('PAID')).toBe(PAY);
    expect(await amountAfter('DUE TO SUPPLIERS')).toBe(r2(offer.cost - PAY));
    const row = page.locator('main tbody tr', { hasText: HOTEL }).first();
    console.log('payable row: ' + (await row.innerText()).replace(/\s+/g, ' '));
    await expect(row).toContainText('Part paid');
    await page.locator('main').getByRole('tab', { name: /^Transactions/ }).click();
    expect(await amountAfter('Cash position'), 'cash = 1,000 in - 500 out').toBe(r2(RCPT - PAY));
    console.log('all transactions (API): ' + JSON.stringify((await transactions()).map(x => ({ id: x.id, type: x.type, mode: x.mode, amount: x.amount, ref: x.reference, voided: x.isVoided }))));
  });

  // ---- documents (7 Dec 2026): Reservation > Documents renders PDFs (POST /reservations/{id}/documents/render, nothing saved) ----
  const docFindings: string[] = [];
  /** renders the given document types and returns their PDF text (pdftotext -raw, one line per text run) */
  const renderDocs = async (label: string) => {
    const list = (await apiCall('GET', `/reservations/${resId()}/documents`)).json;
    const types: any[] = list?.types ?? [];
    console.log(`${label} document types: ` + types.map(t => `${t.key}${t.available ? '' : ' (off: ' + t.reason + ')'}`).join(' | '));
    const out: Record<string, string> = {};
    const dir = test.info().outputPath('docs');
    fs.mkdirSync(dir, { recursive: true });
    for (const t of types.filter(x => x.available)) {
      const r = await apiCall('POST', `/reservations/${resId()}/documents/render`, { types: [t.key] });
      if (r.status !== 200) { docFindings.push(`${label}: ${t.key} is offered but render answers ${r.status} ${r.text.slice(0, 120)}`); continue; }
      const full = await apiCtx!.fetch(apiBase + `/reservations/${resId()}/documents/render`, { method: 'POST', headers: { Authorization: apiAuth, 'Content-Type': 'application/json' }, data: { types: [t.key] } });
      const docs = await full.json();
      const pdfPath = path.join(dir, `${label}-${t.key}.pdf`);
      fs.writeFileSync(pdfPath, Buffer.from(docs[0].pdf, 'base64'));
      out[t.key] = execFileSync('pdftotext', ['-raw', pdfPath, '-'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().replace(/�/g, '-').replace(/[ \t]+/g, ' ');
    }
    return { types, out };
  };
  const docMoney = (t: string, label: string) => { const m = t.match(new RegExp(label + ' -? ?(?:' + CUR_RX + ') ?([0-9,]+[.][0-9]{2})')); return m ? money(m[1]) : NaN; };

  test('TC-E2E-06f: Documents while the booking is live (invoice posted, part receipt, part supplier payment) - every document carries the right booking, guests, hotel, dates, numbers and money', async () => {
    test.setTimeout(240_000);
    const { types, out } = await renderDocs('live');
    const inv = invoiceId ? (await apiCall('GET', `/accounts/agent-invoices/${invoiceId}`)).json : null;
    const due = r2(offer.price - RCPT);
    const ref = reservationUrl.match(/reservations\/(\d+)/)![1].padStart(6, '0');
    const f = (s: string) => docFindings.push('live: ' + s);
    for (const k of ['itinerary', 'invoice-customer', 'invoice-agent', 'receipt', 'voucher', 'confirmation', 'statement']) if (!out[k]) f(`${k} not available (${types.find(t => t.key === k)?.reason ?? 'not listed'})`);
    for (const [k, t] of Object.entries(out)) {
      console.log(`----- ${k}\n${t.split('\n').filter(Boolean).join(' | ').slice(0, 1200)}`);
      if (!t.includes(ref)) f(`${k}: booking ${ref} not on it`);
      if (k !== 'receipt' && !t.includes(LEAD_FULL)) f(`${k}: lead traveller missing`);
    }
    for (const k of ['invoice-customer', 'invoice-agent']) {
      const t = out[k]; if (!t) continue;
      if (inv?.number && !t.includes(inv.number)) f(`${k}: number on the PDF is "${(t.match(/No\. (\S+)/) || [])[1]}" but the posted invoice is ${inv.number}`);
      if (docMoney(t, 'Total') !== offer.price) f(`${k}: Total ${docMoney(t, 'Total')} (expected ${offer.price})`);
      if (docMoney(t, 'Paid') !== RCPT) f(`${k}: Paid ${docMoney(t, 'Paid')} (expected the receipt ${RCPT})`);
      if (docMoney(t, 'Balance due') !== due) f(`${k}: Balance due ${docMoney(t, 'Balance due')} (expected ${due})`);
      const words = (t.match(/Amount in words: ([^\n]+)/) || [])[1] || '';
      const cents = Math.round((offer.price % 1) * 100);
      if (cents && !/fils|cents|and [a-z]+ *$/i.test(words)) f(`${k}: amount in words "${words.trim()}" for ${offer.price} drops the ${cents} fils / cents and the currency`);
    }
    if (out.receipt && !new RegExp(amtRx(RCPT)).test(out.receipt)) f(`receipt: the AED ${RCPT} received is not on it`);
    if (out.voucher) {
      for (const s of [confirmation, HOTEL, SECOND_FULL]) if (!out.voucher.includes(s)) f(`voucher: "${s}" missing`);
      if (!/Confirmed/.test(out.voucher)) f('voucher: status is not Confirmed');
    }
    if (out.confirmation && docMoney(out.confirmation, 'Total') !== offer.price) f(`confirmation: Total ${docMoney(out.confirmation, 'Total')}`);
    if (out.statement) {
      if (docMoney(out.statement, 'Paid') !== RCPT) f(`statement: Paid ${docMoney(out.statement, 'Paid')} (expected ${RCPT})`);
      if (/by \.|by\s*$/m.test(out.statement)) f(`statement: "${(out.statement.match(/Balance due[^\n]*by[^\n]*/) || [''])[0].trim()}" - the due date is empty`);
    }
    if (out.itinerary && !/3 nights/.test(out.itinerary)) f('itinerary: "3 nights" missing');
    console.log('DOCUMENT FINDINGS (live): ' + JSON.stringify(docFindings, null, 1));
  });

  test('TC-E2E-07: Cancel the reservation (inside the free-cancellation window) -> status Cancelled, nothing is charged', async () => {
    if (CHARGED) {
      // what the line's own cancellation endpoint says it costs to cancel today
      const items: any[] = (await apiCall('GET', `/reservations/${resId()}/itinerary`)).json ?? [];
      for (const it of items) console.log(`line ${it.id} cancellation today: ` + (await apiCall('GET', `/reservations/${resId()}/itinerary/${it.id}/cancellation`)).text);
    }
    await openTab(/^Summary/);
    const { asked, dialogText, reply, chargeShown } = await setReservationStatus('Cancelled');
    console.log('cancel asked Are you sure: ' + asked + ' | reply ' + reply?.status() + ' ' + reply?.url() + ' | body ' + (reply?.request().postData() || '').slice(0, 300) + ' | charge field ' + chargeShown + ' | dialog: ' + dialogText.slice(0, 900));
    if (CHARGED) {
      // owner rule 6 Dec: the back-office cancellation charge comes AUTOMATICALLY from the contract policy (staff may change it); empty / 0 = bug
      const expected = chargeOf(offer.price);
      cancelCharge = expected;
      test.info().annotations.push({ type: 'cancellation', description: `${CANCEL_PCT}% of ${offer.price} = ${expected}; dialog charge field "${chargeShown}"` });
      const shown = chargeShown === null ? NaN : money(chargeShown || '0');
      if (shown !== expected) console.log(`BUG: cancellation charge not taken from the contract policy - expected ${expected} (${CANCEL_PCT}%), dialog charge field ${chargeShown === null ? 'MISSING' : '"' + chargeShown + '"'}, cancel PUT cancellationCharge ${JSON.stringify(reply?.request().postDataJSON()?.changes?.[0]?.cancellationCharge)}`);
      // the journey goes on so TC-E2E-08 shows what is billed / credited after this cancellation
    }
    expect(asked, 'v1.0.2: cancelling shows the "Cancel Reservation" dialog (BUG-130 fixed)').toBe(true);
    expect(dialogText).toContain('Every product below will be cancelled');
    expect(dialogText).toContain('Confirmed → Cancelled');
    expect(dialogText).toContain(confirmation);
    expect(reply, 'cancel request sent').not.toBeNull();
    expect(reply!.ok(), 'cancel failed ' + reply!.status()).toBe(true);
    await page.reload();
    await page.getByRole('tab').filter({ hasText: /^Summary/ }).first().waitFor({ timeout: 90_000 });
    await expect(page.locator('main [aria-label="Change reservation status"] button').first()).toContainText('Cancelled', { timeout: 30_000 });
    await listByName(LEAD_FULL);
    await expect(page.locator('main tbody tr', { hasText: LEAD_FULL })).toContainText('Cancelled', { timeout: 30_000 });
    if (!asked) test.info().annotations.push({ type: 'known bug', description: 'BUG-130 (SAH-214): a confirmed reservation is cancelled with one click - no "Are you sure?" and no cancellation charge shown' });
  });

  test('TC-E2E-08: After the free cancellation the hotel line is Cancelled, nothing is billed or cost, and the money already moved is owed back (agent is owed 1,000, supplier owes back 500)', async () => {
    await openTab(/^Itinerary/);
    const lineStatus = await page.locator('main [aria-label="Change service status"] button').first().getAttribute('aria-label');
    expect(lineStatus, 'hotel line cancelled with the reservation (BUG-131 fixed)').toMatch(/Status: Cancelled/);
    await openTab(/^Accounting/);
    const rec = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    console.log('receivable after cancel: ' + rec.slice(rec.indexOf('Receivable'), rec.indexOf('Receivable') + 450));
    const billed = await amountAfter('BILLED'), received = await amountAfter('RECEIVED'), agentDue = await signedAfter('DUE FROM AGENT');
    await page.locator('main').getByRole('tab', { name: /^(Payable|Suppliers)/ }).click();
    const pay = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    console.log('payable after cancel: ' + pay.slice(pay.indexOf('DUE TO SUPPLIERS') - 10, pay.indexOf('DUE TO SUPPLIERS') + 450));
    const cost = await amountAfter('COST'), paid = await amountAfter('PAID'), supplierDue = await signedAfter('DUE TO SUPPLIERS');
    console.log({ billed, received, agentDue, cost, paid, supplierDue });
    if (CHARGED) {
      // owner rules 6 Dec: the charge (contract policy %) stays billed to the agent; the supplier keeps the same % of the cost;
      // the invoice is credited for the refundable part only; only the refundable part of the credit comes back
      const supCharge = chargeOf(offer.cost);
      const st = (await apiCall('GET', `/reservations/${resId()}/statement`)).json;
      const inv = invoiceId ? (await apiCall('GET', `/accounts/agent-invoices/${invoiceId}`)).json : null;
      const credit = await agentCredit();
      console.log(`charged cancel ${CANCEL_PCT}%: expected agent charge ${cancelCharge}, supplier charge ${supCharge} | statement ${JSON.stringify(st?.totals)} | invoice status ${inv?.status} credited ${inv?.creditedAmount} | credit ${JSON.stringify({ available: credit.available, limit: credit.limit })}`);
      expect.soft(billed, `charged cancel: the agent is billed the ${CANCEL_PCT}% charge`).toBe(cancelCharge);
      expect.soft(agentDue, 'agent due = charge - received').toBe(r2(cancelCharge - RCPT));
      expect.soft(cost, `charged cancel: the supplier cost = ${CANCEL_PCT}% of the cost`).toBe(supCharge);
      expect.soft(supplierDue, 'supplier due = supplier charge - paid').toBe(r2(supCharge - PAY));
      expect(received).toBe(RCPT);
      expect(paid).toBe(PAY);
      if (invoiceId) expect.soft(st?.totals?.[0]?.credited, 'credit note for the refundable part (sell - charge)').toBe(r2(offer.price - cancelCharge));
      expect.soft(credit.available, 'partly refundable: the charge stays used on the credit line (owner rule 6 Dec; see KAN-215)').toBe(r2(fullCredit(credit) - cancelCharge));
      return;
    }
    expect(billed, 'free cancellation: nothing billed to the agent').toBe(0);
    expect(received, 'the 1,000 received stays on record').toBe(RCPT);
    expect(agentDue, 'the agent is owed its 1,000 back (due -1,000)').toBe(-RCPT);
    expect(cost, 'free cancellation: no supplier cost').toBe(0);
    expect(paid, 'the 500 paid stays on record').toBe(PAY);
    expect(supplierDue, 'the supplier owes the 500 back (due -500)').toBe(-PAY);
    const inv = invoiceId ? (await apiCall('GET', `/accounts/agent-invoices/${invoiceId}`)).json : null;
    console.log('invoice after cancel: ' + JSON.stringify(inv).slice(0, 500));
    const st = (await apiCall('GET', `/reservations/${resId()}/statement`)).json;
    console.log('statement after cancel: ' + JSON.stringify(st?.totals));
    const tot = st?.totals?.[0] || {};
    if (invoiceId) expect(tot.invoiced, 'invoice raised in TC-E2E-06b2').toBe(offer.price);
    // owner rule 6 Dec: a free cancellation of an invoiced booking raises the credit note automatically - KAN-222 (BUG-308): it does not
    if (invoiceId && tot.credited !== offer.price) {
      console.log(`KNOWN BUG KAN-222: no credit note after the free cancellation (credited ${tot.credited}, due on invoices ${tot.dueFromAgent})`);
      test.info().annotations.push({ type: 'known-bug', description: `KAN-222: invoice ${invoiceId} not credited after the free cancellation (credited ${tot.credited})` });
    } else if (invoiceId) console.log('credit note raised - KAN-222 looks fixed');
    const credit = await agentCredit();
    console.log('agent credit after the free cancellation: ' + JSON.stringify(credit));
    expect(credit.available, 'fully refundable cancellation gives the credit back (user rule 6 Dec)').toBe(fullCredit(credit));
  });

  test('TC-E2E-08a: Documents after the free cancellation - confirmation says Cancelled, a credit note for the whole invoice, nothing left due on the invoice / statement, no voucher for a cancelled service', async () => {
    test.skip(CHARGED, 'CANCEL_DAYS mode: checked by the charge steps');
    test.setTimeout(240_000);
    const { types, out } = await renderDocs('cancelled');
    const inv = invoiceId ? (await apiCall('GET', `/accounts/agent-invoices/${invoiceId}`)).json : null;
    const f = (s: string) => docFindings.push('after cancel: ' + s);
    for (const [k, t] of Object.entries(out)) console.log(`----- ${k} (cancelled)\n${t.split('\n').filter(Boolean).join(' | ').slice(0, 1200)}`);
    if (out.confirmation && !/Cancelled/.test(out.confirmation)) f('confirmation does not say Cancelled');
    if (!out['credit-note']) f(`no credit note document (${types.find(t => t.key === 'credit-note')?.reason})`);
    else {
      if (docMoney(out['credit-note'], 'Total credited') !== offer.price) f(`credit note: Total credited ${docMoney(out['credit-note'], 'Total credited')} (expected ${offer.price})`);
      if (inv?.number && !out['credit-note'].includes(inv.number)) f(`credit note is "against invoice ${(out['credit-note'].match(/(INV-[0-9-]+)/) || [])[1]}" but the posted invoice is ${inv.number} - and accounting has no credit note (KAN-222)`);
    }
    for (const k of ['invoice-customer', 'invoice-agent', 'statement', 'confirmation']) {
      const t = out[k]; if (!t) continue;
      const bal = docMoney(t, 'Balance due');
      if (bal === offer.price || bal === r2(offer.price - RCPT)) f(`${k}: still "Balance due ${CUR} ${bal}" after the free cancellation (the credit note credits it all; the agent is owed ${RCPT})`);
    }
    // owner 22 Nov 2026: invoice + voucher stay available for cancelled bookings - the voucher must then say Cancelled
    if (out.voucher && !/Cancelled/.test(out.voucher)) f('the voucher of the cancelled hotel does not say Cancelled');
    if (out.itinerary && !/Cancelled/i.test(out.itinerary)) f('the itinerary document lists the cancelled hotel as a normal stay (no "Cancelled")');
    console.log('DOCUMENT FINDINGS (all): ' + JSON.stringify(docFindings, null, 1));
  });

  test('TC-E2E-08b: Refund the agent 1,000 and get 500 back from the supplier, by the same method (bank transfer) -> nobody owes anything, cash position 0, the agent credit is whole again', async () => {
    test.skip(CHARGED, 'CANCEL_DAYS mode: the settlement steps assume a free cancellation');
    const a1 = await recordTx('Agent refund', RCPT, { mode: 'Bank transfer', ref: REF + '-RFND-' + STAMP });
    console.log('agent refund: prefilled ' + a1.prefilled + ' reply ' + a1.reply?.status() + ' ' + a1.dialogText.slice(0, 200));
    expect(a1.reply?.ok(), 'agent refund ' + a1.reply?.status()).toBe(true);
    const s1 = await recordTx('Supplier refund', PAY, { mode: 'Bank transfer', ref: REF + '-SRFND-' + STAMP });
    console.log('supplier refund: prefilled ' + s1.prefilled + ' reply ' + s1.reply?.status() + ' ' + s1.dialogText.slice(0, 200));
    expect(s1.reply?.ok(), 'supplier refund ' + s1.reply?.status()).toBe(true);
    moneySettled = true;
    await openTab(/^Accounting/);
    expect(await signedAfter('DUE FROM AGENT'), 'agent owes / is owed nothing').toBe(0);
    await page.locator('main').getByRole('tab', { name: /^(Payable|Suppliers)/ }).click();
    expect(await signedAfter('DUE TO SUPPLIERS'), 'supplier owes / is owed nothing').toBe(0);
    await page.locator('main').getByRole('tab', { name: /^Transactions/ }).click();
    const t = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
    console.log('transactions at the end: ' + t.slice(t.indexOf('Cash position'), t.indexOf('Cash position') + 700));
    expect(await signedAfter('Cash position'), 'in 1,000 - out 1,000 - out 500 + in 500').toBe(0);
    expect(t, 'refund listed with its mode and reference').toContain('Bank transfer · ' + REF + '-RFND-' + STAMP);
    const credit = await agentCredit();
    console.log('agent credit at the end: ' + JSON.stringify(credit));
    expect(credit.available, 'a cancelled, settled booking holds no credit').toBe(fullCredit(credit));
    expect(credit.available, 'credit not changed by receipts / refunds of an ERP booking').toBeGreaterThanOrEqual(creditBefore.available);
  });

  test('TC-E2E-08c: Audit History records the journey - booking created, receipt / payment / refunds, the voided overpayment and the cancellation, each with who and when, in readable words', async () => {
    test.skip(CHARGED, 'CANCEL_DAYS mode: the settlement steps assume a free cancellation');
    test.setTimeout(180_000);
    const au = (await apiCall('GET', `/core/audit?entityName=Reservation&entityId=${resId()}&includeChildren=true&Page=1&PageSize=300`)).json;
    const items: any[] = au?.items ?? [];
    const line = (e: any) => `${e.entityName}|${e.action}|${e.userName}|${(e.changes || []).map((c: any) => c.propertyName + '=' + c.newValue).join('; ').slice(0, 160)}`;
    console.log('audit entries: ' + items.length + '\n' + items.map(line).join('\n'));
    expect(items.length, 'audit entries for the reservation').toBeGreaterThan(0);
    expect(items.filter(e => !e.userName || !e.changedAt).map(line), 'every entry says who and when').toEqual([]);
    const text = items.map(line).join('\n');
    expect(items.some(e => e.entityName === 'Reservation' && e.action === 'Created'), 'reservation created').toBe(true);
    expect(text, 'cancellation recorded').toMatch(/Cancelled/);
    const money = items.filter(e => /Transaction|Receipt|Payment|Refund/i.test(e.entityName + ' ' + (e.entityLabel || '')));
    console.log('money audit entries: ' + money.length);
    // KAN-223 (BUG-309): the money entries are audited only as their own ReservationTransaction entries, not in the reservation history
    const moneyInHistory = money.length >= 4;
    if (!moneyInHistory) {
      const txs = await transactions();
      const own = await Promise.all(txs.map(async x => ((await apiCall('GET', `/core/audit?entityName=ReservationTransaction&entityId=${x.id}&Page=1&PageSize=20`)).json?.items ?? []).length));
      console.log(`KNOWN BUG KAN-223: no money entries in the reservation history; own audit entries per transaction: ${JSON.stringify(txs.map((x, i) => x.id + ':' + own[i]))}`);
      test.info().annotations.push({ type: 'known-bug', description: 'KAN-223: reservation Audit History has no receipts / payments / refunds / voids' });
      expect(own.every(n => n > 0), 'each money entry is at least audited on its own').toBe(true);
    } else expect(text, 'the receipt amount is in the history').toMatch(/1,?000(\.00)?/);
    expect(text, 'raw JSON in the history (BUG-109)').not.toMatch(/"itemId"|\{"/);
    expect(text, 'internal ids in the history (BUG-108)').not.toMatch(/-9223372036854\d+/);
    // the same on screen: Audit History icon in the reservation header
    await openTab(/^Summary/);
    await page.locator('main [aria-label="Audit History"], main button[aria-label*="Audit History"]').first().click();
    const panel = page.locator('[role=dialog]:visible, .MuiDrawer-paper:visible').last();
    await expect(panel).toContainText(/Cancelled/, { timeout: 30_000 });
    const shown = (await panel.innerText()).replace(/\s+/g, ' ');
    console.log('audit history panel: ' + shown.slice(0, 1500));
    await page.screenshot({ path: test.info().outputPath('audit-history.png'), fullPage: true });
    if (moneyInHistory) expect(shown, 'receipt shown in the history panel (v1.0.2 writes it unformatted: "Amount 1000")').toMatch(new RegExp(amtRx(RCPT) + '|Amount ' + RCPT + '\\b'));
    expect(shown).not.toMatch(/"itemId"|-9223372036854\d+/);
    await page.keyboard.press('Escape');
  });

  test('TC-E2E-09: After the cancellation the rooms go back to the allotment (KAN-174) - active holds back to the count before booking', async () => {
    const after = await holds();
    console.log('allotment after cancel: ' + JSON.stringify(after) + ' | before booking: ' + JSON.stringify(holdsBefore));
    expect(holdsBefore, 'figures read before booking').not.toBeNull();
    expect(after.activeHolds, 'active holds after the cancellation').toBe(holdsBefore!.activeHolds);
  });
  test('TC-E2E-10: After everything is settled, no money entry may go above its open amount (owner rule 6 Dec): agent receipt > due, agent refund > received, supplier payment > due, supplier refund > paid are all refused', async () => {
    test.skip(CHARGED, 'CANCEL_DAYS mode: the settlement steps assume a free cancellation');
    test.setTimeout(300_000);
    const accepted: string[] = [];
    for (const kind of ['Agent receipt', 'Agent refund', 'Supplier payment', 'Supplier refund'] as TxKind[]) {
      const r = await recordTx(kind, 1, { ref: REF + '-LIMIT-' + STAMP });
      console.log(`limit: ${kind} AED 1.00 when nothing is open -> enabled ${r.enabled} reply ${r.reply?.status()} ${r.reply ? (await r.reply.text()).slice(0, 160) : ''}`);
      if (r.reply?.ok()) accepted.push(kind);
    }
    // void whatever got through, so the booking ends settled
    for (const x of (await transactions()).filter(x => !x.isVoided && x.reference === REF + '-LIMIT-' + STAMP)) await apiCall('PUT', `/reservations/${resId()}/transactions/${x.id}/void`, { reason: WHY + 'limit check' });
    if (accepted.includes('Agent receipt')) test.info().annotations.push({ type: 'known bug', description: 'KAN-214 (BUG-300): receipt overpayment accepted' });
    if (accepted.some(k => k !== 'Agent receipt')) test.info().annotations.push({ type: 'known bug', description: 'KAN-224 (BUG-310): refund / supplier payment / supplier refund above the open amount accepted' });
    test.fail(accepted.length > 0, 'KAN-214 / KAN-224: money entries above the open amount are accepted');
    expect(accepted, 'entries accepted although nothing was open').toEqual([]);
  });

  test('TC-E2E-11: Document problems found in TC-E2E-06f / 08a (each raised in Jira; listed here so the run shows them)', async () => {
    console.log('DOCUMENT FINDINGS: ' + JSON.stringify(docFindings, null, 1));
    // raised 7 Dec: KAN-228 numbers, KAN-229 amount in words, KAN-230 statement due date, KAN-231 balance after cancel, KAN-232 voucher / itinerary of a cancelled service
    const known = /number on the PDF|against invoice|amount in words|due date is empty|still "Balance due|itinerary document lists the cancelled/;
    const unknown = docFindings.filter(x => !known.test(x));
    test.fail(docFindings.length > 0 && unknown.length === 0, 'KAN-228..232: known document bugs');
    expect(unknown, 'NEW document problems (not yet in Jira)').toEqual([]);
    expect(docFindings, 'document problems').toEqual([]);
  });
});
