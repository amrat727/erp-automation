import { test, expect } from '../../fixtures';
import fs from 'fs';
import { API_URL } from '../../env';

/*
 * OPERATIONS (Resource Assignment BRD, 12 Dec 2026) - BASELINE, read-only (only GET calls, nothing is saved).
 * Part 1 checks what the BRD says Pilot has TODAY (chapter "Background"), because the new module is built on it.
 * Part 2 is the "is it live yet?" signal. When a Part 2 test FAILS, that part of the module has arrived:
 * start the BRD test cases in reports/Operations/Operations-BRD-Test-Cases.xlsx.
 */
const token = () => JSON.parse(fs.readFileSync('playwright/.auth/session.json', 'utf-8')).token.replace(/^"|"$/g, '');
const get = async (request: any, path: string) => {
  const r = await request.get(API_URL + path, { headers: { authorization: `Bearer ${token()}` }, timeout: 100_000 });
  expect(r.status(), `GET ${path}`).toBe(200);
  return r.json();
};
const list = (x: any): any[] => (Array.isArray(x) ? x : x.items);
const options = (f: any) => JSON.parse(f.optionsJson).map((o: any) => o.label);

test.describe('Part 1 - what the BRD says exists today', () => {
  test('OPS-B01 Field catalog has the 19 fixed fields', async ({ request }) => {
    const ids = list(await get(request, '/core/resource/fields')).map(f => f.id).sort((a, b) => a - b);
    expect(ids).toEqual(Array.from({ length: 19 }, (_, i) => i + 1));
  });
  test('OPS-B02 Time Slot is a Morning / Afternoon select', async ({ request }) => {
    const f = list(await get(request, '/core/resource/fields')).find(x => x.label === 'Time Slot');
    expect(options(f)).toEqual(['Morning', 'Afternoon']);
  });
  test('OPS-B03 Vehicle category is the fixed list Sedan, SUV, Van, Bus, Coach', async ({ request }) => {
    const f = list(await get(request, '/core/resource/fields')).find(x => x.label === 'Category');
    expect(options(f)).toEqual(['Sedan', 'SUV', 'Van', 'Bus', 'Coach']);
  });
  test('OPS-B04 City Operates and Languages read their options from a master list', async ({ request }) => {
    const all = list(await get(request, '/core/resource/fields'));
    expect(all.find(f => f.label === 'City Operates').optionsSourceEndpoint).toContain('/core/region/cities');
    expect(all.find(f => f.label === 'Languages').optionsSourceEndpoint).toContain('/languages');
  });
  test('OPS-B05 Resource types are only Personnel (1) or Asset (2)', async ({ request }) => {
    const types = list(await get(request, '/core/resource/types'));
    expect(types.length).toBeGreaterThan(0);
    for (const t of types) expect([1, 2], t.name).toContain(t.resourceClass);
  });
  test('OPS-B06 Every mapping links one Personnel to one Asset and has a primary flag', async ({ request }) => {
    const maps = list(await get(request, '/core/resource/mappings'));
    expect(maps.length).toBeGreaterThan(0);
    for (const m of maps) {
      expect([m.sourceResourceClass, m.targetResourceClass].sort(), m.sourceResourceName).toEqual([1, 2]);
      expect(typeof m.isPrimary).toBe('boolean');
    }
  });
  test('OPS-B07 Status master has the 7 service stages in the BRD order', async ({ request }) => {
    const s = list(await get(request, '/core/application/statuses?pageSize=100')).filter(x => x.service).sort((a, b) => a.stage - b.stage);
    expect(s.map(x => x.name)).toEqual(['Pending', 'On Request', 'Held', 'Confirmed', 'Ticketed', 'Cancelled', 'Failed']);
  });
  test('OPS-B08 Service line has kind, date, start time, pickup, drop-off, remarks, pax, travellers, status', async ({ request }) => {
    const lines = await get(request, '/reservations/691/itinerary');   // our own reservation 000691
    expect(lines.length).toBeGreaterThan(0);
    for (const k of ['kind', 'serviceDate', 'startTime', 'pickupPoint', 'dropoffPoint', 'serviceRemarks', 'adultCount', 'childCount', 'infantCount', 'travelers', 'status'])
      expect(lines[0], k).toHaveProperty(k);
  });
  test('OPS-B09 City and supplier of a contracted line can be found for the backfill', async ({ request }) => {
    for (const l of await get(request, '/reservations/691/itinerary')) {
      expect(l.payload.contracted.cityId, l.description).toBeTruthy();
      expect(l.payload.contracted.supplierId, l.description).toBeTruthy();
    }
  });
  test('OPS-B10 Active vehicles have a Passenger Capacity (needed by the Seats check)', async ({ request }) => {
    const all = list(await get(request, '/core/resource?pageSize=200')).filter(r => r.resourceClass === 2 && r.isActive);
    for (const r of all) {
      const d = await get(request, `/core/resource/${r.id}`);
      expect.soft(d.fieldValues.find((f: any) => f.label === 'Passenger Capacity')?.valueNumber, r.name).toBeGreaterThan(0);
    }
  });
});

test.describe('Part 2 - signal: a FAILED test here means the new part is LIVE, start its BRD cases', () => {
  test('OPS-S01 No Operations menu yet', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page.getByText('Reservation', { exact: true }).first()).toBeVisible({ timeout: 60_000 });
    await expect(page.getByText('Operations', { exact: true })).toHaveCount(0);
  });
  test('OPS-S02 No assignment / run-sheet / allowance / equipment / bulk-close endpoints yet', async ({ request }) => {
    const sw = await (await request.get(`${API_URL}/swagger/v1/swagger.json`, { timeout: 100_000 })).json();
    expect(Object.keys(sw.paths).filter(p => /run-?sheet|operations|resource-?assign|assignment|allowance|equipment|handover|bulk-(close|reprice)|reservations?\/upload/i.test(p))).toEqual([]);
  });
  test('OPS-S03 No contact / working-hour / expiry fields in the catalog yet (RS-01, RS-06)', async ({ request }) => {
    const all = list(await get(request, '/core/resource/fields'));
    expect(all.filter(f => /mobile|whatsapp|^email|working hours|base city|layover|serial|warranty/i.test(f.label) || 'isExpiryDate' in f).map(f => f.label)).toEqual([]);
  });
  test('OPS-S04 No resource templates yet (RA-52)', async ({ request }) => {
    const t = JSON.stringify(await get(request, '/core/message-templates/catalog')) + JSON.stringify(await get(request, '/core/document-templates/catalog'));
    expect(t.match(/duty sheet|resource (job|release|details)|allowance statement|driver|vehicle/gi) ?? []).toEqual([]);
  });
});
