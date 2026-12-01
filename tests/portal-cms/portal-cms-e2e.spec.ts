import { test, expect } from '../../fixtures';
import { Page, BrowserContext, Locator, Browser } from '@playwright/test';
import { B2B_URL } from '../../env';

/*
 * PORTAL CMS - END TO END: what the back office publishes must show up in the B2B agent portal, and go away again.
 * REAL saves on STAGE (approved by the product owner, 27 Nov 2026: "QA records only").
 *   ERP Portal CMS (create / publish / unpublish / delete) -> counts on the CMS screens + Overview -> B2B portal (what the agent sees).
 * Data: items named "QA Auto <kind> <STAMP>". afterAll ALWAYS deletes every "QA Auto ..." item it can find.
 * Nothing that already exists is edited.
 */
// the stamp must come from the environment (a failed test re-reads this file; the clock would give a new name)
if (!process.env.RUN_STAMP) throw new Error('Set RUN_STAMP first, for example  $env:RUN_STAMP="CMS27A"');
const STAMP = process.env.RUN_STAMP;
const PHOTO = 'tests/portal-cms/fixtures/qa-photo.png';
const B2B_SESSION = '../b2b-automation/playwright/.auth/b2b.json';
const dlg = (page: Page) => page.locator('.MuiDialog-paper:visible, .MuiDrawer-paper:visible').last();
const norm = (s: string) => s.replace(/[\s​]+/g, ' ').trim();

async function go(page: Page, screen: string, heading: RegExp) {
  await page.goto(`/portal-cms/${screen}`);
  await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible({ timeout: 90_000 });
  await page.waitForTimeout(2500);
}
/** "Live · 4" -> 4 */
const tab = async (page: Page, name: RegExp) => Number(norm(await page.getByRole('tab', { name }).first().innerText()).replace(/.*·\s*/, ''));
/** header chip "4 live" next to the screen title */
const headerLive = async (page: Page) => Number(norm(await page.locator('main').innerText()).match(/·\s*Sandbox\s+(\d+) live/)?.[1] ?? NaN);
const card = (page: Page, name: string): Locator => page.locator(`button[aria-label="Open ${name}"]`).first().locator('xpath=..');
/** Publish / Unpublish / Delete are icon buttons that appear on hover; Delete asks "Delete ...?" in a pop-up first */
async function act(page: Page, c: Locator, what: 'Publish' | 'Unpublish' | 'Delete') {
  await c.hover({ timeout: 30_000 });
  await c.locator(`button[aria-label="${what}"]`).click({ force: true, timeout: 30_000 });
  if (what === 'Delete') { await page.locator('.swal2-confirm').click({ timeout: 10_000 }); await page.waitForTimeout(3000); }
}

async function cleanup(page: Page) {
  for (const [screen, heading] of [['offers', /^Sponsored Offers/], ['deals', /^Deal Cards/], ['slider', /^Login Slider/], ['storefront', /^Storefront/]] as const) {
    try {
      await go(page, screen, heading);
      for (let i = 0; i < 10; i++) {
        const r = page.locator('button[aria-label^="Open QA Auto"]').first();
        if (!(await r.count())) break;
        await act(page, r.locator('xpath=..'), 'Delete');
      }
    } catch (e) { console.log(`cleanup ${screen}: ${(e as Error).message.split('\n')[0]}`); }
  }
}

test.use({ actionTimeout: 30_000, navigationTimeout: 90_000 }); // a missing button must fail in 30 s, never hang
test.describe('Portal CMS end to end -> B2B', () => {
  let page: Page, b2bCtx: BrowserContext, b2b: Page;
  const OFFER = `QA Auto Offer ${STAMP}`, DEAL = `QA Auto Deal ${STAMP}`, SLIDE = `QA Auto Photo ${STAMP}`;
  const base: Record<string, number> = {};
  type Body = (a: { browser: Browser }) => Promise<void>;
  const steps: [string, Body][] = [];
  const step = (name: string, body: Body) => { steps.push([name, body]); };

  test.beforeAll(async ({ browser }) => {
    const fs = await import('fs');
    page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
    const session = fs.readFileSync('playwright/.auth/session.json', 'utf-8');
    await page.addInitScript(d => { if (!sessionStorage.getItem('token')) for (const [k, v] of Object.entries(JSON.parse(d))) sessionStorage.setItem(k, v as string); }, session);
    b2bCtx = await browser.newContext({ baseURL: B2B_URL, storageState: B2B_SESSION, viewport: { width: 1500, height: 950 } });
    b2b = await b2bCtx.newPage();
    page.setDefaultTimeout(30_000); b2b.setDefaultTimeout(30_000); // never hang on a missing element
  });
  test.afterAll(async () => { test.setTimeout(420_000); await cleanup(page); await b2bCtx.close(); });

  /** B2B page text after a fresh load; polls (reloading) up to 3 min. The CMS promises "within a minute". Logs how long it took and which sponsored offers were seen (the home rotates them). */
  async function b2bShows(path: string, text: string, shown: boolean, extra = '') {
    let last = '';
    const t0 = Date.now(), seen = new Set<string>();
    await expect.poll(async () => {
      await b2b.goto(path); await b2b.waitForTimeout(5000);
      last = norm(await b2b.locator('body').innerText());
      const sp = last.split('SPONSORED')[1]?.slice(0, 40); if (sp) seen.add(sp.trim());
      return last.includes(text);
    }, { timeout: 180_000, intervals: [1000], message: `B2B ${path} should ${shown ? '' : 'NOT '}show "${text}" ${extra} (3 min; sponsored seen: ${[...seen].join(' / ')})` }).toBe(shown);
    console.log(`B2B ${path} ${shown ? 'shows' : 'no longer shows'} "${text}" after ${Math.round((Date.now() - t0) / 1000)} s; sponsored seen: ${[...seen].join(' / ')}`);
    return last;
  }

  // ---------------------------------------------------------------- SPONSORED OFFERS
  step('E2E-CMS-01: Sponsored offer DRAFT - counted under Drafts, NOT shown to agents on B2B', async () => {
    await go(page, 'offers', /^Sponsored Offers/);
    base.all = await tab(page, /^All ·/); base.live = await tab(page, /^Live ·/); base.drafts = await tab(page, /^Drafts ·/); base.hdr = await headerLive(page);
    await page.getByRole('button', { name: 'Add Sponsored Offer' }).first().click();
    const d = dlg(page);
    await d.locator('input[aria-label="Heading"]').fill(OFFER);
    await d.locator('textarea[aria-label="Subtitle"]').fill('QA Auto subtitle');
    await d.locator('input[aria-label="Sponsor"]').fill('QA Auto Sponsor');
    await d.locator('input[aria-label="Badge"]').fill('QA Badge');
    await d.locator('input[type=file]').first().setInputFiles(PHOTO);
    await expect(d.locator('input[aria-label="Image"]')).toHaveValue(/\/uploads\/portal\//, { timeout: 30_000 });
    await d.locator('input[aria-label="From price"]').fill('123');
    await d.getByRole('button', { name: 'Save Draft' }).click();
    await expect(d).toBeHidden({ timeout: 30_000 }).catch(() => {});
    await page.waitForTimeout(3000);
    expect.soft(await tab(page, /^All ·/), 'All +1').toBe(base.all + 1);
    expect.soft(await tab(page, /^Drafts ·/), 'Drafts +1').toBe(base.drafts + 1);
    expect.soft(await tab(page, /^Live ·/), 'Live unchanged').toBe(base.live);
    const c = card(page, OFFER);
    await expect.soft(c).toContainText('Draft');
    // the card must show the photo that was uploaded
    expect.soft(await c.locator('img').count() + await c.locator('[style*="uploads"]').count(), 'BUG: uploaded photo is not shown on the offer card ("No photo available")').toBeGreaterThan(0);
    await b2bShows('/', OFFER, false, '(draft)');
  });

  step('E2E-CMS-02: Publish the offer - Live +1, header and Overview agree, B2B home and Flights search show it with sponsor / badge / price', async () => {
    await go(page, 'offers', /^Sponsored Offers/);
    await act(page, card(page, OFFER), 'Publish');
    await page.waitForTimeout(4000);
    expect.soft(await tab(page, /^Live ·/), 'Live +1').toBe(base.live + 1);
    expect.soft(await tab(page, /^Drafts ·/), 'Drafts back').toBe(base.drafts);
    const hdr = await headerLive(page);
    // header chip should count only LIVE offers (an Ended one is not live)
    expect.soft(hdr, 'KAN?: header "N live" must equal the Live tab').toBe(await tab(page, /^Live ·/));
    await go(page, 'overview', /^Portal CMS/);
    const ov = norm(await page.locator('main').innerText());
    const ovLive = Number(ov.match(/Sponsored offers live (\d+)/)?.[1]);
    expect.soft(ovLive, 'Overview "Sponsored offers live" must equal the Live tab').toBe(base.live + 1);
    const tile = Number(ov.match(/Sponsored Offers (\d+) live/)?.[1]);
    expect.soft(tile, 'Overview content-area tile must equal the Live tab').toBe(base.live + 1);
    const flight = await b2bShows('/search/flight', OFFER, true, '(offer sits under the Flights search tabs)');
    for (const t of ['QA Auto Sponsor', 'QA Auto subtitle', 'QA Badge']) expect.soft(flight, `B2B Flights search shows "${t}"`).toContain(t);
    await b2bShows('/search/hotel', OFFER, false, '(offer is for Flights only)');
    // The B2B home shows ONE sponsored offer (the CMS says the live offers "take turns"). The new offer is #4 in the list - note what the home does.
    await b2b.goto('/'); await b2b.waitForTimeout(5000);
    const homeTxt = norm(await b2b.locator('body').innerText());
    console.log('NOTE home sponsored after publish: ' + (homeTxt.split('SPONSORED')[1] ?? '(none)').slice(0, 60) + ' | QA offer on home: ' + homeTxt.includes(OFFER));
  });

  step('E2E-CMS-03: Delete the offer - gone from every CMS count and from B2B', async () => {
    await go(page, 'offers', /^Sponsored Offers/);
    await act(page, card(page, OFFER), 'Delete');
    await page.waitForTimeout(4000);
    await expect(page.getByRole('button', { name: `Open ${OFFER}` })).toHaveCount(0);
    expect.soft(await tab(page, /^All ·/)).toBe(base.all);
    expect.soft(await tab(page, /^Live ·/)).toBe(base.live);
    await b2bShows('/', OFFER, false, '(deleted)');
    await b2bShows('/search/flight', OFFER, false, '(deleted)');
  });

  // ---------------------------------------------------------------- DEAL CARDS
  step('E2E-CMS-04: Deal card - Home page + Search screen switches decide WHERE agents see it on B2B', async () => {
    await go(page, 'deals', /^Deal Cards/);
    base.dAll = await tab(page, /^All ·/); base.dHome = await tab(page, /^Home page ·/); base.dSearch = await tab(page, /^Search screens ·/);
    await page.getByRole('button', { name: 'Add Deal Card' }).first().click();
    const d = dlg(page);
    await d.locator('input[aria-label="Title"]').fill(DEAL);
    await d.locator('input[aria-label="Subtitle"]').fill('QA Auto deal subtitle');
    await d.locator('input[aria-label="Badge"]').fill('QA Deal Badge');
    await d.locator('input[type=file]').first().setInputFiles(PHOTO);
    await expect(d.locator('input[aria-label="Image"]')).toHaveValue(/\/uploads\/portal\//, { timeout: 30_000 });
    await d.locator('input[aria-label="From price"]').fill('77');
    await d.locator('input[aria-label="Order"]').fill('0'); // inside the 4 home slots
    // Home page row: switch ON (the default is "Not shown"); Flights search: stays Shown
    await d.locator('input[type=checkbox]').first().check({ force: true }); // first switch = Home page row
    await d.getByRole('button', { name: 'Save and Publish' }).click();
    await page.waitForTimeout(4000);
    expect.soft(await tab(page, /^All ·/), 'All +1').toBe(base.dAll + 1);
    expect.soft(await tab(page, /^Home page ·/), 'Home page +1').toBe(base.dHome + 1);
    expect.soft(await tab(page, /^Search screens ·/), 'Search screens +1').toBe(base.dSearch + 1);
    await b2bShows('/', DEAL, true, '(Home page switch ON)');
    await b2bShows('/search/flight', DEAL, true, '(Flights search switch ON)');
    await b2bShows('/search/hotel', DEAL, false, '(deal is for Flights)');
  });

  step('E2E-CMS-05: Deal card - switch Home page OFF: leaves the B2B home, stays on Flights search; counts follow', async () => {
    await go(page, 'deals', /^Deal Cards/);
    await page.locator(`button[aria-label="Open ${DEAL}"]`).click();
    const d = dlg(page);
    await d.locator('input[type=checkbox]').first().uncheck({ force: true });
    await d.getByRole('button', { name: /Save and Publish|Publish changes|Save/ }).last().click();
    await page.waitForTimeout(4000);
    expect.soft(await tab(page, /^Home page ·/), 'Home page back').toBe(base.dHome);
    expect.soft(await tab(page, /^Search screens ·/), 'still on search').toBe(base.dSearch + 1);
    await b2bShows('/', DEAL, false, '(Home page switch OFF)');
    await b2bShows('/search/flight', DEAL, true, '(search switch still ON)');
  });

  step('E2E-CMS-06: Delete the deal card - gone from CMS counts and B2B', async () => {
    await go(page, 'deals', /^Deal Cards/);
    await act(page, card(page, DEAL), 'Delete');
    await page.waitForTimeout(4000);
    expect.soft(await tab(page, /^All ·/)).toBe(base.dAll);
    await b2bShows('/search/flight', DEAL, false, '(deleted)');
  });

  // ---------------------------------------------------------------- LOGIN SLIDER
  step('E2E-CMS-07: Login slider - a published photo appears on the B2B sign-in page; deleting it brings the default back', async ({ browser }) => {
    await go(page, 'slider', /^Login Slider/);
    await page.getByRole('button', { name: 'Add Login Photo' }).first().click();
    const d = dlg(page);
    await d.locator('input[aria-label="Name"]').fill(SLIDE);
    await d.locator('input[type=file]').first().setInputFiles(PHOTO);
    await expect(d.locator('input[aria-label="Image"]')).toHaveValue(/\/uploads\/portal\//, { timeout: 30_000 });
    await d.getByRole('button', { name: 'Save and Publish' }).click();
    await page.waitForTimeout(4000);
    expect.soft(await headerLive(page), 'slider header live').toBe(1);
    test.info().annotations.push({ type: 'not-testable', description: 'Login photos show only on a company portal DOMAIN. Sandbox has none (Company > Portal > Domains: None), the shared b2b address cannot know the company before sign-in. Needs a domain on the test company to verify on B2B.' });
    await go(page, 'slider', /^Login Slider/);
    await act(page, card(page, SLIDE), 'Delete');
    await expect.soft(page.getByText('No login photos yet')).toBeVisible();
    await page.waitForTimeout(4000);
  });

  // ---------------------------------------------------------------- CONSISTENCY ACROSS CMS SCREENS (read-only)
  step('E2E-CMS-08: Overview figures equal the figures on each screen (nothing counted twice, ended items not "live")', async () => {
    await go(page, 'offers', /^Sponsored Offers/);
    const offLive = await tab(page, /^Live ·/), offHdr = await headerLive(page), offEnded = await tab(page, /^Ended ·/);
    await go(page, 'deals', /^Deal Cards/);
    const dealAll = await tab(page, /^All ·/), dealHdr = await headerLive(page);
    const dealLiveRows = await page.locator('button[aria-label^="Open "]').filter({ hasText: /^Live/ }).count();
    await go(page, 'overview', /^Portal CMS/);
    const ov = norm(await page.locator('main').innerText());
    console.log({ offLive, offHdr, offEnded, dealAll, dealHdr, dealLiveRows, ov: ov.slice(0, 260) });
    expect.soft(offHdr, 'Sponsored Offers header "N live" = Live tab').toBe(offLive);
    expect.soft(Number(ov.match(/Sponsored offers live (\d+)/)?.[1]), 'Overview sponsored live = Live tab').toBe(offLive);
    expect.soft(Number(ov.match(/Sponsored Offers (\d+) live/)?.[1]), 'Overview tile sponsored = Live tab').toBe(offLive);
    expect.soft(dealHdr, 'Deal Cards header "N live" = rows that are Live').toBe(dealLiveRows);
    expect.soft(Number(ov.match(/Deal cards live (\d+)/)?.[1]), 'Overview deal cards live = rows that are Live').toBe(dealLiveRows);
    expect.soft(Number(ov.match(/Deal Cards (\d+) live/)?.[1]), 'Overview tile deal cards = rows that are Live').toBe(dealLiveRows);
  });

  step('E2E-CMS-09: Overview "What agents see now" equals the real B2B home (same sponsored offer, same deal cards, same order)', async () => {
    await go(page, 'overview', /^Portal CMS/);
    const ov = norm(await page.locator('main').innerText());
    const home = await b2bShows('/', 'Deals for your clients', true);
    const section = ov.split('Deals for your clients')[1]?.split('Needs attention')[0] ?? '';
    const titles = ['Atlantis The Palm', 'Desert safari with BBQ dinner', 'London winter sale', 'Dubai airport transfers'];
    for (const t of titles) { expect(section, `Overview lists "${t}"`).toContain(t); expect(home, `B2B home shows "${t}"`).toContain(t); }
    const order = (s: string) => titles.map(t => s.indexOf(t));
    expect.soft(order(home), 'B2B home order = CMS order').toEqual([...order(home)].sort((a, b) => a - b));
    expect.soft(ov).toContain('Jumeirah Stay 4, pay 3 in Dubai');
    expect.soft(home).toContain('Jumeirah Stay 4, pay 3 in Dubai');
    expect.soft(home, 'the ENDED Emirates offer must not show').not.toContain('Flash net fares to Dubai');
    expect.soft(home, 'the ENDED deal card must not show').not.toContain('Dubai flash fares');
  });

  // ---------------------------------------------------------------- DOCUMENTS / EMAIL (read-only checks of what loads)
  step('E2E-CMS-10: Documents "Add Document" preview works (no "Pilot can\'t be reached")', async () => {
    await go(page, 'documents', /^Documents/);
    await page.getByRole('button', { name: 'Add Document' }).first().click();
    const d = dlg(page);
    await expect(d.getByText('Name*').first()).toBeVisible({ timeout: 30_000 });
    await page.waitForTimeout(8000);
    expect.soft(norm(await d.innerText()), 'BUG: the PDF preview of a new document fails').not.toContain("Pilot can't be reached right now");
    await d.getByRole('button', { name: 'Cancel' }).click();
  });

  // ---------------------------------------------------------------- CHECKOUT FIELDS / PRODUCTS vs B2B (read-only comparison, no booking is made)
  step('E2E-CMS-11: Checkout fields - Hotel + Lead contact configured in the CMS are exactly what the B2B hotel checkout asks', async () => {
    await go(page, 'checkout', /^Checkout Fields/);
    const main = page.locator('main');
    const hotelBtn = main.getByRole('button', { name: /^Hotel \d+ fields/ });
    const leadBtn = main.getByRole('button', { name: /^Lead contact \d+ fields/ });
    const hotelN = Number(norm(await hotelBtn.innerText()).match(/(\d+) fields/)![1]);
    const lead = norm(await leadBtn.innerText());
    const leadShown = Number(lead.match(/(\d+) fields/)![1]) - Number(lead.match(/(\d+) hidden/)?.[1] ?? 0);
    expect.soft(hotelN, 'Hotel field count on the CMS').toBe(8);
    // B2B: search Dubai, open Marina Bay Hotel, Book -> checkout (stops before paying)
    await b2b.goto('/search/hotel'); await b2b.getByRole('button', { name: 'Skip' }).click({ timeout: 15_000 }).catch(() => {});
    const inD = new Date(Date.now() + 60 * 864e5), outD = new Date(inD.getTime() + 3 * 864e5);
    const box = b2b.getByPlaceholder('Search city'); await box.waitFor({ timeout: 60_000 }); await box.pressSequentially('Dubai', { delay: 120 });
    await b2b.getByRole('option').filter({ hasText: 'Dubai' }).first().click({ timeout: 60_000 });
    await b2b.getByPlaceholder('Check-in – Check-out').click();
    for (const d of [inD, outD]) {
      const day = b2b.locator(`[role=gridcell][data-timestamp="${new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()}"]`);
      for (let i = 0; i < 12 && !(await day.isVisible().catch(() => false)); i++) await b2b.getByRole('button', { name: /next month/i }).click();
      await day.click(); await b2b.waitForTimeout(300);
    }
    await b2b.keyboard.press('Escape'); await b2b.getByRole('button', { name: /^Search hotels$/i }).click();
    const card = b2b.locator('div').filter({ hasText: 'Marina Bay Hotel' }).filter({ has: b2b.getByRole('button', { name: /See \d+ rooms/i }) }).last();
    await card.getByRole('button', { name: /See \d+ rooms/i }).click({ timeout: 90_000 });
    await b2b.getByRole('button', { name: /^Book$/i }).first().click(); await b2b.waitForURL(/\/checkout/, { timeout: 60_000 }); await b2b.waitForTimeout(8000);
    const labels = (await b2b.locator('label').allInnerTexts()).map(s => norm(s).replace(/\s*\*$/, ''));
    console.log('B2B hotel checkout labels: ' + JSON.stringify(labels));
    for (const l of ['Estimated arrival', 'Bed preference', 'Smoking room', 'Special occasion', 'Special requests', 'First name', 'Last name'])
      expect.soft(labels.concat(norm(await b2b.locator('body').innerText()).split(' ')), `B2B hotel checkout asks "${l}"`).toContain(l.split(' ')[0]);
    const contact = ['Email', 'Dial code', 'Mobile', 'Country', 'City', 'Address', 'Address line 2', 'Your reference', 'GST number', 'Invoice in the name of'];
    expect.soft(contact.filter(c => labels.includes(c)).length, `Lead contact fields shown on B2B = CMS "${leadShown} shown"`).toBe(leadShown);
    await b2b.goBack().catch(() => {});
  });

  step('E2E-CMS-12: Products the CMS can decorate (deal cards, listing layout, checkout) all exist as B2B search tabs', async () => {
    await go(page, 'deals', /^Deal Cards/);
    const cmsProducts = new Set<string>();
    for (const t of await page.locator('button[aria-label^="Open "]').allInnerTexts()) { const m = norm(t).match(/(Hotels|Activities|Flights|Transfers|Visa|Packages|Self Drive|Cruise|Rail) ·/); if (m) cmsProducts.add(m[1]); }
    await b2b.goto('/search/flight'); await b2b.getByRole('button', { name: 'Skip' }).click({ timeout: 15_000 }).catch(() => {});
    await b2b.waitForTimeout(3000);
    const nav = norm(await b2b.locator('main, body').first().innerText());
    const tabs = ['Flights', 'Hotels', 'Activities', 'Packages', 'Transfers', 'Cruise', 'Rail', 'Visa', 'Self Drive'];
    const onB2B = tabs.filter(t => new RegExp(`(^| )${t}( |$)`).test(nav.split('SPONSORED')[0].split('Keep open')[1] ?? nav));
    console.log('CMS deal-card products: ' + [...cmsProducts].join(', ') + ' | B2B search tabs found: ' + onB2B.join(', '));
    for (const p of cmsProducts) expect.soft(onB2B, `Deal card product "${p}" has no search tab on B2B, so its deal card can never be seen there`).toContain(p);
  });

  test('Portal CMS -> B2B: every step runs, every problem is listed at the end', async ({ browser }) => {
    test.setTimeout(3_000_000);
    const problems: string[] = [];
    for (const [name, body] of steps) {
      if (process.env.ONLY && !process.env.ONLY.split(',').some(n => name.startsWith('E2E-CMS-' + n.padStart(2, '0')))) continue; // ONLY=11,12 runs just those steps
      const t0 = Date.now();
      try { await test.step(name, () => body({ browser })); console.log('STEP OK    ' + name + ' (' + Math.round((Date.now() - t0) / 1000) + ' s)'); }
      catch (e) { const msg = (e as Error).message.split('\n').slice(0, 3).join(' | ').slice(0, 400); problems.push(name + ' -> ' + msg); console.log('STEP FAIL  ' + name + ' -> ' + msg); try { await page.screenshot({ path: 'test-results-cms-e2e/' + name.slice(0, 10) + '.png' }); } catch {} }
    }
    expect(problems, 'problems found').toEqual([]);
  });
});
