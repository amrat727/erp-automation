import { Page, expect } from '@playwright/test';

/**
 * Supplier > Products: show `product` (Hotel, Excursion, Private transfer ...).
 * Build of 27 Nov 2026: the page opens on the first product type and a "Product type: <X>. Change" menu switches it.
 * Older builds showed a "Choose a product type" page with one button per type - still handled.
 */
export async function pickProductType(page: Page, product: string) {
  const menu = page.getByRole('button', { name: /^Product type: .+\. Change$/ }).first();
  const oldPicker = page.getByText('Choose a product type');
  await expect(menu.or(oldPicker).first()).toBeVisible({ timeout: 90_000 });
  if (await menu.isVisible().catch(() => false)) {
    if ((await menu.getAttribute('aria-label')) === `Product type: ${product}. Change`) return;
    await menu.click();
    await page.locator('[role=menuitem]:visible, [role=option]:visible').filter({ hasText: new RegExp(`^${product}( · \\d+)?$`) }).first().click();
    await expect(menu).toHaveAttribute('aria-label', `Product type: ${product}. Change`, { timeout: 30_000 });
  } else {
    await page.getByRole('button', { name: product, exact: true }).last().click();
  }
}
