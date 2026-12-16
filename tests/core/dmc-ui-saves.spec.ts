import { test, expect } from '../../fixtures';
import { request, Page } from '@playwright/test';
import { API_BASE } from '../../env';
import { MasterListPage } from '../../pages/MasterListPage';
import { login, rows } from '../api/_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../api/_helpers/dmc-writes';

/*
 * CORE - saving THROUGH THE SCREENS on DMC (the API side is covered by tests/api/validation/core-validation.spec.ts).
 * SAVES data: off unless ALLOW_DMC_WRITES=1. One screen only: $env:SCREEN='Amenity'.
 *
 * Only edits OUR OWN realistic records (created by core-validation on 14 Dec, the "a" record of each screen). Creates nothing.
 * Every step: change on the screen -> reload the page -> compare with the API. The old name comes back at the end
 * (through the screen; afterAll repairs it through the API if a step failed).
 */
skipUnlessWritesAllowed();

// entity / heading / path = the screen; api = its endpoint; a = our record; b = another existing name of ours (for the duplicate check)
const SCREENS = [
  { entity: 'Branch', plural: 'Branches', path: '/organization/branches', api: '/core/accounts/branches', a: 'Dubai Marina Sales Office', b: 'Deira Visa Counter' },
  { entity: 'Department', plural: 'Departments', path: '/organization/departments', api: '/core/accounts/departments', a: 'Visa Services', b: 'Ground Handling' },
  { entity: 'Role', plural: 'Roles', path: '/roles', api: '/core/application/contacttypes', a: 'Reservations Manager', b: 'Guest Relations' },
  { entity: 'Amenity', plural: 'Amenities', path: '/amenities', api: '/core/application/amenities', a: 'Private Beach', b: 'Kids Club' },
  { entity: 'Theme', plural: 'Themes', path: '/themes', api: '/core/application/themes', a: 'Shopping', b: 'Cruise' },
  { entity: 'Language', plural: 'Language', path: '/languages', api: '/core/application/languages', a: 'Malayalam', b: 'Tagalog' },
  // Market is left out: our spare markets (Levant, Far East, Africa) have no country, so the screen refuses to save them, and the others are in use
  { entity: 'Landmark', plural: 'Landmarks', path: '/landmarks', api: '/core/region/landmarks', a: 'Dubai Frame', b: 'Global Village' },
  { entity: 'Desk Location', plural: 'Desk Locations', path: '/desk-locations', api: '/core/region/desk-locations', a: 'Dubai Marina Hospitality Desk', b: 'Deira Hospitality Desk' },
  { entity: 'Room Type', plural: 'Room Types', path: '/roomtypes', api: '/core/product/roomtypes', a: 'Quadruple', b: 'Quintuple' },
  { entity: 'View Type', plural: 'View Types', path: '/viewtypes', api: '/core/product/viewtypes', a: 'Creek View', b: 'Fountain View' },
  { entity: 'Room Category', plural: 'Room Categories', path: '/roomcategories', api: '/core/product/roomcategories', a: 'Signature', b: 'Penthouse' },
  { entity: 'Supplement', plural: 'Supplements', path: '/supplements', api: '/core/product/supplements', a: 'Gala Dinner - Eid', b: 'Airport Lounge Access' },
  { entity: 'Product Class', plural: 'Product Classes', path: '/productclass', api: '/core/product/classes', a: 'Heritage Boutique', b: '1 Star' },
  { entity: 'Resource Type', plural: 'Resource Types', path: '/resourcetypes', api: '/core/resource/types', a: 'Photographer', b: 'Interpreter' },
];
const ONLY = process.env.SCREEN;
test.use({ viewport: { width: 1500, height: 950 } });

let ctx: Awaited<ReturnType<typeof request.newContext>>;
test.beforeAll(async () => {
  const { body } = await login(process.env.ERP_COMPANY_CODE!, process.env.ERP_USERNAME!, process.env.ERP_PASSWORD!);
  ctx = await request.newContext({ baseURL: API_BASE + '/', extraHTTPHeaders: { Authorization: `Bearer ${body.token}` } });
});
test.afterAll(async () => { await ctx?.dispose(); });

for (const S of SCREENS.filter(s => !ONLY || s.entity === ONLY)) test.describe(S.entity, () => {
  const apiPath = S.api.slice(1);
  const list = async () => rows(await (await ctx.get(`${apiPath}?page=1&pageSize=2000`)).json());
  const changed = `${S.a} Updated`;
  let original: any;

  test.beforeAll(async () => {
    const r = (await list()).find(x => x.name === S.a && x.isActive !== false);
    if (!r) return;
    const d = await ctx.get(`${apiPath}/${r.id}`);
    original = d.ok() ? await d.json() : r;
  });
  test.afterAll(async () => {
    if (!original) return;
    const now = (await list()).find(x => x.id === original.id);
    if (now?.name !== original.name || now?.isActive === false) console.log(`REPAIR ${S.entity} ${original.id}: "${now?.name}" ->`, (await ctx.put(`${apiPath}/${original.id}`, { data: { ...original, isActive: true } })).status());
  });

  test(`${S.entity}: edit, empty name, duplicate, deactivate and reactivate on the screen are really saved`, async ({ page }) => {
    test.setTimeout(240_000);
    test.skip(!original, `our record "${S.a}" was not found`);
    const p = new MasterListPage(page, S.entity, S.plural);
    const isPut = (r: any) => ['PUT', 'POST', 'PATCH'].includes(r.request().method()) && r.url().includes(S.api);
    const openEdit = async (pg: Page, name: string) => { await p.search(name); await expect(p.row(name)).toBeVisible(); await p.row(name).locator('td').nth(p.nameCol - 1).click(); const d = p.dialog(`Edit ${S.entity}`); await expect(d).toBeVisible(); return d; };
    const close = async (d: any) => { if (await d.isVisible()) await d.getByRole('button', { name: 'Cancel' }).click(); const y = page.locator('.swal2-confirm'); if (await y.isVisible().catch(() => false)) await y.click(); await expect(d).toBeHidden(); };
    const rename = async (from: string, to: string) => {
      const d = await openEdit(page, from); await p.field(d, 'Name').fill(to);
      const [res] = await Promise.all([page.waitForResponse(isPut, { timeout: 60_000 }), d.getByRole('button', { name: 'Save' }).click()]);
      expect(res.ok(), `save "${to}": HTTP ${res.status()} ${(await res.text()).slice(0, 200)}`).toBe(true);
      await expect(d).toBeHidden();
    };
    await p.open(S.path);

    await test.step('the edit window shows the saved name', async () => {
      const d = await openEdit(page, S.a); await expect.soft(p.field(d, 'Name')).toHaveValue(S.a);
      await p.field(d, 'Name').fill(''); const save = d.getByRole('button', { name: 'Save' });
      let sent = false; const h = (r: any) => { if (['PUT', 'POST'].includes(r.method()) && r.url().includes(S.api)) sent = true; }; page.on('request', h);
      if (await save.isEnabled()) await save.click(); await page.waitForTimeout(1500); page.off('request', h);
      expect.soft(sent, 'an empty name must not be sent').toBe(false); await close(d);
    });
    await test.step('a name that already exists is refused with a message', async () => {
      const d = await openEdit(page, S.a); await p.field(d, 'Name').fill(S.b); await page.waitForTimeout(1200);
      const save = d.getByRole('button', { name: 'Save' }); if (await save.isEnabled()) await save.click();
      await expect.soft(page.getByText(/already exists|duplicate|in use/i).first(), 'the user is told why').toBeVisible({ timeout: 15_000 });
      expect.soft((await list()).find(x => x.id === original.id)?.name, 'nothing saved').toBe(S.a); await close(d);
    });
    await test.step('a new name is saved and is still there after a reload', async () => {
      await rename(S.a, changed); await page.reload(); await p.open(S.path); await p.search(changed); await expect(p.row(changed)).toBeVisible();
      const d = (await list()).find(x => x.id === original.id); expect(d?.name).toBe(changed);
      const full = await ctx.get(`${apiPath}/${original.id}`);
      if (full.ok()) { const now = await full.json(); const lost = Object.keys(original).filter(k => !/name|modif|updat|version|rowversion/i.test(k) && JSON.stringify(now[k]) !== JSON.stringify(original[k])); expect.soft(lost, 'renaming must not change any other field').toEqual([]); }
      await rename(changed, S.a); expect((await list()).find(x => x.id === original.id)?.name).toBe(S.a);
    });
    await test.step('deactivate and reactivate with the switch', async () => {
      await p.search(S.a); await p.clickToggle(S.a); await p.popupConfirm.click(); await expect(p.toggle(S.a)).not.toBeChecked();
      await expect.poll(async () => (await list()).find(x => x.id === original.id)?.isActive ?? false).toBe(false);
      await p.clickToggle(S.a); if (await p.popup.isVisible().catch(() => false)) await p.popup.getByRole('button').first().click();
      await expect(p.toggle(S.a)).toBeChecked({ timeout: 15_000 }); await expect.poll(async () => (await list()).find(x => x.id === original.id)?.isActive).toBe(true);
    });
  });
});
