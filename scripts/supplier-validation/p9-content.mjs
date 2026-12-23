// WRITE (our own supplier 602): Content > Edit. STEP=1: long description (~760 chars) + upload 2 photos (.jpg, retest PAPI-163) > Save.
// STEP=2: change ONLY the end of the description (after character 600) > Save  -> retest KAN-314 (History cut at 512 characters).
import { session, shot, clean, toast } from './lib.mjs';
import fs from 'fs';
const ID = process.env.ID || 602, STEP = process.env.STEP || '1';
const { browser, page, api } = await session({ allowWrites: true }); await page.setViewportSize({ width: 1500, height: 1300 });
const vis = l => l.filter({ visible: true }); const main = () => vis(page.locator('main')).last();
const BASE = 'Al Wasl Desert Adventures runs evening, morning and overnight desert safaris from its own camp at Al Awir, 40 minutes from Downtown Dubai, with licensed desert drivers and a fleet of 32 Toyota Land Cruisers. Evening safaris include hotel pick-up, dune driving, a camel ride, sand-boarding, henna painting, a BBQ dinner with vegetarian choices and tanoura and fire shows. The company also operates two traditional wooden dhows on Dubai Creek and at Dubai Marina for two-hour dinner cruises with an international buffet, and runs half-day Dubai city tours with English, Arabic and Hindi-speaking guides. Reservations work every day from 08:00 to 22:00; most services confirm instantly. ';
const END = { '1': 'Private safaris and corporate desert dinners for up to 250 guests are available on request with 24 hours notice.', '2': 'Private safaris and corporate desert dinners for up to 300 guests are available on request with 48 hours notice.' }[STEP];
const out = { step: STEP, length: (BASE + END).length };
try {
  await page.goto(`/suppliers/${ID}/content`); await page.waitForTimeout(9000);
  await vis(page.getByRole('button', { name: 'Edit', exact: true })).last().click(); await page.waitForTimeout(3000);
  const ed = vis(main().locator('[contenteditable=true]')).first(); await ed.click(); await page.keyboard.press('Control+a'); await page.keyboard.press('Delete');
  await page.keyboard.insertText(BASE + END); await page.waitForTimeout(800);
  out.editorLen = (await ed.innerText()).trim().length;
  if (STEP === '1') {
    const fi = main().locator('input[type=file]').first(); out.fileAccept = await fi.getAttribute('accept').catch(() => null);
    for (const f of ['safari_1.jpg', 'dhow_3.jpg']) { api.length = 0; await fi.setInputFiles(`data/real-company/photos/final/${f}`); await page.waitForTimeout(8000);
      out['upload ' + f] = { api: api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 200)}`), msg: await toast(page) }; }
    out.imagesShown = await vis(main().locator('img')).count(); await shot(page, 'p9-images');
  }
  api.length = 0; await vis(page.getByRole('button', { name: 'Save', exact: true })).last().click();
  for (let i = 0; i < 20; i++) { await page.waitForTimeout(1000); if (!(await vis(page.getByText(/^Saving/)).count())) break; }
  out.toast = await toast(page); out.save = api.map(a => `${a.m} ${a.url} ${a.status} ${a.res.slice(0, 200)}`);
  await page.waitForTimeout(3000); await shot(page, 'p9-after-' + STEP);
} catch (e) { out.error = String(e).slice(0, 400); await shot(page, 'p9-error'); }
fs.writeFileSync(`scratch/sup23/p9-${STEP}.json`, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1).slice(0, 3000));
await browser.close();
