import { test, expect } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';
import { AG, APPROVED, ensureAgent, setStatus } from '../_helpers/agent-helpers';
import { ensureOwnSupplier } from '../_helpers/contract-helpers';
import { ensureOwnHotel, HOTEL } from '../_helpers/own-hotel';

/*
 * SAVES data: run ONCE before the module validation runs. Finds or creates the realistic records the
 * Contracts, Products, Commercial and Accounts tests post against, so no test ever touches a real customer:
 *  - agent "Blue Lagoon Travels Pvt Ltd" (Mumbai, Indian agency) - Approved, kept as a real agent
 * *  - supplier "Sahara Nights Desert Camp LLC" (Dubai desert camp) - On hold, kept, for Contracts / Products; its product is created by the contract helper
 */
skipUnlessWritesAllowed();

test('agent Blue Lagoon Travels Pvt Ltd exists and is Approved', async ({ api }) => {
  const id = await ensureAgent(api, 'Blue Lagoon Travels Pvt Ltd');
  const d = await (await api.get(`${AG}/${id}`)).json();
  if (d.status !== APPROVED) { const r = await setStatus(api, id, APPROVED); expect(r.status(), await r.text()).toBeLessThan(300); }
  expect((await (await api.get(`${AG}/${id}`)).json()).status).toBe(APPROVED);
});

test('supplier Sahara Nights Desert Camp LLC exists (On hold) with its desert camp product', async ({ api }) => {
  await ensureOwnSupplier(api);
});

test('own test hotel Bastakiya Courtyard Hotel: Approved, 2 room products, approved contract, allotment and promotion (booking journeys post supplier money only here)', async ({ api }) => {
  const h = await ensureOwnHotel(api);
  console.log('OWN_HOTEL', JSON.stringify(h));
  expect((await (await api.get(`/suppliers/services/contracts/${h.contract}`)).json()).status, HOTEL.contract).toBe(2);
});
