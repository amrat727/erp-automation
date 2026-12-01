// Builds reports/Jira/revalidation-27nov.json - the result of validating the 69 issues in "Ready for Testing" (stage build of 27 Nov 2026).
// Left out on purpose (waiting for the user's decision): KAN-193, KAN-194 (markup) and the developer's "kept on purpose" parts of
// KAN-179, KAN-184, KAN-186, KAN-189, KAN-190.
//   node scripts/jira/build-plan-27nov.cjs && node scripts/jira/revalidate.mjs reports/Jira/revalidation-27nov.json
const fs = require('fs'), path = require('path');
const OUT = 'screenshots/revalidation-27nov'; fs.mkdirSync(OUT, { recursive: true });
const V = 'Verified FIXED on the stage build of 27 Nov 2026';
const R = 'Retested on the stage build of 27 Nov 2026 - STILL BROKEN';
const B = 'Verified FIXED on the portal build of 27 Nov 2026';
const RB = 'Retested on the portal build of 27 Nov 2026 - STILL BROKEN';
const glob = (dir, part, file = 'test-failed-1.png') => {
  if (!fs.existsSync(dir)) return null;
  const d = fs.readdirSync(dir).find(x => x.includes(part));
  return d && fs.existsSync(path.join(dir, d, file)) ? path.join(dir, d, file) : null;
};
const S = f => `screenshots/rt27/${f}.png`;
const BB = '../b2b-automation/';
const items = [
  // ---------------- ERP fixed ----------------
  ['KAN-192', 'fixed', `${V}: Product Search > Activity (Dubai, 30 days ahead, 2 adults) lists the contracted excursions - no "This screen hit a problem". Automated test TC-EFF-01.`, [glob('test-results-rt27-supplier', 'screen-does-not-crash')]],
  ['KAN-195', 'fixed', `${V}: Legal name and External code no longer take 300 / 120 characters. Automated test TC-EFF-12.`, [glob('test-results-rt27-supplier2', 'not-accepted-as-typed')]],
  ['KAN-197', 'fixed', `${V}: "Remove AED" is disabled on the supplier's default currency. Automated test TC-R2-07.`, [glob('test-results-rt27-supplier', 'currency-cannot-be-removed')]],
  ['KAN-117', 'fixed', `${V}: the contract has tax fields (VAT / tourism fee, rates include tax). Automated test TC-R3-05.`, [glob('test-results-rt27-supplier2', 'rates-include-tax')]],
  ['KAN-100', 'fixed', `${V}: the Package list button says "Add Package".`, [S('KAN-100-package-list')]],
  ['KAN-120', 'fixed', `${V}: an empty Save on Add Package shows "Name is required", "Currency is required", "Cities is required", "Base Price is required"; nothing is sent.`, [S('KAN-120-package-empty-save')]],
  ['KAN-121', 'fixed', `${V}: "Add Bundle" saves with "Save Bundle".`, [S('KAN-121-add-bundle')]],
  ['KAN-126', 'fixed', `${V}: Add Enquiry with the e-mail "abc" shows "Enter a valid email address" and nothing is sent.`, [S('KAN-126-enquiry-email-abc')]],
  ['KAN-158', 'fixed', `${V}: the Enquiries buttons read "Add Enquiry" and "Save".`, [S('KAN-101-enquiries-list')]],
  ['KAN-127', 'fixed', `${V}: Agent network shows Approved 11 / On hold 1 / Blocked 31 of 43 - Blocked and On hold agents are no longer counted as active.`, [S('dashboard-overview')]],
  ['KAN-156', 'fixed', `${V}: the Dashboard shortcuts read "Search Products", "New Reservation", "New Quote" and "View All".`, [S('dashboard-overview')]],
  ['KAN-167', 'fixed', `${V}: the Dashboard shows confirmed and cancelled reservations separately ("Confirmed reservations · last 30 days 2 ... · 18 cancelled", chart series Confirmed / Cancelled).`, [S('dashboard-overview')]],
  ['KAN-168', 'fixed', `${V}: Quotations "Won value" shows AED 3,357.60 exactly.`, [S('dashboard-quotations-2')]],
  ['KAN-169', 'fixed', `${V}: Contracts "Recently rolled over" no longer lists deactivated contracts ("No contracts copied in the last 30 days" - the QA copies are inactive).`, [S('dashboard-contracts')]],
  ['KAN-170', 'fixed', `${V}: Look-to-book shows the agent portal searches (75 searches, 2 bookings, by product / agent / supplier connection / destination). Separate small issue raised: the ratio is rounded to "38 : 1" (KAN-199).`, [S('dashboard-look-to-book-2')]],
  ['KAN-171', 'fixed', `${V}: Dashboard contract dates show the year ("Summer 2026 · 24 Oct 2026 – 23 Oct 2027").`, [S('dashboard-contracts')]],
  ['KAN-172', 'fixed', `${V}: Partners "Supply by product" shows Accommodation 9, Excursion 6, Transfer 4, Flight 1 - matches the services offered by the 12 approved, active suppliers (checked supplier by supplier).`, [S('dashboard-partners')]],
  ['KAN-173', 'fixed', `${V}: the Allotments tab now includes the active allotments without a room ("Ace Travels · Room 1/1000", "Ace Travels · Full Allotment 0/1000").`, [S('dashboard-allotments')]],
  ['KAN-175', 'fixed', `${V}: Allotments has an "Active holds" list - hotel and room, check-in and nights, source and the booking reference (e.g. PH261127-K9CGN8) for every hold.`, [S('dashboard-active-holds')]],
  ['KAN-125', 'fixed', `${V}: Reservation 000003 History shows readable fields (Amount, Confirmation code, Cost, Service date ... with old and new value) - no raw JSON.`, [S('KAN-125-reservation-history')]],
  ['KAN-146', 'fixed', `${V}: cancelling now goes through "Change Service Statuses": pick Cancelled, the dialog sums up "reservation becomes Cancelled", asks for a cancellation charge and a reason, and only "Save 1 change" sends it. Checked on QA reservation 000025 (QA Auto B2B Agent, Marina Bay, cancelled afterwards).`, [S('KAN-146-cancel-step1')]],
  ['KAN-147', 'fixed', `${V}: after cancelling QA reservation 000025 the hotel line is "Cancelled" and Accounting shows "Due from QA Auto B2B Agent: Nothing due AED 0.00" and "Due to suppliers: Nothing due AED 0.00".`, [S('KAN-147-itinerary-after-cancel'), S('KAN-147-accounting-after-cancel')]],
  ['KAN-174', 'fixed', `${V}: booking QA reservation 000025 raised the allotment Active holds from 10 to 11; cancelling it brought them back to 10 - the room went back to the allotment.`, []],
  ['KAN-111', 'fixed', `${V}: an empty "Add Sponsored Offer" save shows "Heading is required" and "Image is required" under the fields.`, [S('KAN-111-offer-empty-save')]],
  ['KAN-112', 'fixed', `${V}: a document with an empty Name shows "Name is required" and nothing is sent (checked with saves blocked).`, [S('KAN-112-document-empty-save')]],
  ['KAN-137', 'fixed', `${V}: an empty "Post Journal" shows "Narration is required" and "A journal needs at least two lines.".`, [S('KAN-137-journal-empty-save')]],
  ['KAN-165', 'fixed', `${V}: Status > Audit History lists the changes (90 changes: created / edited / marked inactive / reactivated).`, [S('KAN-165-status-audit')]],
  ['KAN-113', 'fixed', `${V}: the Supplier and Agent lists have an Active switch per row like Core. Automated tests TC-CONS-DEACT-supplier / agent.`, [glob('test-results-rt27-cons', 'c1744'), glob('test-results-rt27-cons', '958b5')]],
  ['KAN-157', 'fixed', `${V}: the UI text audit of all 86 screens no longer finds "Send to customer", "Add room", "Build now", "From a quote", "From a package", "Room wise", "Pax wise" - they are in Title Case.`, []],
  ['KAN-159', 'fixed', `${V}: the UI text audit no longer finds any of the listed Portal CMS buttons in lower case (Save Draft, Save and Publish, Reset to Default, Add Block, Insert Field ...).`, []],
  ['KAN-160', 'fixed', `${V}: the UI text audit no longer finds any of the listed Accounts buttons in lower case (Add Line, Post Journal, Post Due Now, Revalue Currencies, Close Year, Raise Invoice ...).`, []],
  ['KAN-177', 'fixed', `${V}: the 7 Portal CMS page titles are in Title Case (Checkout Fields, Deal Cards, Email Templates, Listing Layout, Sponsored Offers, Package Options, Login Slider).`, []],
  ['KAN-178', 'fixed', `${V}: the UI/UX consistency check (85 screens) finds "Add <Item>" on the buttons and form titles of all 9 screens. As the developer noted, Email Templates and Playground "Add Report" open a full-page editor instead of a dialog.`, []],
  ['KAN-183', 'fixed', `${V}: the UI/UX consistency check finds "Audit History" on all 18 lists.`, []],
  ['KAN-185', 'fixed', `${V}: the UI/UX consistency check finds the standard paging on all 5 lists.`, []],
  ['KAN-130', 'fixed', `${V}: each empty search shows "There are no records in <page title>" (Chart of Accounts says "Chart of Accounts" as designed). TC-ACC-Account-06 will be updated.`, []],
  ['KAN-191', 'fixed', `${V} (checked WITHOUT saving): on Add Supplier, typing a new City / Currency / Department shows 'Create "<text>"', which opens "Add City" / "Add Currency" / "Add Department" with the typed name pre-filled; Cancel leaves the form unchanged. Save and the no-permission case were not tried, so no real records were created.`, [S('KAN-191-supplier-city'), S('KAN-191-supplier-department')]],
  // ---------------- ERP still broken ----------------
  ['KAN-148', 'reopen', `${R}: the early-bird saving on the single rate is now AED 350.99 instead of 351.00 (was 350.98), and the Executive Suite saving is 674.99 instead of 675.00. Product Search, Marina Bay, 1 adult (TC-SS-09). Amounts must be exact.`, []],
  ['KAN-196', 'reopen', `${R}: Add Promotion still offers Draft / Pending approval contracts (e.g. "QA Auto Contract SNSRRL", "QA Auto Contract KRKSRS same name", all Draft). Automated test TC-R2-32.`, ['screenshots/bugs/BUG-178-1-promotion-offers-draft-contracts.png']],
  ['KAN-116', 'reopen', `${R}: a promotion still has only "Combinable" - no choice of which promotions it combines with, no cumulative / non-cumulative. Automated test TC-R3-04.`, []],
  ['KAN-114', 'reopen', `${R}: a contract with a season but no prices still cannot be saved as Draft (the developer's note of 22 Nov says it was not changed). Automated test TC-R3-01.`, []],
  ['KAN-187', 'reopen', `${R}: Feedback Questions still shows no message on a search with no match. The other 5 lists are fixed ("There are no records in ...").`, []],
  ['KAN-101', 'reopen', `${R} (one point): Enquiries is now built like Core (Add Enquiry, Audit History, Columns, column search, paging), but a search with no match says "No records match these filters." instead of the standard "There are no records in <screen>" (UI/UX consistency check).`, [S('KAN-101-enquiries-list')]],
  // ---------------- ERP not testable now ----------------
  ['KAN-149', 'comment', 'Not validated on 27 Nov 2026: the wrong default date only appears between 00:00 and 04:00 UAE time - will be checked in that window. TC-CON-10 passes outside it.', []],
  ['KAN-73', 'comment', 'Not validated on 27 Nov 2026: the check needs an APPROVED supplier with an APPROVED contract in a currency that is then removed; "Testing season 3" is On hold, so its contracts can no longer be approved (KAN-115 fixed). Will be checked with an Approved QA supplier.', []],
  // ---------------- B2B fixed ----------------
  ['PB2B-17', 'done', `${B}: an empty Add User save marks every required field (Name, Sign-in ID, Password). Automated test TC-FORM-01.`, []],
  ['PB2B-19', 'done', `${B}: Pay on an empty checkout says which fields are missing. Automated test TC-CHK-01.`, []],
  ['PB2B-20', 'done', `${B}: Wallet & Credit transactions show the booking number and the confirmation code (e.g. "#000021", "PH261122-R4HN67") - no internal codes.`, []],
  ['PB2B-22', 'done', `${B}: the cancellation table periods no longer overlap. Automated test TC-SRCH-07.`, []],
  ['PB2B-29', 'done', `${B}: Add User refuses an invalid email before anything is sent. Automated test TC-FORM-03.`, []],
  ['PB2B-30', 'done', `${B}: Add Sub-Agent refuses an invalid email before anything is sent. Automated test TC-FORM-05.`, []],
  ['PB2B-32', 'done', `${B}: "Request a new credit limit" - a lower limit (1,000) can be sent, 1,000,000 can be sent, -500 and 1,000,001 are refused. Automated tests TC-FORM-07.`, []],
  ['PB2B-33', 'done', `${B}: Reports is removed from the menu and the Wallet & Credit tabs; /finance/reports opens Wallet & Credit - no sample figures, no dead Export.`, []],
  ['PB2B-34', 'done', `${B}: Users shows the real last sign-in of the signed-in agent. Automated test TC-USR-01.`, []],
  ['PB2B-35', 'done', `${B}: QA booking #000026 (credit line, Marina Bay) was in Bookings straight away without a reload. Automated test TC-BOOK-05.`, []],
  ['PB2B-36', 'done', `${B}: right after cancelling QA booking #000026 the page shows "Cancelled" and nothing left to pay (Total / Paid / Balance AED 0.00).`, []],
  ['PB2B-27', 'done', `${B}: Payments & summary of the cancelled booking #000026 lists "Payment · Credit line #000026 AED 2,203.20" and then "Refund · Credit line #000026 − AED 2,203.20".`, [BB + 'screenshots/b2b/probe-bookings-Skip_000026_Payments.png']],
  ['PB2B-37', 'done', `${B}: typing "Dubai" in the flight search offers DXB (Dubai International) first. Automated test TC-SRCH-08.`, []],
  // ---------------- B2B still broken ----------------
  ['PB2B-31', 'keep', `${RB}: -10 % and 1001 % are refused now, but 0 % is still saved, and 1000 % is refused because percentages now stop at 100 %. Product owner rule (Q-01, 22 Nov 2026): a markup must be ABOVE 0 and AT MOST 1000 %.`, []],
  ['PB2B-21', 'keep', `${RB}: Wallet & Credit > Transactions still shows two different days on one row - the date column says "22 Nov" while the line under it says "21 Nov 2026, 22:09" (booking #000020). The same day must appear everywhere.`, [BB + 'screenshots/b2b/probe-finance-Skip.png']],
  ['PB2B-23', 'keep', `${RB} (a few left): most labels are Title Case now, but these are still not: "Keep open" (side menu), "Cancellation & details" (booking page), "Payments & summary" (booking page).`, []],
];
const plan = [];
for (const [key, result, comment, shots] of items) {
  const out = [];
  (shots || []).filter(Boolean).forEach((s, i) => {
    if (!fs.existsSync(s)) { console.log(`missing shot for ${key}: ${s}`); return; }
    const to = path.join(OUT, `${key}-${i + 1}${path.extname(s)}`); fs.copyFileSync(s, to); out.push(to);
  });
  plan.push({ key, result, comment, shots: out });
}
fs.writeFileSync('reports/Jira/revalidation-27nov.json', JSON.stringify(plan, null, 1));
console.log(`${plan.length} items: ` + ['fixed', 'done', 'reopen', 'keep', 'comment'].map(r => `${r} ${plan.filter(p => p.result === r).length}`).join(', '));
