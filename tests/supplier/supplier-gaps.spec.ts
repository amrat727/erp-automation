import { test, expect } from '../../fixtures';
import { blockWrites } from '../../pages/MasterListPage';
import { SupplierPage } from '../../pages/SupplierPage';
import { pickProductType } from '../../pages/productType';

/*
 * SUPPLIER - gap coverage (READ-ONLY: every save is blocked, real suppliers are never changed).
 * Run:  npx playwright test --project=supplier supplier-gaps
 * Real data used (DMC since 10 Dec 2026; Sandbox was deleted): "Desert Falcon Chauffeur Services" (DXB-004, Approved) -
 *   Chauffeur Driven (1 product), Private Transfer (3), Shared Transfer, Inter-city Transfer.
 */
let blocked: string[];
let s: SupplierPage;
test.beforeEach(async ({ page }) => { blocked = await blockWrites(page); s = new SupplierPage(page); });

const SUPPLIER = 'Desert Falcon Chauffeur Services';
const visible = (page: import('@playwright/test').Page, t: string | RegExp) =>
  typeof t === 'string' ? page.locator(`main :text-is("${t}"):visible`).first() : page.locator('main :visible').getByText(t).first();

test.describe('List: Columns button', () => {
  test('TC-SUP-60: Columns menu offers Name / Code / Status, all ticked, and "Show all"', async ({ page }) => {
    await s.open();
    await s.columnsButton.click();
    for (const c of ['Name', 'Code', 'Status']) {
      const item = page.getByRole('menuitem', { name: c });
      await expect(item).toBeVisible();
      await expect(item.getByRole('checkbox')).toBeChecked();
    }
    await expect(page.getByRole('button', { name: 'Show all' })).toBeVisible();
  });

  test('TC-SUP-61: Un-ticking "Status" hides the Status column; "Show all" brings it back', async ({ page }) => {
    await s.open();
    const header = page.getByRole('columnheader', { name: /Status/ });
    await expect(header).toBeVisible();
    await s.columnsButton.click();
    await page.getByRole('menuitem', { name: 'Status' }).click();
    await expect(header).toBeHidden();
    await page.getByRole('button', { name: 'Show all' }).click();
    await page.keyboard.press('Escape');   // the menu stays open and hides the table from the accessibility tree
    await expect(header).toBeVisible();
    expect(blocked).toEqual([]);
  });
});

test.describe('Existing supplier: Products, addresses, documents, content', () => {
  test.beforeEach(async () => { await s.open(); await s.openSupplier(SUPPLIER); });

  // 10 Dec build: services moved to the Overview ("Products offered", one tick box per service type); the chips with counts
  // and the Products-tab "Edit products offered" button are gone. Desert Falcon offers 4 types, all with products.
  const TYPES = ['Chauffeur Driven', 'Inter-city Transfer', 'Private Transfer', 'Shared Transfer'];

  test('TC-SUP-62: Overview - "Products offered" shows how many service types are selected (4)', async ({ page }) => {
    await expect(visible(page, 'Products offered')).toBeVisible({ timeout: 30_000 });
    await expect(visible(page, '4 selected')).toBeVisible();
  });

  test('TC-SUP-63: Edit mode - a service that already has products is ticked and cannot be removed (locked)', async ({ page }) => {
    await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
    for (const t of TYPES) {
      const box = page.locator('main').getByRole('checkbox', { name: t, exact: true });
      await expect(box, t).toBeChecked({ timeout: 30_000 });
      await expect(box, t).toBeDisabled();
    }
    expect(blocked).toEqual([]);
  });

  test('TC-SUP-64: Products tab - choosing "Private Transfer" lists its 3 products', async ({ page }) => {
    await s.tab('Products').click();
    await pickProductType(page, 'Private Transfer');
    await expect(visible(page, 'DXB Airport to Dubai Hotel - Private Sedan')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('main button:visible', { hasText: /^All\s*3$/ }).first()).toBeVisible();
  });

  test('TC-SUP-65: Contacts tab - Primary and Correspondence address sections, read-only until Edit', async ({ page }) => {
    await s.tab('Contacts').click();
    await expect(visible(page, 'Primary address')).toBeVisible({ timeout: 30_000 });
    await expect(visible(page, 'Correspondence address')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit', exact: true }).first()).toBeVisible();
    for (const ph of ['Street, building', 'Postal code', 'Phone', 'Email']) {
      await expect(page.locator(`main input[placeholder="${ph}"]:visible`).first()).toBeDisabled();
    }
  });

  test('TC-SUP-66: Overview shows Documents "x of y uploaded" and the Supplier portal login state', async ({ page }) => {
    await expect(visible(page, /\d+ of \d+ uploaded/)).toBeVisible({ timeout: 30_000 });
    await expect(visible(page, 'Supplier portal')).toBeVisible();
    await expect(visible(page, /No login|Login/)).toBeVisible();
  });

  test('TC-SUP-67: Content tab - editor toolbar (Bold, Italic, Underline, lists, alignment)', async ({ page }) => {
    await s.tab('Content').click();
    await expect(page.locator('main :text("All changes saved"):visible').first()).toBeVisible({ timeout: 30_000 });
    for (const b of ['Bold', 'Italic', 'Underline', 'Align left', 'Align centre', 'Align right', 'Bulleted list', 'Numbered list'])
      await expect(page.getByRole('button', { name: b }).first()).toBeVisible();
  });

  test('TC-SUP-68: Content tab - all 8 content sections are listed', async ({ page }) => {
    await s.tab('Content').click();
    await expect(page.locator('main :text("All changes saved"):visible').first()).toBeVisible({ timeout: 30_000 });
    for (const sec of ['Overview', 'Description', 'Images', 'Property and rooms', 'Dining and recreation', 'Location and attractions', 'Policies and instructions', 'Fees and renovation'])
      await expect(page.locator(`main :text-is("${sec}"):visible`).first()).toBeVisible();
  });
});
