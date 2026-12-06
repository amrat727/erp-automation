// Builds reports/Jira/revalidation-4dec.json - retest of the "Ready for Testing" issues on the stage build of 4 Dec 2026.
// KAN-143 / KAN-114 (reopened) and the can't-test comments (KAN-139/149/73/166) were applied earlier from revalidation-4dec-*.json.
// Held for the user's decision: KAN-122 (AI Generated now "Coming soon"), KAN-179/184/186/189/190 (dev "kept on purpose" parts).
//   node scripts/jira/build-plan-4dec.cjs && node scripts/jira/revalidate.mjs reports/Jira/revalidation-4dec.json
const fs = require('fs'), path = require('path');
const OUT = 'screenshots/revalidation-4dec'; fs.mkdirSync(OUT, { recursive: true });
const V = 'Verified FIXED on the stage build of 4 Dec 2026';
const R = 'Retested on the stage build of 4 Dec 2026 - STILL BROKEN';
const B = 'Retested on the portal build of 4 Dec 2026 - STILL BROKEN';
const S = f => `screenshots/rt4dec/${f}.png`;
const items = [
  ['KAN-57', 'fixed', `${V}: Refund Payouts shows content (list or the empty message), not a blank page. Automated test TC-REF-01.`, []],
  ['KAN-134', 'fixed', `${V}: Add Tax with only a Name saves (201, "Tax created successfully"). Checked with a real save of a QA record, which was deactivated afterwards.`, [S('KAN-134-add-tax-saved')]],
  ['KAN-138', 'fixed', `${V}: a negative Net amount is no longer accepted. Automated test TC-AINV-07 now passes (its expected failure no longer happens).`, []],
  ['KAN-148', 'fixed', `${V}: Product Search, Marina Bay, 1 adult - the early-bird saving on the single rate is exactly AED 351.00 and on the Executive Suite 675.00. Automated test TC-SS-09.`, []],
  ['KAN-196', 'fixed', `${V}: Add Promotion > "Applies to contracts" offers only approved, active contracts (the field now says "All approved contracts"); the Draft QA contracts are no longer listed.`, [S('KAN-196-contract-list')]],
  ['KAN-116', 'fixed', `${V}: with Combinable on, the promotion form shows "Combinable with" (Any combinable promotion) and "When stacked" (Non-cumulative). Checked without saving.`, [S('KAN-116-combinable-on')]],
  ['KAN-176', 'fixed', `${V}: the UI/UX consistency check (85 screens) finds the deactivate popup titles in Title Case ("Deactivate Allotment?" etc.). Only Package "Unpublish package?" differs - kept on purpose by the developer (see KAN-189).`, []],
  ['KAN-180', 'fixed', `${V}: an empty Save shows "<Field> is required" under every required field that has no default value (checked on Agents, Suppliers, Enquiries, Exchange Rates, Feedback Questions, Resource Types, Flex, Desk Locations). Fields that start filled in (e.g. Resource Class, Payment due) give no message, as expected.`, ['screenshots/ui-consistency/agents-add.png']],
  ['KAN-182', 'fixed', `${V}: an empty Add Enquiry sends nothing to the server.`, []],
  ['KAN-187', 'fixed', `${V}: a search with no match shows the standard empty message on Agent Invoices, Airports, Contracts, Feedback Questions, Journals and Supplier Invoices.`, []],
  ['KAN-188', 'fixed', `${V}: Contracts rows have the Active switch, and a Portal CMS Documents row opens. The Documents Active switch is the known gap the developer will do separately.`, []],
  ['KAN-101', 'fixed', `${V} (the reopened point): a search with no match on Enquiries now shows the standard "There are no records in Enquiry". Note from the same check: the Add Enquiry dialog title now reads "New Enquiry" instead of "Add Enquiry", and the row height is 55 px (standard 43 px).`, []],
  ['KAN-198', 'fixed', `${V}: the Deactivate Allotment popup reads in proper English: "... stops selling. Rooms that bookings already hold stay held, and you can switch it back on any time."`, [S('KAN-198-allotment-popup')]],
  ['KAN-200', 'fixed', `${V}: Sponsored Offers shows 3 live (header 3, list 3 live, 1 ended not counted) and the Overview tile says 3. Automated test E2E-CMS-08.`, []],
  ['KAN-201', 'fixed', `${V}: Deal Cards header 9 = 9 live rows (1 ended card not counted); Overview agrees. Automated test E2E-CMS-08.`, []],
  ['KAN-202', 'fixed', `${V}: the offer card shows its uploaded photo. Automated test E2E-CMS-01 passes.`, []],
  ['KAN-207', 'fixed', `${V}: the agent detail photo is 48 px and the always-on camera badge is gone (the hover overlay remains).`, [S('KAN-207-agent-detail')]],
  ['KAN-181', 'reopen', `${R}: 9 of the 10 listed screens are fine, but Playground still has Save DISABLED on an empty form and shows no "<Field> is required" message (the ticket says Save must never just be disabled).`, ['screenshots/ui-consistency/playground-add.png']],
  ['PB2B-21', 'keep', `${B}: Wallet & Credit > Transactions still shows two different days on one row - the date column says "28 Nov" while the line under it says "27 Nov 2026, 19:30" - and the date column changes with the viewer's time zone (22 Nov in India, 23 Nov in Kiritimati for the same line). Bookings says "Booked 27 Nov". Every place must show the same company-time-zone day.`, [S('PB2B-21-wallet-transactions')]],
  ['PB2B-23', 'keep', `${B}: still not Title Case - "Keep open" (side menu, every page) and "Search hotels" (home page button).`, []],
  ['PB2B-31', 'keep', `${B}: -10 % and 1001 % are refused, but 0 % is still sent (must be refused), and 1000 % - the agreed maximum - is refused because percentages now stop at 100 %. Rule (Q-01): above 0 and at most 1000 %. Automated test TC-FORM-06.`, []],
  ['KAN-199', 'comment', `Not validated on 4 Dec 2026: Dashboard > Look-to-book cannot load the portal search figures - it says "The agent portal isn't answering right now (nothing is listening for back-office requests)" (earlier: "took too long to answer"). Only "2 portal bookings in this period" shows, so the ratio cannot be read. Will be checked as soon as the portal service answers.`, [S('KAN-199-look-to-book')]],
  ['KAN-204', 'comment', `Partly validated on 4 Dec 2026: the Restriction Group screen shows Pricing access with Cost Show / Edit and Sell Show / Edit, all four ON for the existing group (as the migration should leave them). NOT tested: switching them off and checking quotes / reservations / documents hide the prices, and the per-user override - that needs changing a restriction group and a user's access, which is not done on shared accounts. Left in Ready for Testing.`, [S('KAN-204-restriction-group')]],
  ['KAN-205', 'comment', `Partly validated on 4 Dec 2026: Agent > Access > Portal menus has only Manage, Finance and Business (the Book group is gone), and Products has the new Combined group (Flight + Hotel, Multi-center). NOT tested: the B2B portal menus following the grants, and Company > Mapping > Base products (Cruise / Rail added, Deals / Guide gone) - the latter needs a Platform Admin. Left in Ready for Testing.`, [S('KAN-205-agent-access')]],
  ['KAN-206', 'comment', `Partly validated on 4 Dec 2026: Portal CMS > Documents > Customise now opens as its own screen (no popup) with Cancel / Save Draft / Save and Publish. NOT yet walked through: several screens open at once, the breadcrumb following the name, the Discard unsaved changes prompt, Close All, and the header / footer editor. Note: automated test E2E-CMS-10 (Add Document preview in a dialog) fails because of this redesign and will be updated. Left in Ready for Testing.`, [S('KAN-206-customise')]],
  ['KAN-208', 'comment', `Not validated on 4 Dec 2026: the itinerary grid (Add Product row, pricing from the contract, editing Cost / Sell, copy / bin) needs a reservation or quote that can be edited and priced; every QA reservation is Cancelled with no services, and a new one would book real stock. The reservation page does show the Grid view option. Will be checked on a fresh QA quote.`, [S('KAN-208-reservation-itinerary')]],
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
fs.writeFileSync('reports/Jira/revalidation-4dec.json', JSON.stringify(plan, null, 1));
console.log(`${plan.length} items: ` + ['fixed', 'done', 'reopen', 'keep', 'comment'].map(r => `${r} ${plan.filter(p => p.result === r).length}`).join(', '));
