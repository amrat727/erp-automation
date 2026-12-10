import { test, expect } from '../../fixtures';
import { blockWrites } from '../../pages/MasterListPage';
import { SupplierPage, columnFilter } from '../../pages/SupplierPage';

/*
 * SUPPLIER - screen checks (READ-ONLY: every save is blocked, real suppliers are never changed).
 * Run:  npx playwright test --project=supplier supplier-ui
 * Real data used (DMC company since 10 Dec 2026; Sandbox was deleted): "Atlantis The Palm" (DXB-001, Approved),
 *   "Gulf Gateway Visa Services" (DXB-006, On hold), "Desert Falcon Chauffeur Services" (DXB-004, 4 service types).
 */
let blocked: string[];
let s: SupplierPage;
test.beforeEach(async ({ page }) => { blocked = await blockWrites(page); s = new SupplierPage(page); });

// ======================= LIST =======================
test.describe('Supplier list', () => {
  test('TC-SUP-01: Opens from the menu "Supplier" at /suppliers @smoke', async ({ page }) => {
    await page.goto('/dashboard');
    await page.locator('nav, aside').first().getByRole('button', { name: 'Supplier', exact: true }).click({ timeout: 90_000 });
    await expect(page).toHaveURL(/\/suppliers$/);
    await expect(s.heading).toBeVisible({ timeout: 60_000 });
  });

  test('TC-SUP-02: Toolbar has "Add supplier", "Audit history" and "Columns"', async () => {
    await s.open();
    for (const b of [s.addButton, s.auditButton, s.columnsButton]) await expect(b).toBeVisible();
  });

  test('TC-SUP-03: Table has Name and Code search and a Status filter', async ({ page }) => {
    await s.open();
    // stage 20 Nov 2026: each filter opens from the icon in its column header (one at a time)
    await expect(await columnFilter(page, /^Name/)).toBeVisible();
    await expect(await columnFilter(page, /^Code/)).toBeVisible();
    await expect(await columnFilter(page, /Status/, 'combobox')).toHaveText('All');
  });

  test('TC-SUP-04: Status filter offers All / Approved / On hold / Blocked', async ({ page }) => {
    await s.open();
    const f = await columnFilter(page, /Status/, 'combobox');
    if (!(await page.getByRole('listbox').last().isVisible().catch(() => false))) await f.click();
    await expect(page.getByRole('option')).toHaveText(['All', 'Approved', 'On hold', 'Blocked']);
  });

  for (const st of ['Approved', 'On hold'] as const) {
    test(`TC-SUP-05: Filter "${st}" shows only ${st} suppliers`, async () => {
      await s.open();
      await s.filterStatus(st);
      await expect(s.rows.first()).toBeVisible();
      await expect(async () => expect(new Set(await s.statuses())).toEqual(new Set([st]))).toPass({ timeout: 20_000 });
    });
  }

  test('TC-SUP-06: Search by name finds "Atlantis The Palm" (case-insensitive, part of the name)', async () => {
    await s.open();
    await s.search('atlantis the');
    await expect(s.rows).toHaveCount(1);
    await expect(s.rows.first()).toContainText('Atlantis The Palm');
  });

  test('TC-SUP-07: Search by code "DXB-001" finds Atlantis The Palm', async ({ page }) => {
    await s.open();
    await (await columnFilter(page, /^Code/)).fill('DXB-001');
    await expect(s.rows).toHaveCount(1, { timeout: 30_000 });
    await expect(s.rows.first()).toContainText('Atlantis The Palm');
  });

  test('TC-SUP-08: Search with no match shows "There are no records in Supplier"', async ({ page }) => {
    await s.open();
    await (await columnFilter(page, /^Name/)).fill('zzqqxx no such supplier');
    await expect(s.emptyMessage).toBeVisible({ timeout: 30_000 });
  });

  test('TC-SUP-09: Search ignores spaces before/after the text', async ({ page }) => {
    // BUG-47 fixed on the stage build of 21 Nov 2026 (was: 'BUG: searching "  Atlantis The Palm  " (spaces around) finds nothing - the search does not trim')
    await s.open();
    await (await columnFilter(page, /^Name/)).fill('  Atlantis The Palm  ');
    await expect(s.rows.filter({ hasText: 'Atlantis The Palm' })).toHaveCount(1, { timeout: 30_000 });
  });

  test('TC-SUP-10: Paging - 10 rows per page, the range text matches, Next shows the rest', async ({ page }) => {
    await s.open();
    await expect(s.rangeText).toHaveText(/^1–\d+ of \d+$/);
    const total = Number((await s.rangeText.innerText()).split(' of ')[1]);
    await expect(s.rows).toHaveCount(Math.min(10, total));
    test.skip(total <= 10, 'only one page');
    const first = await s.names();
    await page.getByRole('button', { name: /next page/i }).click();
    await expect(s.rangeText).toHaveText(`11–${Math.min(20, total)} of ${total}`);
    await expect(s.rows).toHaveCount(Math.min(10, total - 10));
    // several QA suppliers share a name - compare the unique codes
    const codes = async () => (await s.rows.locator('td:nth-child(1)').allInnerTexts()).map(x => x.trim());
    await page.getByRole('button', { name: /previous page/i }).click();
    await expect(s.rangeText).toHaveText(/^1–10 of /);
    await page.waitForTimeout(1500);   // the rows follow the range text
    const firstCodes = await codes();
    await page.getByRole('button', { name: /next page/i }).click();
    await expect(s.rangeText).toHaveText(`11–${Math.min(20, total)} of ${total}`);
    await page.waitForTimeout(1500);   // the rows follow the range text
    expect((await codes()).some(cd => firstCodes.includes(cd)), 'page 2 repeats page 1').toBe(false);
  });

  test('TC-SUP-11: Every supplier code is unique', async ({ page }) => {
    await s.open();
    // biggest page first: other tests add suppliers while this one pages through, which shifts the pages
    const perPage = page.locator('main').getByRole('combobox').filter({ hasText: /^\d+$/ }).last();
    if (await perPage.count()) { await perPage.click(); await page.getByRole('option').last().click(); await page.waitForTimeout(2500); }
    const codes: string[] = [];
    for (;;) {
      codes.push(...(await s.rows.locator('td:nth-child(1)').allInnerTexts()).map(c => c.trim()));
      const next = page.getByRole('button', { name: /next page/i });
      if (!(await next.isEnabled())) break;
      await next.click();
      await page.waitForTimeout(2000);
    }
    const dup = codes.filter((c, i) => c && codes.indexOf(c) !== i);
    expect(dup, 'duplicate supplier codes').toEqual([]);
  });

  test('TC-SUP-12: Clicking "Name" sorts A->Z, again Z->A', async ({ page }) => {
    // names saved with spaces around them (BUG-80) sort first: leave them out of the order check
    const rawNames = async () => (await page.locator('main tbody tr:visible td:nth-child(2)').evaluateAll(els => els.map(e => e.textContent ?? ''))).filter(n => n === n.trim());
    await s.open();
    // the sort control is its own button ("Sort by Name" on the stage build of 20 Nov 2026)
    const header = page.getByRole('button', { name: 'Sort by Name', exact: true }).first();   // the sort arrow; clicking the 'Name' label opens its filter
    const cmp = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' });
    // retried: a parallel test may rename a supplier while the list is being sorted
    await expect(async () => {
      await s.open();
      await header.click();
      await page.waitForTimeout(1500);
      const asc = (await rawNames()).map(n => n.toLowerCase());
      expect(asc).toEqual([...asc].sort(cmp));
      await header.click();
      await page.waitForTimeout(1500);
      const desc = (await rawNames()).map(n => n.toLowerCase());
      expect(desc).toEqual([...desc].sort(cmp).reverse());
    }).toPass({ timeout: 90_000 });
  });

  test('TC-SUP-14: Supplier names are saved without spaces before / after the name', async ({ page }) => {
    // BUG-80 (old QA suppliers listed with spaces around the name): none on DMC (10 Dec 2026), so no longer marked as a known failure
    await s.open();
    // every page, biggest page size first (the untrimmed names are not always on page 1)
    const perPage = page.locator('main').getByRole('combobox').filter({ hasText: /^d+$/ }).last();
    if (await perPage.count()) { await perPage.click(); await page.getByRole('option').last().click(); await page.waitForTimeout(2500); }
    const names: string[] = [];
    for (;;) {
      names.push(...await page.locator('main tbody tr:visible td:nth-child(2)').evaluateAll(els => els.map(e => e.textContent ?? '')));
      const next = page.getByRole('button', { name: /next page/i });
      if (!(await next.isEnabled())) break;
      await next.click(); await page.waitForTimeout(2000);
    }
    console.log('untrimmed: ' + JSON.stringify(names.filter(n => n !== n.trim())));
    expect(names.filter(n => n !== n.trim()), 'names with spaces around them').toEqual([]);
  });

  test('TC-SUP-13: Opening /suppliers while logged out goes to the login page', async ({ browser }) => {
    const p = await browser.newPage();
    await p.goto('/suppliers');
    await expect(p).toHaveURL(/login/, { timeout: 60_000 });
    await p.close();
  });
});

// ======================= ADD FORM (nothing is saved) =======================
test.describe('Add supplier form', () => {
  test('TC-SUP-20: Form has Basic details, Financial and Products offered sections', async ({ page }) => {
    await s.openAdd();
    for (const h of ['Basic details', 'Financial', 'Products offered'])   /* 10 Dec: was "Services offered" */ await expect(page.getByRole('button', { name: new RegExp('^' + h) }).first()).toBeVisible();
    for (const f of [s.name, s.city, s.currency, s.branch, s.department, s.days]) await expect(f).toBeVisible();   // 'Find a service' box removed on the 25 Nov build (all 8 chips shown)
    await expect(s.createButton).toBeVisible();
  });

  test('TC-SUP-21: Defaults: Payment due "Days after invoice", Days 30, Advance type "Percentage", Advance 0', async ({ page }) => {
    await s.openAdd();
    await expect(page.locator('main input[placeholder="Days after invoice"]:visible, main input[value="Days after invoice"]:visible').first()).toBeVisible();
    await expect(s.days).toHaveValue('30');
    await expect(page.locator('main input[value="Percentage"]:visible').first()).toBeVisible();
    await expect(s.advance).toHaveValue('0');
  });

  test('TC-SUP-22: Status buttons Approved / On hold / Blocked - a new supplier starts "On hold"', async () => {
    await s.openAdd();
    for (const b of ['Approved', 'On hold', 'Blocked'] as const) await expect(s.statusButton(b)).toBeVisible();
    // the selected status is shown only by its colour (no aria-pressed on the stage build of 21 Nov 2026)
    const bg = (n: 'Approved' | 'On hold' | 'Blocked') => s.statusButton(n).evaluate(e => getComputedStyle(e).backgroundColor);
    expect(await bg('On hold'), 'On hold is the selected one').not.toBe('rgba(0, 0, 0, 0)');
    for (const n of ['Approved', 'Blocked'] as const) expect(await bg(n), n + ' not selected').toBe('rgba(0, 0, 0, 0)');
  });

  test('TC-SUP-23: Empty "Create supplier" shows the required messages and sends nothing', async () => {
    await s.openAdd();
    await s.createButton.click();   // 25 Nov build: no 'Please fix the highlighted fields.' toast any more, only the field messages
    await expect(s.text('Name is required')).toBeVisible();
    await expect(s.text('Default currency is required')).toBeVisible();
    await expect(s.text('City is required')).toBeVisible();   // was "Choose a city." (BUG-44, fixed on the 21 Nov build)
    expect(blocked).toEqual([]);
  });

  test('TC-SUP-24: Empty City message follows the standard "City is required"', async () => {
    // BUG-44 fixed on the stage build of 21 Nov 2026
    await s.openAdd();
    await s.createButton.click();
    await expect(s.text('City is required')).toBeVisible({ timeout: 5_000 });
  });

  test('TC-SUP-25: Name with only spaces is rejected', async () => {
    await s.openAdd();
    await s.name.fill('     ');
    await s.createButton.click();
    await expect(s.text('Name is required')).toBeVisible();
    expect(blocked).toEqual([]);
  });

  test('TC-SUP-26: Name keeps digits and special characters (e.g. "Hotel 7 & Spa (DXB)")', async () => {
    await s.openAdd();
    await s.name.pressSequentially('Hotel 7 & Spa (DXB)');
    await expect(s.name).toHaveValue('Hotel 7 & Spa (DXB)');
  });

  test('TC-SUP-27: Advance above 100% is not accepted', async () => {
    await s.openAdd();
    await s.fillRequired('QA Auto Supplier never saved');
    await s.advance.fill('150');
    await s.createButton.click();
    await expect(s.text("A percentage can't be more than 100")).toBeVisible();
    expect(blocked, 'an advance of 150% was sent to the server').toEqual([]);
  });

  test('TC-SUP-28: Negative Days for payment due is not accepted', async ({ page }) => {
    await s.openAdd();
    await s.fillRequired('QA Auto Supplier never saved');
    await s.days.fill('-5');
    await s.createButton.click();
    await page.waitForTimeout(1500);
    console.log('Days -5 -> value kept: ' + await s.days.inputValue() + ' | messages: ' + JSON.stringify(await page.locator('main p.Mui-error:visible, main [class*=error]:visible').allInnerTexts()));
    expect(blocked, 'payment due of -5 days was sent to the server').toEqual([]);
  });

  test('TC-SUP-29: Products offered has a tick box for every service type the DMC suppliers use (the Find a service box was removed on the 25 Nov build)', async ({ page }) => {
    // 10 Dec build: the 8 service chips became one checkbox per company service type (22 on DMC)
    await s.openAdd();
    for (const sv of ['Hotel', 'Resort', 'Chauffeur Driven', 'Private Transfer', 'Inter-city Transfer', 'Shared Transfer', 'City Tour', 'Desert Safari',
      'Cultural Experience', 'Theme Park', 'Attraction Ticket', 'UAE Tourist Visa', 'Yacht Charter', 'Dhow Cruise'])
      await expect(page.locator('main').getByRole('checkbox', { name: sv, exact: true }), sv).toHaveCount(1);
    await expect(s.serviceSearch).toHaveCount(0);
  });

  test('TC-SUP-30: City list offers cities to pick (typed "Dub" -> Dubai)', async ({ page }) => {
    await s.openAdd();
    await s.city.fill('Dub');
    await expect(page.getByRole('option', { name: /Dubai/ }).first()).toBeVisible({ timeout: 30_000 });
  });

  test('TC-SUP-31: Default currency list offers active currencies (AED, USD)', async ({ page }) => {
    await s.openAdd();
    await s.currency.click();
    await expect(page.getByRole('option', { name: /AED/ }).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('option', { name: /USD/ }).first()).toBeVisible();
  });

  test('TC-SUP-32: Cancel leaves the form without sending anything', async ({ page }) => {
    await s.openAdd();
    await s.name.fill('QA Auto Supplier never saved');
    await s.cancelButton.click();
    await page.waitForTimeout(2000);
    expect(blocked).toEqual([]);
    await expect(s.heading.or(page.getByText(/discard|unsaved/i)).first()).toBeVisible();
  });
});

// ======================= EXISTING SUPPLIER (read-only) =======================
test.describe('Existing supplier', () => {
  test('TC-SUP-40: Opening a supplier shows 5 tabs and a header with code, services and city', async ({ page }) => {
    await s.open();
    await s.openSupplier('Atlantis The Palm');
    for (const t of ['Overview', 'Contacts', 'Products', 'Financials', 'Content'] as const) await expect(s.tab(t)).toBeVisible();
    await expect(page.locator('main :text("DXB-001"):visible').first()).toBeVisible();
    await expect(page).toHaveURL(/\/suppliers\/\d+\/overview$/);
  });

  test('TC-SUP-41: Overview is read-only until Edit; Code stays locked even in edit mode', async ({ page }) => {
    await s.open();
    await s.openSupplier('Atlantis The Palm');
    const nameBox = page.locator('main input[placeholder="Supplier name"]:visible');
    const code = page.locator('main input[placeholder="Assigned when saved"]:visible');
    await expect(nameBox).toBeDisabled();
    await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
    await expect(nameBox).toBeEnabled();
    await expect(code).toBeDisabled();
    await expect(code).toHaveValue('DXB-001');
  });

  test('TC-SUP-42: In edit mode "Save" stays disabled until something changes; Cancel restores', async ({ page }) => {
    await s.open();
    await s.openSupplier('Atlantis The Palm');
    await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
    const save = page.getByRole('button', { name: 'Save', exact: true });
    await expect(save).toBeDisabled();
    const nameBox = page.locator('main input[placeholder="Supplier name"]:visible');
    await nameBox.fill('Atlantis The Palm CHANGED');
    await expect(save).toBeEnabled();
    await page.getByRole('button', { name: 'Cancel', exact: true }).first().click();
    await expect(nameBox).toHaveValue('Atlantis The Palm');
    expect(blocked).toEqual([]);
  });

  test('TC-SUP-43: Edit mode of an On hold supplier offers Approved / On hold / Blocked status', async ({ page }) => {
    // an APPROVED supplier offers only Approved / Blocked in edit mode - intended (user, 26 Nov 2026)
    await s.open();
    await s.openSupplier('Gulf Gateway Visa Services');
    await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
    for (const b of ['Approved', 'On hold', 'Blocked'] as const) await expect(s.statusButton(b)).toBeVisible();   // "On Hold" before BUG-45 was fixed
  });

  test('TC-SUP-44: Status is spelled the same in the list and on the supplier ("On hold")', async ({ page }) => {
    // BUG-45 fixed on the stage build of 21 Nov 2026
    await s.open();
    await s.openSupplier('Gulf Gateway Visa Services');
    await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
    await expect(s.statusButton('On hold')).toBeVisible({ timeout: 5_000 });
  });

  test('TC-SUP-45: Header services match the Products tab', async ({ page }) => {
    await s.open();
    // 10 Dec (DMC): Desert Falcon offers 4 service types; the Products tab lists them in its "Product type" switcher
    const types = ['Chauffeur Driven', 'Inter-city Transfer', 'Private Transfer', 'Shared Transfer'];
    await s.openSupplier('Desert Falcon Chauffeur Services');
    await expect(page.locator(`main :text("DXB-004 · ${types.join(', ')}"):visible`).first()).toBeVisible();
    await s.tab('Products').click();
    const menu = page.getByRole('button', { name: /^Product type: .+\. Change$/ }).first();
    await menu.click({ timeout: 30_000 });
    for (const t of types) await expect(page.locator('[role=menuitem]:visible, [role=option]:visible').filter({ hasText: new RegExp(`^${t}( · \\d+)?$`) }), t).toHaveCount(1);
    await page.keyboard.press('Escape');
  });

  test('TC-SUP-46: Every supplier has a primary contact ("Gulf Gateway Visa Services")', async ({ page }) => {
    await s.open();
    await s.openSupplier('Gulf Gateway Visa Services');
    await s.tab('Contacts').click();
    await expect(page.locator('main :text("There are no records in Contacts"):visible'), 'the form itself says "A supplier must have a primary contact"').toHaveCount(0, { timeout: 30_000 });
  });

  test('TC-SUP-47: Add contact - Name and Role are required', async ({ page }) => {
    // 10 Dec (DMC): every supplier already has a primary contact, so the 'first contact is Primary (locked)' check no longer applies here
    await s.open();
    await s.openSupplier('Gulf Gateway Visa Services');
    await s.tab('Contacts').click();
    await page.getByRole('button', { name: /Add contact$/i }).last().click();
    const d = s.dialog('Add contact');
    await d.getByRole('button', { name: 'Save' }).click();
    await expect(d.getByText('Name is required')).toBeVisible();
    await expect(d.getByText('Role is required')).toBeVisible();
    expect(blocked).toEqual([]);
  });

  test('TC-SUP-48: Add contact - invalid email "abc" is rejected', async ({ page }) => {
    await s.open();
    await s.openSupplier('Gulf Gateway Visa Services');
    await s.tab('Contacts').click();
    await page.getByRole('button', { name: /Add contact$/i }).last().click();
    const d = s.dialog('Add contact');
    await d.getByPlaceholder('Full name').fill('QA Auto Contact');
    await d.getByPlaceholder('Reservations, Sales, Accounts…').click();
    if (!(await page.getByRole('option').first().waitFor({ timeout: 8_000 }).then(() => true).catch(() => false))) test.skip(true, 'DATA: no active Contact Type (role) in Core - reactivate one (question pending with the product owner)');
    await page.getByRole('option').first().click();
    await d.getByPlaceholder('name@company.com').fill('abc');
    await d.getByRole('button', { name: 'Save' }).click();
    await expect(d.getByText(/valid email|email is invalid|invalid email/i)).toBeVisible();
    expect(blocked, 'a contact with email "abc" was sent').toEqual([]);
  });

  test('TC-SUP-49: Financials - currency table shows currency, payment due, advance, branch, bank accounts', async ({ page }) => {
    await s.open();
    await s.openSupplier('Gulf Gateway Visa Services');
    await s.tab('Financials').click();
    for (const c of ['Currency', 'Payment due', 'Advance', 'Branch / department', 'Bank accounts'])
      await expect(page.getByRole('columnheader', { name: c })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('main tbody tr:visible').filter({ hasText: 'AED' })).toContainText(/\d+ days after invoice/);
  });

  test('TC-SUP-50: Financials - Add currency: Currency is required', async ({ page }) => {
    await s.open();
    await s.openSupplier('Gulf Gateway Visa Services');
    await s.tab('Financials').click();
    await page.getByRole('button', { name: /Add currency$/i }).last().click();
    const d = s.dialog('Add currency');
    await d.getByRole('button', { name: 'Save' }).click();
    await expect(d.getByText('Currency is required')).toBeVisible();
    expect(blocked).toEqual([]);
  });

  test('TC-SUP-51: Financials - Add currency does not offer a currency the supplier already has (AED)', async ({ page }) => {
    await s.open();
    await s.openSupplier('Gulf Gateway Visa Services');
    await s.tab('Financials').click();
    await page.getByRole('button', { name: /Add currency$/i }).last().click();
    const d = s.dialog('Add currency');
    await d.getByPlaceholder('Select a currency').click();
    await page.waitForTimeout(2000);
    await expect(page.getByRole('option', { name: /AED/ }), 'AED is already on this supplier').toHaveCount(0);
  });

  test('TC-SUP-52: Bank account - Account holder and Bank required, and an account number or IBAN', async ({ page }) => {
    await s.open();
    await s.openSupplier('Gulf Gateway Visa Services');
    await s.tab('Financials').click();
    // 10 Dec build: bank accounts open per currency ("AED bank accounts"); a new account is added below the existing ones
    await page.getByRole('button', { name: 'AED bank accounts' }).first().click();
    const d = page.getByRole('dialog').last();
    await d.getByRole('button', { name: 'Add Another Account' }).click();
    await d.getByRole('button', { name: 'Save' }).click();
    for (const m of ['Account holder is required', 'Bank is required', 'Enter an account number or IBAN']) await expect(d.getByText(m).first(), m).toBeVisible();
    expect(blocked).toEqual([]);
  });

  test('TC-SUP-53: Bank account - field limits (holder/bank 200, account/IBAN 50, SWIFT 11)', async ({ page }) => {
    await s.open();
    await s.openSupplier('Gulf Gateway Visa Services');
    await s.tab('Financials').click();
    // 10 Dec build: bank accounts open per currency ("AED bank accounts"); a new account is added below the existing ones
    await page.getByRole('button', { name: 'AED bank accounts' }).first().click();
    const d = page.getByRole('dialog').last();
    await d.getByRole('button', { name: 'Add Another Account' }).click();
    await expect(d.getByPlaceholder('Name on the account').last()).toHaveAttribute('maxlength', '200');
    await expect(d.getByPlaceholder('Bank name').last()).toHaveAttribute('maxlength', '200');
    await expect(d.getByPlaceholder('IBAN, or IFSC for an Indian bank').last()).toHaveAttribute('maxlength', '50');
    await expect(d.getByPlaceholder('8 or 11 characters').last()).toHaveAttribute('maxlength', '11')   // was 30 before the 25 Nov build;
  });

  test('TC-SUP-54: Bank account - SWIFT code must be 8 or 11 characters ("ABC" rejected)', async ({ page }) => {
    // fixed on the 25 Nov build (a 3-character SWIFT code used to be sent)
    await s.open();
    await s.openSupplier('Gulf Gateway Visa Services');
    await s.tab('Financials').click();
    // 10 Dec build: bank accounts open per currency ("AED bank accounts"); a new account is added below the existing ones
    await page.getByRole('button', { name: 'AED bank accounts' }).first().click();
    const d = page.getByRole('dialog').last();
    await d.getByRole('button', { name: 'Add Another Account' }).click();
    await d.getByPlaceholder('Name on the account').last().fill('Gulf Gateway Visa Services LLC');
    await d.getByPlaceholder('Bank name').last().fill('Mashreq Bank');
    await d.getByPlaceholder('IBAN, or IFSC for an Indian bank').last().fill('AE070331234567890123456');
    await d.getByPlaceholder('8 or 11 characters').last().fill('ABC');
    await d.getByRole('button', { name: 'Save' }).click();
    await page.waitForTimeout(2000);
    expect(blocked, 'a SWIFT code of 3 characters was sent').toEqual([]);
    await expect(d.getByText(/8 or 11|SWIFT/i).filter({ hasNotText: 'SWIFT code' }).first()).toBeVisible();
  });

  test('TC-SUP-55: Tax fields limits: PAN 20, TAN 20, VAT 30', async ({ page }) => {
    await s.open();
    await s.openSupplier('Gulf Gateway Visa Services');
    await s.tab('Financials').click();
    await expect(page.locator('main input[placeholder="PAN number"]:visible')).toHaveAttribute('maxlength', '20', { timeout: 30_000 });
    await expect(page.locator('main input[placeholder="TAN number"]:visible')).toHaveAttribute('maxlength', '20');
    await expect(page.locator('main input[placeholder="VAT number"]:visible')).toHaveAttribute('maxlength', '30');
  });

  test('TC-SUP-56: Content tab - sections and "All changes saved" with Discard / Save changes', async ({ page }) => {
    await s.open();
    await s.openSupplier('Gulf Gateway Visa Services');
    await s.tab('Content').click();
    await expect(page.locator('main :text("All changes saved"):visible').first()).toBeVisible({ timeout: 30_000 });
    for (const b of ['Discard', 'Save changes']) await expect(page.getByRole('button', { name: b })).toBeVisible();
    for (const sec of ['Overview', 'Description', 'Images', 'Property and rooms', 'Dining and recreation'])
      await expect(page.locator(`main :text-is("${sec}"):visible`).first()).toBeVisible();
  });

  test('TC-SUP-57: Audit history opens from the list', async ({ page }) => {
    await s.open();
    await s.auditButton.click();
    await expect(page.getByRole('dialog').or(page.getByRole('presentation')).last()).toContainText(/created|updated/i, { timeout: 30_000 });
  });
});
