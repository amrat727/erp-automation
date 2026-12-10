// Phase 2 C (10 Dec): user "Fatima Khan" (Sales Executive) in restriction group "Sales Executive Sell only" (KAN-204).
//   look  -> read the Add User form (nothing saved)
import { open, text } from '../lib/probe-lib.mjs';
const STEP = process.argv[2] || 'look', WRITE = process.argv.includes('--write'), SH = process.env.SHOTS || '.';
const log = []; const { browser, page } = await open({ log, allowWrites: WRITE });
try {
  await page.goto('/users'); await page.waitForTimeout(10000);
  console.log('LIST', (await text(page)).slice(0, 900));
  await page.getByRole('button', { name: 'Add User' }).click({ timeout: 60000 }); await page.waitForTimeout(3000);
  const d = page.locator('[role=dialog]:visible, .MuiDialog-paper:visible').last();
  console.log('FORM', (await d.innerText()).replace(/\s+/g, ' ').slice(0, 2000));
  console.log('INPUTS', JSON.stringify(await d.locator('input, textarea').evaluateAll(els => els.map(e => `${e.type}|${e.name}|${e.getAttribute('aria-label') || ''}|${e.labels?.[0]?.innerText?.trim() || ''}|${e.required}`))));
  await page.screenshot({ path: `${SH}/C-add-user.png`, fullPage: true });
} finally { console.log('WRITES', JSON.stringify(log.slice(0, 5))); await browser.close(); }
