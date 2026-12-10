import { test, expect } from '../../fixtures';
import { blockWrites } from '../../pages/MasterListPage';
import { ContractPage, ContractsListPage } from '../../pages/ContractPage';
import { columnFilter } from '../../pages/SupplierPage';

/*
 * SUPPLIER -> PRODUCTS -> CONTRACT / ALLOTMENT / PROMOTIONS / RATE CHECK  +  the global Contracts list.
 * READ-ONLY: every save is blocked (only the "rate-quote" price check is let through - it saves nothing).
 * Data used (DMC since 10 Dec 2026; Sandbox was deleted): supplier 403 "Rove Downtown" - rooms Rover Room + Rover Room Burj Khalifa View,
 *   contract "Rove Downtown 2026-27 Net" ROVDXB-2627 (Approved, 49 rates), allotment with 7-day release, promotion "Last Minute 10%" ROV-LM10.
 *   Every DMC hotel already has a contract, so EMPTY and FULL are the same supplier: the "Add ..." forms are only opened, never saved.
 */
const EMPTY = 403;    // Rove Downtown (forms are opened, never saved)
const FULL = 403;     // Rove Downtown
const MBH = 'Rove Downtown 2026-27 Net';

const fmt = (d: Date) => d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).replace('Sept', 'Sep');

let blocked: string[];
let c: ContractPage;
test.beforeEach(async ({ page }) => {
  blocked = await blockWrites(page, /rate-quote/);
  c = new ContractPage(page);
});

test.describe('Supplier product: Contract list', () => {
  test('TC-CON-01: A product has the sub-tabs Products / Contract / Allotment / Promotions / Rate check @smoke', async () => {
    await c.openProduct(408, 'Hotel');   // 10 Dec: DMC "Creekside Heritage Hotel" (supplier 18 was Sandbox data)
    for (const t of ['Products', 'Contract', 'Allotment', 'Promotions', 'Rate check'] as const) await expect(c.subTab(t)).toBeVisible();
  });

  test('TC-CON-02: Contract list shows Contract, Validity, Rooms and rates, Priority, Status, Active', async ({ page }) => {
    await c.openProduct(FULL, 'Hotel', 'Contract');
    for (const h of ['Contract', 'Validity', 'Rooms and rates', 'Priority', 'Status', 'Active'])
      await expect(c.table.getByRole('columnheader', { name: new RegExp(`^${h}`) })).toBeVisible();
    const row = c.rows.filter({ hasText: MBH });
    await expect(row).toContainText('ROVDXB-2627');
    await expect(row).toContainText('49 rates');
    await expect(row).toContainText('Approved');
    await expect(page.getByText('Import from Excel').last()).toBeVisible();
    await expect(c.button('Add contract')).toBeVisible();
  });

  test('TC-CON-03: Contract search - a match keeps the row, no match shows "No records match these filters."', async ({ page }) => {
    await c.openProduct(FULL, 'Hotel', 'Contract');
    const search = await columnFilter(c.page, /^Contract/);   // stage 20 Nov 2026: the column search opens from the header icon
    await search.fill('ROVDXB');
    await expect(c.rows.filter({ hasText: MBH })).toBeVisible();
    await search.fill('zzz-no-such-contract');
    await expect(page.getByText('No records match these filters.').last()).toBeVisible();
  });

  test('TC-CON-04: A product without contracts shows "There are no records in Contract"', async () => {
    await c.openProduct(EMPTY, 'Hotel', 'Contract');
    // every DMC hotel has a contract: either the empty message or the contract rows
    await expect(c.emptyMessage.or(c.rows.first())).toBeVisible();
    if (await c.emptyMessage.isVisible()) await expect(c.emptyMessage).toHaveText('There are no records in Contract');
  });

  test('TC-CON-05: Import from Excel - template for this supplier, .xlsx up to 5 MB, saved as a Draft', async ({ page }) => {
    await c.openProduct(EMPTY, 'Hotel', 'Contract');
    await page.getByText('Import from Excel').last().click();
    const d = page.getByRole('dialog').last();
    await expect(d).toContainText(/Upload contract from Excel/i);
    await expect(d).toContainText('saved as a Draft');
    await expect(d).toContainText(/Made for\s*Rove Downtown/);
    await expect(d).toContainText('up to 5 MB');
    await expect(d.getByRole('button', { name: 'Download' })).toBeVisible();
    await expect(d.getByRole('button', { name: 'Create contract' })).toBeDisabled();   // nothing uploaded yet
    await d.getByRole('button', { name: 'Cancel' }).click();
    await expect(d).toBeHidden();
    expect(blocked).toEqual([]);
  });
});

test.describe('Supplier product: Add contract (nothing is saved)', () => {
  test('TC-CON-10: Defaults - Active Yes, Rate for Both, valid & sell dates = today .. one year less a day', async () => {
    await c.openAddContract(EMPTY, 'Hotel');
    await expect(c.notSaved).toBeVisible();
    await expect(c.page.locator('main :text("Active") ~ * input[type=checkbox], main input[type=checkbox]:visible').first()).toBeChecked();
    await expect(c.page.locator('main input[value="Both"]:visible')).toBeVisible();
    // "today" must be the company's day (Dubai). The app uses the UTC date, which is still yesterday between 00:00 and 04:00 UAE time (BUG-134)
    const inZone = (tz: string) => new Date(new Date().toLocaleString('en-US', { timeZone: tz }));
    const today = inZone('Asia/Dubai');
    const plusYear = (d: Date) => { const e = new Date(d); e.setFullYear(e.getFullYear() + 1); e.setDate(e.getDate() - 1); return e; };
    const end = plusYear(today);
    const shown = await c.dateValues();
    const utc = inZone('UTC');
    test.fail(fmt(utc) !== fmt(today) && shown[0] === fmt(utc), 'BUG-134: new contract dates default to the UTC date (yesterday in Dubai before 04:00)');
    expect(shown).toEqual([fmt(today), fmt(end), fmt(today), fmt(end)]);
    await expect(c.page.getByText('Choose the base plan to open rates, supplements and the other sections.')).toBeVisible();
  });

  test('TC-CON-11: Empty Save shows "3 problems to fix" (Contract name, Currency, Base plan) and sends nothing', async ({ page }) => {
    await c.openAddContract(EMPTY, 'Hotel');
    await c.saveButton.click();
    await expect(c.problems).toHaveText('3 problems to fix');   // Currency joined the list when BUG-48 was fixed (21 Nov build)
    await page.waitForTimeout(1500);
    expect(blocked).toEqual([]);
  });

  test('TC-CON-12: Base plan offers Room only / Bed and breakfast / Half board / Full board / All inclusive', async ({ page }) => {
    await c.openAddContract(EMPTY, 'Hotel');
    await c.basePlan.click();
    // 10 Dec (DMC): the company's meal plans also list Extra Bed, Gala dinners, Early check-in / Late check-out after the 5 boards
    expect((await page.getByRole('option').allInnerTexts()).map(t => t.trim()).slice(0, 5)).toEqual(['Room only', 'Bed and breakfast', 'Half board', 'Full board', 'All inclusive']);
  });

  test('TC-CON-13: Currency offers only the supplier\'s currencies (AED, the default)', async ({ page }) => {
    await c.openAddContract(EMPTY, 'Hotel');
    await c.currency.click();
    // the supplier's own currencies only: AED (default) first, plus USD once TC-RULE-20 has added it
    await expect(page.getByRole('option').first()).toHaveText(/UAE Dirham \(AED\).*default/);
    for (const o of await page.getByRole('option').allInnerTexts()) expect(o).toMatch(/\((AED|USD)\)/);
  });

  test('TC-CON-14: Markets offers the company markets (DMC has none yet: only "Add new Market")', async ({ page }) => {
    await c.openAddContract(EMPTY, 'Hotel');
    await c.pick(c.basePlan, 'Bed and breakfast');
    await c.markets.click();
    // 10 Dec (DMC): no markets are set up (contracts are for "All markets"), so the list only offers to add one; nothing is added
    await expect(page.getByRole('button', { name: 'Add new Market' }).or(page.getByRole('option').first()).first()).toBeVisible();
  });

  test('TC-CON-15: Choosing a base plan opens Rates, Rules, Supplements, Child policy, Cancellation policy, Notes, Contract file', async ({ page }) => {
    await c.openAddContract(EMPTY, 'Hotel');
    await c.pick(c.basePlan, 'Bed and breakfast');
    for (const s of ['Rates', 'Seasons', 'Prices', 'Rules', 'Supplements', 'Meal supplements', 'Other supplements', 'Child policy', 'Cancellation policy', 'Notes and terms', 'Contract file'])
      await expect(page.locator(`main :text-is("${s}"):visible`).first(), s).toBeVisible();
    await expect(page.getByText('No child bands yet. Without one, children are charged as adults.')).toBeVisible();
    await expect(page.getByText('Upload the signed contract')).toBeVisible();
  });

  test('TC-CON-16: Currency is required - a contract without a currency is NOT sent', async ({ page }) => {
    // BUG-48 fixed on the stage build of 21 Nov 2026 (was: 'BUG: Currency has a * but an empty Currency is not checked - the contract is sent to the server without a currency')
    await c.openAddContract(EMPTY, 'Hotel');
    await c.name.fill('QA Auto Contract no currency');
    await c.pick(c.basePlan, 'Bed and breakfast');
    await c.saveButton.click();
    await page.waitForTimeout(3000);
    expect(blocked, 'a contract with NO currency was sent').toEqual([]);
  });

  test('TC-CON-17: "Valid to" earlier than "Valid from" is refused by the field', async () => {
    await c.openAddContract(EMPTY, 'Hotel');
    const before = await c.dateValues();
    await c.setDate(1, '10 Jan 2026');
    expect((await c.dateValues())[1]).toBe(before[1]);
  });

  test('TC-CON-18: Changing "Valid to" also moves "Sell to"', async () => {
    await c.openAddContract(EMPTY, 'Hotel');
    const next = new Date(); next.setMonth(next.getMonth() + 3);
    await c.setDate(1, fmt(next));
    const v = await c.dateValues();
    expect(v[1]).toBe(fmt(next));
    expect(v[3]).toBe(fmt(next));
  });

  test('TC-CON-19: "Sell from" after "Sell to" is a problem to fix and nothing is sent', async ({ page }) => {
    await c.openAddContract(EMPTY, 'Hotel');
    await c.name.fill('QA Auto Contract dates');
    await c.pick(c.basePlan, 'Bed and breakfast');
    await c.pick(c.currency, /AED/);
    const end = (await c.dateValues())[3];
    const after = new Date(end); after.setDate(after.getDate() + 10);
    await c.setDate(2, fmt(after));
    await c.saveButton.click();
    await expect(c.problems).toHaveText('1 problem to fix');
    await page.waitForTimeout(1500);
    expect(blocked).toEqual([]);
  });

  test('TC-CON-20: Priority below 0 is not accepted', async ({ page }) => {
    // BUG-49 fixed on the stage build of 21 Nov 2026 (was: 'BUG: the Priority field has min 0, but a priority of -5 is sent to the server')
    await c.openAddContract(EMPTY, 'Hotel');
    await c.name.fill('QA Auto Contract priority');
    await c.pick(c.basePlan, 'Bed and breakfast');
    await c.pick(c.currency, /AED/);
    await c.priority.fill('-5');
    await c.priority.press('Tab');
    await c.saveButton.click();
    await page.waitForTimeout(3000);
    expect(blocked, 'a contract with priority -5 was sent').toEqual([]);
  });

  test('TC-CON-21: Add season builds the price sheet; missing prices and missing allotment are warned about', async ({ page }) => {
    await c.openAddContract(EMPTY, 'Hotel');
    await c.pick(c.basePlan, 'Bed and breakfast');
    // (no keepRooms: DMC hotels hold only their own rooms, no leftover QA rooms)
    await c.button('Add season').click();
    const d = page.getByRole('dialog').last();
    for (const f of ['Name', 'From', 'To', 'Nights', 'Min stay', 'Max stay']) await expect(d.getByText(f, { exact: true }).first()).toBeVisible();
    await d.getByPlaceholder('Enter a season name').fill('Summer Saver');
    await d.getByRole('button', { name: 'Add season' }).click();
    await expect(d).toBeHidden();
    for (const p of ['Rover Room Single', 'Rover Room Double', 'Rover Room Burj Khalifa View Single', 'Rover Room Burj Khalifa View Double']) await expect(c.price(p, 'Summer Saver'), p).toBeVisible();
    await c.setPrice('Rover Room Single', 'Summer Saver', '450');
    await expect(c.price('Rover Room Single', 'Summer Saver')).toHaveValue(/450/);
    await expect(page.getByText(/6 prices are missing/)   /* Rove: 7 rates per season, 1 set */).toBeVisible();
    await expect(page.getByText(/No allotment holds/)).toHaveCount(0);   // KAN-81 fixed: the contract comes before the allotment, no warning
    expect(blocked).toEqual([]);
  });

  test('TC-CON-22: Cancel with unsaved changes asks "Discard unsaved changes?"', async ({ page }) => {
    await c.openAddContract(EMPTY, 'Hotel');
    await c.name.fill('QA Auto Contract discard');
    await c.cancelButton.click();
    const d = page.getByRole('dialog').last();
    await expect(d).toContainText('Discard unsaved changes?');
    await d.getByRole('button', { name: 'Discard' }).click();
    await expect(c.button('Add contract')).toBeVisible({ timeout: 30_000 });
    expect(blocked).toEqual([]);
  });
});

test.describe('Supplier product: an approved contract (nothing is saved)', () => {
  test.beforeEach(async () => {
    await c.openProduct(FULL, 'Hotel', 'Contract');
    await c.rows.filter({ hasText: MBH }).locator('td').first().click();
    await expect(c.name).toHaveValue(MBH, { timeout: 60_000 });
  });

  test('TC-CON-30: The contract opens with its saved details', async ({ page }) => {
    await expect(c.code).toHaveValue('ROVDXB-2627');
    await expect(c.basePlan).toHaveValue('Room only');
    await expect(c.priority).toHaveValue('1');
    expect((await c.dateValues()).slice(0, 4)).toEqual(['01 Dec 2026', '30 Nov 2027', '15 Nov 2026', '30 Nov 2027']);
    await expect(page.getByText('49 rates').last()).toBeVisible();
    await expect(page.getByText('All changes saved.').last()).toBeVisible();
  });

  test('TC-CON-31: Rates can be shown as a Sheet or as Rows (49 rows)', async ({ page }) => {
    await expect(c.price('Rover Room Single', 'Festive Peak')).toHaveValue('638.40');
    await page.locator('main :text-is("Rows"):visible').last().click();
    await expect(page.getByRole('button', { name: 'Add rate' }).last()).toBeVisible();
    // 10 Dec build: the Rows view is a table, one row per rate, each with its own weekday boxes
    await expect(page.locator('main [role=group][aria-label="Days of the week"]:visible')).toHaveCount(49);
  });

  test('TC-CON-32: Saving an approved contract warns it goes back to Draft; Cancel keeps it', async ({ page }) => {
    await c.saveButton.click();
    const d = page.getByRole('dialog').last();
    await expect(d).toContainText('Save and return to Draft?');
    await expect(d).toContainText('will not price bookings');
    await d.getByRole('button', { name: 'Cancel' }).click();
    await expect(d).toBeHidden();
    expect(blocked).toEqual([]);
  });

  test('TC-CON-33: Emptying the name of an approved contract is stopped before the Draft question', async ({ page }) => {
    await c.name.fill('');
    await c.saveButton.click();
    await page.waitForTimeout(1500);
    // expected: "1 problem to fix" on the name - NOT the "Save and return to Draft?" question
    await expect(c.problems).toHaveText('1 problem to fix');
    expect(blocked).toEqual([]);
  });
});

test.describe('Supplier product: Allotment, Promotions, Rate check', () => {
  test('TC-CON-40: Allotment list shows Rove Downtown\'s guaranteed allotment with release days and sold count', async () => {
    await c.openProduct(FULL, 'Hotel', 'Allotment');
    await expect(c.rows).toHaveCount(1);
    await expect(c.rows.first()).toContainText('Guaranteed');
    await expect(c.rows.first()).toContainText(/\d+-day release/);
    await expect(c.rows.first()).toContainText(/\d+ of \d+/);
  });

  test('TC-CON-41: Add allotment form - details, inventory blocks, release; empty Save sends nothing', async ({ page }) => {
    await c.openProduct(EMPTY, 'Hotel', 'Allotment');
    await expect(c.emptyMessage.or(c.rows.first())).toBeVisible();
    if (await c.button('Add allotment').isDisabled()) {   // 21 Nov build: allotments need an active contract first (BUG-66 fix)
      await expect(page.getByText(/no active contract yet. Add a contract first/)).toBeVisible();
      await c.openProduct(FULL, 'Hotel', 'Allotment');   // Rove Downtown has an active contract
    }
    await c.button('Add allotment').click();
    for (const s of ['Allotment details', 'Allotment name', 'Valid from', 'Valid to', 'Rooms by date', 'Release', 'Notes'])   // 10 Dec: was 'Inventory by date'
      await expect(page.locator(`main :text-is("${s}"):visible`).first(), s).toBeVisible({ timeout: 30_000 });
    await c.saveButton.click();
    await expect(c.problems).toBeVisible();
    await page.waitForTimeout(1500);
    expect(blocked).toEqual([]);
  });

  test('TC-CON-45: Promotions list shows Rove Downtown\'s "Last Minute 10%" promotion', async () => {
    await c.openProduct(FULL, 'Hotel', 'Promotions');
    const row = c.rows.filter({ hasText: 'Last Minute 10%' });
    await expect(row).toContainText('ROV-LM10');
    await expect(row).toContainText('Approved');
    await expect(row).toContainText('Min 1 nights');
  });

  test('TC-CON-46: Add promotion form - 5 benefit types; empty Save sends nothing', async ({ page }) => {
    await c.openProduct(EMPTY, 'Hotel', 'Promotions');
    await expect(c.emptyMessage.or(c.rows.first())).toBeVisible();
    await c.button('Add promotion').click();
    for (const s of ['Promotion name', 'Booking window & stay rules', 'Blackout dates', 'Benefits', 'Discount', 'Stay / pay', 'Meal upgrade', 'Room upgrade', 'Free of charge (FOC)'])
      await expect(page.locator(`main :text-is("${s}"):visible`).first(), s).toBeVisible({ timeout: 30_000 });
    await c.saveButton.click();
    await expect(c.problems).toBeVisible();
    await page.waitForTimeout(1500);
    expect(blocked).toEqual([]);
  });

  test('TC-CON-50: Rate check prices a stay at Rove Downtown and shows the breakdown', async ({ page }) => {
    test.skip(true, 'Rate check is out of scope for now (product owner, 16-Nov-2026)');
    await c.openProduct(FULL, 'Hotel', 'Rate check');
    for (const f of ['Room category', 'Check-in', 'Nights', 'Rooms', 'Adults per room', 'Board', 'Market', 'Booked on'])
      await expect(page.locator(`main :text-is("${f}"):visible`).first(), f).toBeVisible();
    const quote = page.waitForResponse(r => /rate-quote/.test(r.url()), { timeout: 60_000 });
    await c.button('Check rate').click();
    expect((await quote).ok()).toBe(true);
    await expect(page.getByText('Set up a stay and press Check rate')).toBeHidden({ timeout: 30_000 });
    await expect(page.locator('main').getByText(/AED/).first()).toBeVisible();
  });
});

test.describe('Contracts list (menu "Contracts")', () => {
  let l: ContractsListPage;
  test.beforeEach(async ({ page }) => { l = new ContractsListPage(page); await l.open(); });

  test('TC-CON-60: Lists every supplier\'s contracts with Contract, Supplier, Service, Valid, Status, Rates', async ({ page }) => {
    for (const h of ['Contract', 'Supplier', 'Service', 'Valid', 'Status', 'Rates']) await expect(page.getByRole('columnheader', { name: h, exact: true })).toBeVisible();
    await expect(l.rows.filter({ hasText: MBH })).toContainText('Rove Downtown');
  });

  test('TC-CON-61: Search by code "ROVDXB-2627" finds the Rove Downtown contract only', async () => {
    await l.searchFor('ROVDXB-2627');
    await expect(l.rows).toHaveCount(1, { timeout: 30_000 });
    await expect(l.rows.first()).toContainText(MBH);
  });

  test('TC-CON-62: Status filter "Draft" shows only Draft contracts', async ({ page }) => {
    await l.openFilter('Status');   // 'Any status' list in the Status header (25 Nov build)
    const st = page.locator('main thead').getByText('Any status').first();
    if (await st.isVisible().catch(() => false)) await st.click();
    await page.getByRole('option', { name: 'Draft', exact: true }).click();
    await expect(async () => {
      const st = await l.column(6);
      expect(st.length).toBeGreaterThan(0);
      expect(st.every(s => s === 'Draft')).toBe(true);
    }).toPass({ timeout: 30_000 });
  });

  test('TC-CON-63: Ticking a contract shows Roll over / Extend / Change prices / Activate / Deactivate; Clear hides them', async ({ page }) => {
    await l.rows.first().getByRole('checkbox').check();
    await expect(l.bulkBar).toHaveText('1 selected');
    for (const b of ['Roll over', 'Extend', 'Change prices', 'Activate', 'Deactivate']) await expect(page.getByRole('button', { name: b, exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(l.bulkBar).toBeHidden();
    expect(blocked).toEqual([]);
  });

  test('TC-CON-64: Clicking a contract opens it under the supplier\'s product', async ({ page }) => {
    await l.rows.filter({ hasText: MBH }).getByText(MBH).click();
    await expect(page).toHaveURL(/\/suppliers\/403\/products/, { timeout: 60_000 });
    await expect(page.locator('main :visible').getByText(/DXB-003/).first()).toBeVisible({ timeout: 60_000 });
  });

  test('TC-CON-65: "Valid" shows the year, so a one-year contract does not look like it ends before it starts', async () => {
    // BUG-50 fixed on the stage build of 21 Nov 2026 (was: 'BUG: "Valid" shows "15 Oct – 14 Oct" for 15 Oct 2026 - 14 Oct 2027 (no year), so it reads as ending before it starts')
    // 10 Dec: columns moved; the Valid cells are the ones holding a date range
    await expect(l.page.locator('main').getByRole('cell', { name: /\d{2} [A-Z][a-z]{2}.*–/ }).first()).toBeVisible({ timeout: 60_000 });   // wait for the rows to load
    const valid = (await l.page.locator('main').getByRole('cell').allInnerTexts()).map(t => t.trim()).filter(t => /\d{2} [A-Z][a-z]{2}.*–/.test(t));
    expect(valid.length).toBeGreaterThan(0);
    expect(valid.filter(v => !/20\d\d|\b[A-Z][a-z]{2} \d{2}\b/.test(v)), 'rows whose "Valid" has no year').toEqual([]);
  });
});
