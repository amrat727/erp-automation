import fs from 'fs';
import { test, expect, rows } from '../_helpers/api-fixtures';
import { WRITES_ON } from '../_helpers/dmc-writes';
import { DMC } from '../_helpers/dmc-data';

/*
 * Operations module API validation on DMC - plan reports/Operations/api-23dec/api-scenarios.md ("OK Operations", 23 Dec 2026).
 *
 *   The screens are tested by another session; this file is the API side. To keep apart:
 *   - every record this file creates has "(API)" in its name; it never touches driver 76, vehicle 77, mapping 17, reservation 000691
 *     (screens session) or any real DMC booking / person / vehicle.
 *   - NOT approved: Notify (real messages), allowance Post (live accounts), staff advances / payments. Only their refusals are checked.
 *   - company messaging account: read only (never save / delete / test).
 *   A test that finds a product bug FAILS on purpose; the Jira key is in the title once raised.
 *
 *   Run:  $env:ALLOW_DMC_WRITES='1'; npx playwright test tests/api/operations --project=api --workers=1
 *   One group:  add  -g "A\."  (setup S always runs first; it reuses the records by name)
 */

// tests run in file order with --workers=1; later tests read the ids that S. and earlier tests saved in state.json
test.skip(!WRITES_ON, 'Operations validation writes on DMC: set ALLOW_DMC_WRITES=1');

const STATE_FILE = 'reports/Operations/api-23dec/state.json';
const TAG = '(API)';
const AGENT = 'Arabian Gulf Holidays LLC';
const DUBAI = 61;
const P = { sedanTransfer: 95, cityTour: 110 };          // Desert Falcon DXB -> Dubai hotel private sedan; Arabian Dunes Dubai City Tour half day
const KIND = { hotel: 2, activity: 3, transfer: 4, other: 5 };
const RATE = { perDay: 1, perTrip: 2, perHour: 3, nightHalt: 4, outstation: 5 };
const T = { driver: 51, guide: 52, vehicle: 55 };
const F = { address: 8, cityOperates: 18, regDate: 13, mobile: 20, email: 22, languages: 5, licenceType: 2, licenceNo: 3, licenceValid: 4, operatingDays: 6, from: 23, to: 24, baseCity: 25, dob: 1,
  category: 9, make: 10, model: 11, regNo: 12, capacity: 14, insurance: 15, permit: 16 };
const CITY_DXB = '[{"cityId":61,"passNo":null,"passExpiry":null}]';
const TODAY = new Date().toISOString().slice(0, 10);
const ARR = '2027-01-26';

type State = Record<string, any>;
const S: State = fs.existsSync(STATE_FILE) ? JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) : {};
const save = () => { fs.mkdirSync('reports/Operations/api-23dec', { recursive: true }); fs.writeFileSync(STATE_FILE, JSON.stringify(S, null, 1)); };
const findings: string[] = [];
const note = (s: string) => { findings.push(s); console.log('  FINDING:', s); };

async function json(r: any) { const t = await r.text(); try { return JSON.parse(t); } catch { return t; } }
const short = (j: any) => (typeof j === 'string' ? j : JSON.stringify(j)).slice(0, 400);
const idOf = (j: any) => (typeof j === 'number' ? j : j?.id ?? j?.sheet?.id ?? j?.data?.id ?? j?.resourceId);
const fv = (id: number, v: Partial<{ valueText: string; valueNumber: number; valueDate: string; valueBoolean: boolean; valueJson: string }>) =>
  ({ resourceFieldDefinitionId: id, valueText: null, valueNumber: null, valueDate: null, valueBoolean: null, valueJson: null, ...v });
const call = async (api: any, m: string, p: string, data?: any) => { const r = await api.raw(m, p, data === undefined ? {} : { data }); return { s: r.status(), j: await json(r) }; };
/** every bad request must be refused with 400/404/409/422 - never saved (2xx) and never a crash (5xx) */
const refused = (s: number) => s >= 400 && s < 500;

// ───────────────────────── people, vehicles, bookings of our own ─────────────────────────
const PEOPLE = {
  driver: { name: `Yousef Haddad ${TAG}`, resourceTypeId: T.driver, fieldValues: [fv(F.mobile, { valueText: '+971 50 418 2276' }), fv(F.address, { valueText: 'Al Nahda 1, Dubai, UAE' }), fv(F.cityOperates, { valueJson: CITY_DXB }),
    fv(F.licenceType, { valueText: 'LMV' }), fv(F.licenceNo, { valueText: '4417285' }), fv(F.licenceValid, { valueDate: '2029-08-31T00:00:00Z' }),
    fv(F.operatingDays, { valueJson: '["MON","TUE","WED","THU","SAT","SUN"]' }), fv(F.from, { valueText: '06:00' }), fv(F.to, { valueText: '22:00' }),
    fv(F.dob, { valueDate: '1987-03-12T00:00:00Z' })] },
  driver2: { name: `Sameer Kapoor ${TAG}`, resourceTypeId: T.driver, fieldValues: [fv(F.mobile, { valueText: '+971 55 730 1184' }), fv(F.address, { valueText: 'Al Barsha 1, Dubai, UAE' }), fv(F.cityOperates, { valueJson: CITY_DXB }),
    fv(F.licenceType, { valueText: 'LMV' }), fv(F.licenceNo, { valueText: '5120944' }), fv(F.licenceValid, { valueDate: '2028-04-30T00:00:00Z' }),
    fv(F.operatingDays, { valueJson: '["MON","TUE","WED","THU","FRI"]' }), fv(F.from, { valueText: '08:00' }), fv(F.to, { valueText: '18:00' }),
    fv(F.dob, { valueDate: '1990-11-02T00:00:00Z' })] },
  guide: { name: `Mariam Saleh ${TAG}`, resourceTypeId: T.guide, fieldValues: [fv(F.mobile, { valueText: '+971 52 664 0913' }), fv(F.address, { valueText: 'Jumeirah Village Circle, Dubai, UAE' }), fv(F.cityOperates, { valueJson: CITY_DXB }), fv(F.languages, { valueJson: '["300","299","303"]' }),
    fv(F.operatingDays, { valueJson: '["MON","TUE","WED","THU","FRI","SAT","SUN"]' }), fv(F.from, { valueText: '07:00' }), fv(F.to, { valueText: '21:00' }),
    fv(F.dob, { valueDate: '1992-06-25T00:00:00Z' })] },
  sedan: { name: `Toyota Camry ${TAG} - Dubai Q 40518`, resourceTypeId: T.vehicle, fieldValues: [fv(F.category, { valueText: '1' }), fv(F.make, { valueText: 'Toyota' }),
    fv(F.model, { valueText: 'Camry 2024' }), fv(F.regNo, { valueText: 'Dubai Q 40518' }), fv(F.regDate, { valueDate: '2024-02-14T00:00:00Z' }), fv(F.cityOperates, { valueJson: CITY_DXB }), fv(F.capacity, { valueNumber: 4 }),
    fv(F.insurance, { valueDate: '2027-11-30T00:00:00Z' }), fv(F.permit, { valueDate: '2027-10-31T00:00:00Z' })] },
  van: { name: `Toyota HiAce ${TAG} - Dubai Q 40733`, resourceTypeId: T.vehicle, fieldValues: [fv(F.category, { valueText: '3' }), fv(F.make, { valueText: 'Toyota' }),
    fv(F.model, { valueText: 'HiAce 2022' }), fv(F.regNo, { valueText: 'Dubai Q 40733' }), fv(F.regDate, { valueDate: '2022-05-09T00:00:00Z' }), fv(F.cityOperates, { valueJson: CITY_DXB }), fv(F.capacity, { valueNumber: 13 }),
    fv(F.insurance, { valueDate: '2027-01-20T00:00:00Z' }), fv(F.permit, { valueDate: '2027-09-30T00:00:00Z' })] },   // insurance ends BEFORE the 26 Jan jobs
};
const BOOKINGS = {
  r1: { name: 'Lindqvist family - Dubai, 26-28 Jan 2027', lead: 'Erik Lindqvist', adults: 3, flight: 'SK 7521 / EK 158 ARN-DXB, lands 13:40 T3' },
  r2: { name: 'Tanaka couple - Dubai, 26-29 Jan 2027', lead: 'Hiroshi Tanaka', adults: 2, flight: 'EK 319 NRT-DXB, lands 04:25 T3' },
};

test.describe('S. Setup of our own (API) records', () => {
  test('S1 people and vehicles (find by name or create)', async ({ api }) => {
    const all = rows(await (await api.get('/core/resource?pageSize=500')).json());
    S.res = S.res || {};
    for (const [k, body] of Object.entries(PEOPLE)) {
      const have = all.find((x: any) => x.name === body.name);
      if (have) { S.res[k] = have.id; if (!have.isActive) await api.raw('PUT', `/core/resource/${have.id}`, { data: { ...body, isActive: true } }); continue; }
      const { s, j } = await call(api, 'POST', '/core/resource', { ...body, supplierId: null, isActive: true });
      expect(s, `${k}: ${short(j)}`).toBeLessThan(300);
      S.res[k] = idOf(j) ?? rows(await (await api.get('/core/resource?pageSize=500')).json()).find((x: any) => x.name === body.name)?.id;
      expect(S.res[k], `${k} id`).toBeTruthy();
    }
    save();
  });
  test('S2 driver -> sedan mapping (primary)', async ({ api }) => {
    const maps = rows(await (await api.get('/core/resource/mappings')).json());
    const have = maps.find((m: any) => m.sourceResourceId === S.res.driver && m.targetResourceId === S.res.sedan);
    if (have) { S.mapping = have.id; save(); return; }
    const { s, j } = await call(api, 'POST', '/core/resource/mappings', { sourceResourceId: S.res.driver, targetResourceId: S.res.sedan, isPrimary: true, isActive: true });
    expect(s, short(j)).toBeLessThan(300); S.mapping = idOf(j); save();
  });
  test('S3 two realistic bookings: airport transfer + city tour each, lines Confirmed', async ({ api }) => {
    test.setTimeout(240_000);
    const ag = rows(await (await api.get('/agent/agents?page=1&pageSize=1000')).json()).find((x: any) => x.agentName === AGENT);
    expect(ag, AGENT).toBeTruthy();
    S.bk = S.bk || {};
    for (const [k, b] of Object.entries(BOOKINGS)) {
      if (S.bk[k]?.rid) continue;
      const r = await call(api, 'POST', '/reservations', { arrivalDate: ARR, departureDate: k === 'r1' ? '2027-01-28' : '2027-01-29', agentId: ag.agentId ?? ag.id, currencyId: DMC.currency.AED,
        name: b.name, exchangeTypeId: DMC.exchangeTypeId, isGroupBooking: false, itinerarySource: 1, reservationFor: b.lead,
        configurations: [{ id: 0, groupIndex: 1, adult: b.adults, child: 0, infant: 0, travelers: [] }], isActive: true });
      expect(r.s, short(r.j)).toBeLessThan(300);
      const rid = idOf(r.j); S.bk[k] = { rid }; save();
      const pax = { adults: b.adults, children: 0, teens: 0, infants: 0, extraBeds: 0 };
      const t = await call(api, 'POST', `/reservations/${rid}/itinerary/contracted`, { supplierProductId: P.sedanTransfer, serviceDate: ARR, quantity: 1, pax,
        details: `DXB arrival ${b.flight} -> Hilton Dubai The Walk, JBR`, notes: 'Meet at Terminal 3 arrivals with name board' });
      expect(t.s, 'transfer ' + short(t.j)).toBeLessThan(300);
      const c = await call(api, 'POST', `/reservations/${rid}/itinerary/contracted`, { supplierProductId: P.cityTour, serviceDate: '2027-01-27', pax,
        details: 'Dubai City Tour - Half Day, morning departure', notes: 'Pick-up from Hilton Dubai The Walk lobby' });
      expect(c.s, 'tour ' + short(c.j)).toBeLessThan(300);
    }
    for (const [k, b] of Object.entries(BOOKINGS)) {
      const rid = S.bk[k].rid;
      const lines = rows(await (await api.get(`/reservations/${rid}/itinerary`)).json());
      S.bk[k].ref = String(rid).padStart(6, '0');
      for (const l of lines) {
        if (l.kind === KIND.transfer) S.bk[k].transfer = l.id; if (l.kind === KIND.activity) S.bk[k].tour = l.id;
        if (l.status?.id !== DMC.status.Confirmed && l.status?.id !== DMC.status.Cancelled)
          await api.raw('PUT', `/reservations/${rid}/itinerary/${l.id}/status`, { data: { statusId: DMC.status.Confirmed, confirmationCode: (l.kind === KIND.transfer ? 'DFC-' : 'ADT-') + `2701${rid}` } });
      }
      expect(S.bk[k].transfer && S.bk[k].tour, `${b.name} lines ${short(lines.map((l: any) => l.kind))}`).toBeTruthy();
    }
    save();
  });
  test('S4 own people type "Airport Chauffeur (API)" (allowance per day) + chauffeur Omar Farouk (API)', async ({ api }) => {
    // allowance rates need an allowance basis on the type; DMC's own Driver/Guide types are NOT changed
    const name = `Airport Chauffeur ${TAG}`;
    let t = (await list(api, '/core/resource/types?pageSize=200')).find((x: any) => x.name === name);
    if (!t) { const r = await call(api, 'POST', '/core/resource/types', { name, description: 'Airport meet-and-greet chauffeurs (allowance per day)', resourceClass: 1, usedOnServices: true, runSheetOrder: 90, allowanceBasis: 1, isActive: true });
      expect(r.s, short(r.j)).toBeLessThan(300); t = (await list(api, '/core/resource/types?pageSize=200')).find((x: any) => x.name === name); }
    expect(t?.allowanceBasis, short(t)).toBe(1); S.chType = t.id;
    const pName = `Omar Farouk ${TAG}`;
    let p = (await list(api, '/core/resource?pageSize=500')).find((x: any) => x.name === pName);
    if (!p) { const r = await call(api, 'POST', '/core/resource', { name: pName, resourceTypeId: t.id, supplierId: null, isActive: true, fieldValues: [] });
      expect(r.s, short(r.j)).toBeLessThan(300); p = (await list(api, '/core/resource?pageSize=500')).find((x: any) => x.name === pName); }
    S.res.chauffeur = p.id; save();
  });
});

/** send each bad body; returns the ones NOT refused (2xx saved = bug, 5xx = bug). undo() switches off anything wrongly saved. */
/** bulk tools answer 200 with a per-row outcome: "nothing done" counts as refused */
const nothingDone = (j: any) => j && typeof j === 'object' && !Array.isArray(j) && (j.saved === 0 || j.done === 0 || j.repriced === 0 || (j.created === false && ((j.fileErrors?.length ?? 0) > 0 || (j.failed ?? 0) > 0)));
async function badCases(api: any, cases: [string, string, string, any][], undo?: (j: any, label: string) => Promise<void>) {
  const wrong: string[] = [];
  for (const [label, m, p, body] of cases) {
    const { s, j } = await call(api, m, p, body);
    if (!refused(s) && !(s < 300 && nothingDone(j))) { wrong.push(`${label} -> HTTP ${s} ${short(j).slice(0, 150)}`); if (s < 300 && undo) await undo(j, label); }
  }
  return wrong;
}
const list = async (api: any, p: string) => rows(await (await api.get(p)).json());
const LONG = 'Executive Airport Transfer Fleet for VIP and Corporate Guests across Dubai Abu Dhabi Sharjah Ras Al Khaimah Fujairah and Al Ain - 2027 season (API)';

// ───────────────────────── A. setup records ─────────────────────────
test.describe('A. Setup records', () => {
  const VC = '/core/resource/vehicle-categories';
  test('A1 vehicle category: add, edit, switch off (gone from "active", back with includeId), switch on', async ({ api }) => {
    let c = (await list(api, VC)).find((x: any) => x.code === 'EXVAN-API');
    if (!c) { const r = await call(api, 'POST', VC, { code: 'EXVAN-API', name: `Executive Van ${TAG}`, isActive: true }); expect(r.s, short(r.j)).toBeLessThan(300); c = (await list(api, VC)).find((x: any) => x.code === 'EXVAN-API'); }
    expect(c, 'new category listed').toBeTruthy(); S.vcat = c.id; save();
    const e = await call(api, 'PUT', `${VC}/${c.id}`, { code: 'EXVAN-API', name: `Executive Van 7 seats ${TAG}`, isActive: true }); expect(e.s, short(e.j)).toBeLessThan(300);
    expect((await list(api, VC)).find((x: any) => x.id === c.id)?.name).toBe(`Executive Van 7 seats ${TAG}`);
    const off = await call(api, 'PUT', `${VC}/${c.id}/active`, { isActive: false }); expect(off.s, short(off.j)).toBeLessThan(300);
    expect((await list(api, `${VC}/active`)).some((x: any) => x.id === c.id), 'switched-off category still offered for new vehicles').toBe(false);
    expect((await list(api, `${VC}/active?includeId=${c.id}`)).some((x: any) => x.id === c.id), 'includeId keeps it for a vehicle that already has it').toBe(true);
    const on = await call(api, 'PUT', `${VC}/${c.id}/active`, { isActive: true }); expect(on.s, short(on.j)).toBeLessThan(300);
    expect((await list(api, `${VC}/active`)).some((x: any) => x.id === c.id)).toBe(true);
  });
  test('A2 vehicle category: bad input is refused', async ({ api }) => {
    const before = new Set((await list(api, VC)).map((x: any) => x.id));
    const undo = async () => { for (const x of await list(api, VC)) if (!before.has(x.id)) { await api.raw('PUT', `${VC}/${x.id}/active`, { data: { isActive: false } }); before.add(x.id); } };
    const wrong = await badCases(api, [
      ['empty code', 'POST', VC, { code: '', name: `Limousine ${TAG}`, isActive: true }],
      ['spaces-only code', 'POST', VC, { code: '   ', name: `Limousine ${TAG}`, isActive: true }],
      ['empty name', 'POST', VC, { code: 'LIMO-API', name: '', isActive: true }],
      ['no body fields', 'POST', VC, {}],
      ['duplicate code (same)', 'POST', VC, { code: 'EXVAN-API', name: `Executive Van copy ${TAG}`, isActive: true }],
      ['duplicate code (lower case)', 'POST', VC, { code: 'exvan-api', name: `Executive Van copy ${TAG}`, isActive: true }],
      ['duplicate code (spaces around)', 'POST', VC, { code: ' EXVAN-API ', name: `Executive Van copy ${TAG}`, isActive: true }],
      ['duplicate of the real "SEDAN"', 'POST', VC, { code: 'SEDAN', name: `Saloon ${TAG}`, isActive: true }],
      ['duplicate name "Sedan"', 'POST', VC, { code: 'SED2-API', name: 'Sedan', isActive: true }],
      ['name 151+ characters', 'POST', VC, { code: 'LONG-API', name: LONG, isActive: true }],
      ['code 60 characters', 'POST', VC, { code: 'EXECUTIVE-VAN-FOR-VIP-AND-CORPORATE-GUESTS-ACROSS-THE-UAE-API', name: `Long code ${TAG}`, isActive: true }],
      ['edit: empty name', 'PUT', `${VC}/${S.vcat}`, { code: 'EXVAN-API', name: '', isActive: true }],
      ['edit: code of the real "SUV"', 'PUT', `${VC}/${S.vcat}`, { code: 'SUV', name: `Executive Van 7 seats ${TAG}`, isActive: true }],
      ['edit unknown id', 'PUT', `${VC}/999999999`, { code: 'NOPE-API', name: `Nope ${TAG}`, isActive: true }],
    ], undo);
    await undo();
    // restore our own in case an edit wrongly went through
    await api.raw('PUT', `${VC}/${S.vcat}`, { data: { code: 'EXVAN-API', name: `Executive Van 7 seats ${TAG}`, isActive: true } });
    expect(wrong, wrong.join('\n')).toEqual([]);
  });
  test('A3 PAPI-194: vehicle category in use: counts the vehicle; switched off, the vehicle keeps it (own van only)', async ({ api }) => {
    // by design (includeId on /active): a switched-off category stays on the vehicles that already have it
    const van = (await list(api, '/core/resource?pageSize=500')).find((x: any) => x.id === S.res.van);
    const body = (cat: string) => ({ name: van.name, resourceTypeId: T.vehicle, supplierId: null, isActive: true,
      fieldValues: PEOPLE.van.fieldValues.map(f => f.resourceFieldDefinitionId === F.category ? { ...f, valueText: cat } : f) });
    const vanCat = async () => (await (await api.get(`/core/resource/${S.res.van}`)).json()).fieldValues?.find((v: any) => v.resourceFieldDefinitionId === F.category)?.valueText;
    try {
      const put = await call(api, 'PUT', `/core/resource/${S.res.van}`, body(String(S.vcat))); expect(put.s, short(put.j)).toBeLessThan(300);
      expect((await list(api, VC)).find((x: any) => x.id === S.vcat)?.vehicleCount, 'vehicle count of the category').toBe(1);
      expect((await call(api, 'PUT', `${VC}/${S.vcat}/active`, { isActive: false })).s).toBeLessThan(300);
      expect(await vanCat(), 'van keeps the switched-off category').toBe(String(S.vcat));
      const again = await call(api, 'PUT', `/core/resource/${S.res.van}`, body(String(S.vcat)));
      expect(again.s, `re-saving a vehicle that already has a switched-off category: ${short(again.j)}`).toBeLessThan(300);
      const other = (await list(api, '/core/resource?pageSize=500')).find((x: any) => x.id === S.res.sedan);
      const moveSedan = await call(api, 'PUT', `/core/resource/${S.res.sedan}`, { name: other.name, resourceTypeId: T.vehicle, supplierId: null, isActive: true,
        fieldValues: PEOPLE.sedan.fieldValues.map(f => f.resourceFieldDefinitionId === F.category ? { ...f, valueText: String(S.vcat) } : f) });
      if (moveSedan.s < 300) await api.raw('PUT', `/core/resource/${S.res.sedan}`, { data: { ...PEOPLE.sedan, supplierId: null, isActive: true } });
      expect(refused(moveSedan.s), `another vehicle can be given a switched-off category: HTTP ${moveSedan.s}`).toBe(true);
    } finally {
      await api.raw('PUT', `${VC}/${S.vcat}/active`, { data: { isActive: true } });
      await api.raw('PUT', `/core/resource/${S.res.van}`, { data: body('3') });          // back to "Van"
    }
  });

  const TM = '/core/resource/teams';
  test('A4 resource team: add with members, edit members, switch off/on', async ({ api }) => {
    let t = (await list(api, TM)).find((x: any) => x.name === `Marina Transfers Team ${TAG}`);
    if (!t) { const r = await call(api, 'POST', TM, { name: `Marina Transfers Team ${TAG}`, description: 'JBR and Marina hotel transfers', memberIds: [S.res.driver, S.res.guide], isActive: true }); expect(r.s, short(r.j)).toBeLessThan(300); t = (await list(api, TM)).find((x: any) => x.name === `Marina Transfers Team ${TAG}`); }
    expect(t, 'team listed').toBeTruthy(); S.team = t.id; save();
    console.log('  team', short(t));
    const e = await call(api, 'PUT', `${TM}/${t.id}`, { name: `Marina Transfers Team ${TAG}`, description: 'JBR and Marina hotel transfers - 2 drivers + guide', memberIds: [S.res.driver, S.res.driver2, S.res.guide], isActive: true });
    expect(e.s, short(e.j)).toBeLessThan(300);
    const t2 = (await list(api, TM)).find((x: any) => x.id === t.id);
    const ids = (t2.members ?? t2.memberIds ?? []).map((m: any) => m.id ?? m.resourceId ?? m);
    expect(ids.sort(), short(t2)).toEqual([S.res.driver, S.res.driver2, S.res.guide].sort());
    expect((await call(api, 'PUT', `${TM}/${t.id}/active`, { isActive: false })).s).toBeLessThan(300);
    expect((await list(api, TM)).find((x: any) => x.id === t.id)?.isActive).toBe(false);
    expect((await call(api, 'PUT', `${TM}/${t.id}/active`, { isActive: true })).s).toBeLessThan(300);
  });
  test('A5 resource team: bad input is refused', async ({ api }) => {
    const before = new Set((await list(api, TM)).map((x: any) => x.id));
    const undo = async () => { for (const x of await list(api, TM)) if (!before.has(x.id)) { await api.raw('PUT', `${TM}/${x.id}/active`, { data: { isActive: false } }); before.add(x.id); } };
    const inactiveDriver = (await list(api, '/core/resource?pageSize=500')).find((x: any) => !x.isActive && x.resourceTypeId === T.driver)?.id;
    const wrong = await badCases(api, [
      ['empty name', 'POST', TM, { name: '', memberIds: [S.res.driver], isActive: true }],
      ['spaces-only name', 'POST', TM, { name: '    ', memberIds: [S.res.driver], isActive: true }],
      ['duplicate name', 'POST', TM, { name: `Marina Transfers Team ${TAG}`, memberIds: [S.res.driver], isActive: true }],
      ['duplicate name in lower case', 'POST', TM, { name: `marina transfers team ${TAG.toLowerCase()}`, memberIds: [S.res.driver], isActive: true }],
      ['member that does not exist', 'POST', TM, { name: `Deira Pick-up Team ${TAG}`, memberIds: [999999999], isActive: true }],
      ['inactive member', 'POST', TM, { name: `Deira Pick-up Team ${TAG}`, memberIds: [inactiveDriver], isActive: true }],
      ['same member twice', 'POST', TM, { name: `Deira Pick-up Team ${TAG}`, memberIds: [S.res.driver, S.res.driver], isActive: true }],
      ['name 151+ characters', 'POST', TM, { name: LONG, memberIds: [S.res.driver], isActive: true }],
      ['edit unknown team', 'PUT', `${TM}/999999999`, { name: `Nope ${TAG}`, memberIds: [S.res.driver], isActive: true }],
    ], undo);
    await undo();
    expect(wrong, wrong.join('\n')).toEqual([]);
  });

  const RU = '/system/assignment-rules';
  const rule = (over: object = {}) => ({ name: `Airport transfer - Dubai 1-4 pax ${TAG}`, kind: KIND.transfer, productTypeId: null, supplierProductId: P.sedanTransfer, cityIds: [DUBAI],
    paxFrom: 1, paxTo: 4, bookingType: 1, defaultDurationMinutes: 90, priority: 10, isActive: true,
    requirements: [{ resourceTypeId: T.driver, minQuantity: 1, isRequired: true }, { resourceTypeId: T.vehicle, minQuantity: 1, isRequired: true }], ...over });
  test('A6 assignment rule: add, edit, and "test" finds it for our transfer (PAPI-189)', async ({ api }) => {
    let r = (await list(api, RU)).find((x: any) => x.name === rule().name);
    if (!r) { const c = await call(api, 'POST', RU, rule()); expect(c.s, short(c.j)).toBeLessThan(300); r = (await list(api, RU)).find((x: any) => x.name === rule().name); }
    expect(r, 'rule listed').toBeTruthy(); S.rule = r.id; save();
    console.log('  rule', short(r));
    const e = await call(api, 'PUT', `${RU}/${r.id}`, rule({ defaultDurationMinutes: 75 })); expect(e.s, short(e.j)).toBeLessThan(300);
    expect((await list(api, RU)).find((x: any) => x.id === r.id)?.defaultDurationMinutes).toBe(75);
    const t = await call(api, 'GET', `${RU}/test?ref=${S.bk.r1.ref}&lineId=${S.bk.r1.transfer}`);
    console.log('  rule test', t.s, short(t.j));
    expect(t.s, `PAPI-189: rule test for our transfer ${S.bk.r1.ref}: ${short(t.j)}`).toBe(200);
    expect(short(t.j)).toContain(String(r.id));
  });
  test('A7 PAPI-195: assignment rule: bad input is refused', async ({ api }) => {
    const before = new Set((await list(api, RU)).map((x: any) => x.id));
    const undo = async () => { for (const x of await list(api, RU)) if (!before.has(x.id)) { await api.raw('PUT', `${RU}/${x.id}/active`, { data: { isActive: false } }); before.add(x.id); } };
    const n = (s: string) => `Airport transfer - ${s} ${TAG}`;
    const wrong = await badCases(api, [
      ['empty name', 'POST', RU, rule({ name: '' })],
      ['duplicate name', 'POST', RU, rule()],
      ['pax from 5 to 2', 'POST', RU, rule({ name: n('5 to 2 pax'), paxFrom: 5, paxTo: 2 })],
      ['pax from -1', 'POST', RU, rule({ name: n('minus pax'), paxFrom: -1 })],
      ['pax to 100000', 'POST', RU, rule({ name: n('huge pax'), paxTo: 100000 })],
      ['priority -5', 'POST', RU, rule({ name: n('negative priority'), priority: -5 })],
      ['duration -30 minutes', 'POST', RU, rule({ name: n('negative duration'), defaultDurationMinutes: -30 })],
      ['duration 0 minutes', 'POST', RU, rule({ name: n('zero duration'), defaultDurationMinutes: 0 })],
      ['city that does not exist', 'POST', RU, rule({ name: n('unknown city'), cityIds: [999999] })],
      ['product that does not exist', 'POST', RU, rule({ name: n('unknown product'), supplierProductId: 999999999 })],
      ['transfer rule on a city tour product', 'POST', RU, rule({ name: n('tour product'), supplierProductId: P.cityTour })],
      ['kind 9 (not in the list)', 'POST', RU, rule({ name: n('kind 9'), kind: 9 })],
      ['booking type 7', 'POST', RU, rule({ name: n('booking type 7'), bookingType: 7 })],
      ['resource type that does not exist', 'POST', RU, rule({ name: n('unknown type'), requirements: [{ resourceTypeId: 99999, minQuantity: 1, isRequired: true }] })],
      ['quantity 0 for a required type', 'POST', RU, rule({ name: n('zero drivers'), requirements: [{ resourceTypeId: T.driver, minQuantity: 0, isRequired: true }] })],
      ['quantity -1', 'POST', RU, rule({ name: n('minus drivers'), requirements: [{ resourceTypeId: T.driver, minQuantity: -1, isRequired: true }] })],
      ['same type twice', 'POST', RU, rule({ name: n('driver twice'), requirements: [{ resourceTypeId: T.driver, minQuantity: 1, isRequired: true }, { resourceTypeId: T.driver, minQuantity: 2, isRequired: true }] })],
      ['switched-off type "Desert Safari Marshal"', 'POST', RU, rule({ name: n('inactive type'), requirements: [{ resourceTypeId: 60, minQuantity: 1, isRequired: true }] })],
      ['edit unknown rule', 'PUT', `${RU}/999999999`, rule({ name: n('unknown') })],
    ], undo);
    await undo();
    expect(wrong, wrong.join('\n')).toEqual([]);
  });

  const AR = '/operations/allowance-rates';
  const rate = (over: object = {}) => ({ code: 'API-DRV-DAY', name: `Chauffeur day allowance, Dubai ${TAG}`, isActive: true, kind: RATE.perDay, amount: 120, resourceTypeIds: [S.chType],
    vehicleCategoryId: null, serviceKind: KIND.transfer, supplierProductId: null, cityId: DUBAI, effectiveFrom: '2027-01-25', effectiveTo: '2027-01-31', ...over });
  test('A8 allowance rates (only 25-31 Jan 2027, so no other sheet is affected): day, trip, night halt', async ({ api }) => {
    S.rates = S.rates || {};
    for (const [k, body] of Object.entries({ day: rate(), outstation: rate({ code: 'API-DRV-OUT', name: `Chauffeur outstation (Abu Dhabi run) ${TAG}`, kind: RATE.outstation, amount: 60, cityId: null }),
      night: rate({ code: 'API-DRV-NIGHT', name: `Chauffeur night halt ${TAG}`, kind: RATE.nightHalt, amount: 80 }) })) {
      let x = (await list(api, AR)).find((r: any) => r.code === body.code);
      if (!x) { const c = await call(api, 'POST', AR, body); expect(c.s, `${k}: ${short(c.j)}`).toBeLessThan(300); x = (await list(api, AR)).find((r: any) => r.code === body.code); }
      expect(x, `${k} listed`).toBeTruthy(); S.rates[k] = x.id;
    }
    save();
    console.log('  rate', short((await list(api, AR)).find((r: any) => r.id === S.rates.day)));
    const e = await call(api, 'PUT', `${AR}/${S.rates.day}`, rate({ amount: 125 })); expect(e.s, short(e.j)).toBeLessThan(300);
    expect((await list(api, AR)).find((r: any) => r.id === S.rates.day)?.amount).toBe(125);
  });
  test('A9 PAPI-196: allowance rates: bad input is refused', async ({ api }) => {
    const before = new Set((await list(api, AR)).map((x: any) => x.id));
    const undo = async (j: any) => { for (const x of await list(api, AR)) if (!before.has(x.id)) { await api.raw('PUT', `${AR}/${x.id}`, { data: { ...rate({ code: x.code, name: x.name, amount: Math.max(1, Number(x.amount) || 1) }), isActive: false } }); before.add(x.id); } };
    const c = (s: string) => `API-BAD-${s}`;
    const wrong = await badCases(api, [
      ['per-trip rate on a per-day type', 'POST', AR, rate({ code: c('TRIP'), kind: RATE.perTrip, amount: 45 })],
      ['negative amount', 'POST', AR, rate({ code: c('NEG'), amount: -50 })],
      ['zero amount', 'POST', AR, rate({ code: c('ZERO'), amount: 0 })],
      ['amount 1,000,000', 'POST', AR, rate({ code: c('HUGE'), amount: 1000000 })],
      ['from after to', 'POST', AR, rate({ code: c('DATES'), effectiveFrom: '2027-01-31', effectiveTo: '2027-01-25' })],
      ['duplicate code', 'POST', AR, rate({ name: `Copy ${TAG}` })],
      ['same rate for the same period (overlap)', 'POST', AR, rate({ code: c('OVERLAP'), name: `Driver day allowance again ${TAG}` })],
      ['empty name', 'POST', AR, rate({ code: c('NONAME'), name: '' })],
      ['no resource type', 'POST', AR, rate({ code: c('NOTYPE'), resourceTypeIds: [] })],
      ['resource type that does not exist', 'POST', AR, rate({ code: c('UNKTYPE'), resourceTypeIds: [99999] })],
      ['allowance for a vehicle (asset type)', 'POST', AR, rate({ code: c('ASSET'), resourceTypeIds: [T.vehicle] })],
      ['type without allowance basis (DMC Driver)', 'POST', AR, rate({ code: c('NOBASIS'), resourceTypeIds: [T.driver] })],
      ['kind 9', 'POST', AR, rate({ code: c('KIND9'), kind: 9 })],
      ['city that does not exist', 'POST', AR, rate({ code: c('CITY'), cityId: 999999 })],
      ['vehicle category that does not exist', 'POST', AR, rate({ code: c('VCAT'), vehicleCategoryId: 99999 })],
      ['edit unknown rate', 'PUT', `${AR}/999999999`, rate({ code: c('UNK') })],
    ], undo);
    await undo(null);
    expect(wrong, wrong.join('\n')).toEqual([]);
  });

  test('A10 operations settings: save the same values back (no channel switched on)', async ({ api }) => {
    const g = await (await api.get('/operations/settings')).json();
    const s = g.settings; console.log('  settings', short(g));
    expect(JSON.stringify(g), 'no secret values in settings').not.toMatch(/password|secret|token|authToken/i);
    const p = await call(api, 'PUT', '/operations/settings', { emailEnabled: s.emailEnabled, whatsAppEnabled: s.whatsAppEnabled, smsEnabled: s.smsEnabled, includeLeadMobile: s.includeLeadMobile });
    expect(p.s, short(p.j)).toBeLessThan(300);
    const g2 = (await (await api.get('/operations/settings')).json()).settings;
    expect({ ...g2, updatedAt: null }).toEqual({ ...s, updatedAt: null });
    const bad = await call(api, 'PUT', '/operations/settings', { emailEnabled: 'yes' });
    expect(refused(bad.s), `wrong type saved: ${bad.s}`).toBe(true);
    expect((await (await api.get('/operations/settings')).json()).settings.emailEnabled).toBe(s.emailEnabled);
  });
  test('A11 time zones: unique, labels match the offset', async ({ api }) => {
    const z = (await (await api.get('/core/time-zones')).json()).zones;
    expect(z.length).toBeGreaterThan(100);
    const ids = z.map((x: any) => x.id); expect(new Set(ids).size, 'duplicate zone ids').toBe(ids.length);
    expect(ids).toEqual(expect.arrayContaining(['Asia/Dubai', 'Asia/Kolkata', 'Europe/London', 'Asia/Kathmandu']));
    const lab = (m: number) => m === 0 ? 'GMT' : `GMT${m > 0 ? '+' : '-'}${Math.floor(Math.abs(m) / 60)}${Math.abs(m) % 60 ? ':' + String(Math.abs(m) % 60).padStart(2, '0') : ''}`;
    const bad = z.filter((x: any) => !String(x.label).startsWith(lab(x.offsetMinutes)));
    expect(bad.slice(0, 10).map((x: any) => `${x.id} ${x.label} ${x.offsetMinutes}`), 'label does not match offset').toEqual([]);
    expect(z.find((x: any) => x.id === 'Asia/Dubai')?.offsetMinutes).toBe(240);
  });
});

// ───────────────────────── B. assignments (own bookings 26-27 Jan 2027 only) ─────────────────────────
test.describe('B. Assignments', () => {
  const at = (d: string, hm: string) => `${d}T${hm}:00`;
  const line = async (api: any, id: number) => (await (await api.get(`/operations/assignments/lines/${id}`)).json());
  const row = (o: object) => ({ id: null, personResourceId: null, vehicleResourceId: null, startAt: at(ARR, '14:00'), endAt: at(ARR, '15:30'), adults: 3, children: 0, infants: 0, travelerIds: [], ...o });
  const saveLine = (api: any, id: number, version: number, rows_: any[], overrides: any[] = []) => call(api, 'PUT', `/operations/assignments/lines/${id}`, { assignmentVersion: version, rows: rows_, overrides });
  /** our driver + sedan on the Lindqvist transfer, 26 Jan 14:00-15:30 (overriding a clash with our own Tanaka transfer if needed) */
  async function assignLindqvist(api: any) {
    const L = S.bk.r1.transfer; const v = (await line(api, L)).assignmentVersion;
    const want = [row({ personResourceId: S.res.driver, vehicleResourceId: S.res.sedan })];
    const r = await saveLine(api, L, v, want); console.log('  save', r.s, short(r.j));
    if (r.j?.saved) return;
    const ov = (r.j?.failures ?? []).filter((f: any) => f.canOverride).map((f: any) => ({ rowIndex: f.rowIndex ?? 0, resourceId: f.resourceId, check: f.check, reason: 'Both families on the same EK flight - one car, shared pick-up agreed with both' }));
    const r2 = await saveLine(api, L, v, want, ov); console.log('  save with overrides', r2.s, short(r2.j));
    expect(r2.j?.saved, short(r2.j)).toBe(true);
  }

  test('B0 PAPI-190 (first run only - B1 then sets them by hand): contracted transfer / tour lines carry the product city and supplier (Operations needs them)', async ({ api }) => {
    const items = rows(await (await api.get(`/reservations/${S.bk.r1.rid}/itinerary`)).json());
    const miss = items.filter((x: any) => x.cityId == null || x.supplierId == null)
      .map((x: any) => `line ${x.id} (${x.description}): city ${x.cityId}, supplier ${x.supplierId} - product city ${x.payload?.contracted?.cityId}, supplier ${x.payload?.contracted?.supplierId}`);
    expect(miss, miss.join('\n')).toEqual([]);
  });
  test('B1 set city / supplier / flight for Operations on our lines (PUT itinerary/{id}/operations)', async ({ api }) => {
    for (const [k, b] of Object.entries(BOOKINGS)) {
      const t = await call(api, 'PUT', `/reservations/${S.bk[k].rid}/itinerary/${S.bk[k].transfer}/operations`, { cityId: DUBAI, supplierId: 404, flightDetail: b.flight });
      expect(t.s, short(t.j)).toBeLessThan(300);
      const c = await call(api, 'PUT', `/reservations/${S.bk[k].rid}/itinerary/${S.bk[k].tour}/operations`, { cityId: DUBAI, supplierId: 405, flightDetail: null });
      expect(c.s, short(c.j)).toBeLessThan(300);
    }
    const l = await line(api, S.bk.r1.transfer);
    expect({ city: l.cityId, sup: l.supplierId }).toEqual({ city: DUBAI, sup: 404 });
    const svc = rows(await (await api.get(`/operations/services?ServiceDateFrom=${ARR}&ServiceDateTo=${ARR}&Ref=${S.bk.r1.ref}`)).json());
    expect(svc.find((x: any) => x.lineId === S.bk.r1.transfer)?.flightDetail).toBe(BOOKINGS.r1.flight);
    const wrong = await badCases(api, [
      ['city that does not exist', 'PUT', `/reservations/${S.bk.r1.rid}/itinerary/${S.bk.r1.transfer}/operations`, { cityId: 999999, supplierId: 404 }],
      ['supplier that does not exist', 'PUT', `/reservations/${S.bk.r1.rid}/itinerary/${S.bk.r1.transfer}/operations`, { cityId: DUBAI, supplierId: 999999999 }],
      ['line of ANOTHER reservation under ours', 'PUT', `/reservations/${S.bk.r1.rid}/itinerary/${S.bk.r2.transfer}/operations`, { cityId: DUBAI, supplierId: 404 }],
      ['flight text of 600 characters', 'PUT', `/reservations/${S.bk.r1.rid}/itinerary/${S.bk.r1.transfer}/operations`, { cityId: DUBAI, supplierId: 404, flightDetail: 'EK 158 '.repeat(86) }],
    ]);
    await api.raw('PUT', `/reservations/${S.bk.r1.rid}/itinerary/${S.bk.r1.transfer}/operations`, { data: { cityId: DUBAI, supplierId: 404, flightDetail: BOOKINGS.r1.flight } });
    await api.raw('PUT', `/reservations/${S.bk.r2.rid}/itinerary/${S.bk.r2.transfer}/operations`, { data: { cityId: DUBAI, supplierId: 404, flightDetail: BOOKINGS.r2.flight } });
    expect(wrong, wrong.join('\n')).toEqual([]);
  });
  test('B2 rule "test" once the line has a city (PAPI-189)', async ({ api }) => {
    const t = await call(api, 'GET', `/system/assignment-rules/test?ref=${S.bk.r1.ref}&lineId=${S.bk.r1.transfer}`);
    console.log('  rule test', t.s, short(t.j));
    expect(t.s, `PAPI-189 ${short(t.j)}`).toBe(200);
    const l = await line(api, S.bk.r1.transfer);
    console.log('  line rule', l.ruleId, l.ruleName, 'slots', short(l.slots));
    expect(l.ruleId, 'our Dubai 1-4 pax private transfer rule applies to the 3-adult private sedan transfer').toBe(S.rule);
  });
  test('B3 candidates: our driver offered with its checks; reads answer', async ({ api }) => {
    const L = S.bk.r1.transfer;
    const types = await (await api.get(`/operations/assignments/resource-types?lineId=${L}`)).json();
    expect(types.map((x: any) => x.resourceTypeId)).toEqual(expect.arrayContaining([T.driver, T.vehicle]));
    const c = await (await api.get(`/operations/assignments/candidates?LineId=${L}&ResourceTypeId=${T.driver}&ResourceClass=1&StartAt=${at(ARR, '14:00')}&EndAt=${at(ARR, '15:30')}&Pax=3`)).json();
    const me = c.find((x: any) => x.id === S.res.driver);
    console.log('  candidate', short(me));
    expect(me, 'Yousef Haddad (API) offered').toBeTruthy();
    expect(me.primaryVehicleId, 'primary vehicle from the mapping').toBe(S.res.sedan);
    expect(c.some((x: any) => !x.resourceTypeId || x.resourceTypeId !== T.driver), 'only drivers in a driver search').toBe(false);
    expect(c.some((x: any) => /\(API\)/.test(x.name) && x.id === 78), 'inactive people not offered').toBe(false);
    const v = await (await api.get(`/operations/assignments/candidates?LineId=${L}&ResourceTypeId=${T.vehicle}&ResourceClass=2&StartAt=${at(ARR, '14:00')}&EndAt=${at(ARR, '15:30')}&Pax=3`)).json();
    const van = v.find((x: any) => x.id === S.res.van), sedan = v.find((x: any) => x.id === S.res.sedan);
    console.log('  van', short(van)); console.log('  sedan', short(sedan));
    expect(sedan?.capacity, 'sedan seats').toBe(4);
    expect(van?.checks?.some((k: any) => /insurance|expir|paper/i.test(k.detail)), `van insurance ended 20 Jan, job 26 Jan: ${short(van?.checks)}`).toBe(true);
    const v6 = await (await api.get(`/operations/assignments/candidates?LineId=${L}&ResourceTypeId=${T.vehicle}&ResourceClass=2&StartAt=${at(ARR, '14:00')}&EndAt=${at(ARR, '15:30')}&Pax=6`)).json();
    const s6 = v6.find((x: any) => x.id === S.res.sedan);
    expect(s6?.checks?.some((k: any) => /seat|capacity|pax/i.test(k.detail)), `6 guests in a 4-seat sedan flagged: ${short(s6?.checks)}`).toBe(true);
  });
  test('B4 PAPI-191 (duty sheet): assign driver + sedan to the Lindqvist transfer; line, run-sheet, duty sheet, dashboard agree', async ({ api }) => {
    const L = S.bk.r1.transfer; const l0 = await line(api, L);
    if (l0.rows?.[0]?.startAt !== at(ARR, '14:00') || l0.rows?.length !== 1) await assignLindqvist(api);
    const l = await line(api, L); console.log('  line', short(l));
    expect(l.rows.length).toBe(1);
    if (l0.rows?.[0]?.startAt !== at(ARR, '14:00')) expect(l.assignmentVersion, 'version goes up after a save').toBeGreaterThan(l0.assignmentVersion);
    const svc = rows(await (await api.get(`/operations/services?ServiceDateFrom=${ARR}&ServiceDateTo=${ARR}&Ref=${S.bk.r1.ref}`)).json()).find((x: any) => x.lineId === L);
    console.log('  run-sheet', svc.assignmentStatus, short(svc.resources));
    expect(svc.assignmentStatus, 'run-sheet shows it assigned').not.toBe(0);
    expect(short(svc.resources)).toContain('Yousef Haddad');
    const duty = await call(api, 'GET', `/operations/assignments/resources/${S.res.driver}/duty-sheet?from=2027-01-20&to=2027-02-15`);
    expect(duty.s, short(duty.j)).toBe(200); expect(short(duty.j)).toContain(S.bk.r1.ref);
    const dash = await (await api.get(`/operations/resource-dashboard?From=${ARR}&To=${ARR}`)).json();
    const tile = dash.tiles.find((t: any) => t.resourceTypeId === T.driver); console.log('  dashboard driver tile', short(tile));
    expect(short(dash)).toContain('Yousef Haddad');
  });
  test('B5 same driver at the same time on the Tanaka transfer: refused unless an override reason is given', async ({ api }) => {
    const L = S.bk.r2.transfer; const l0 = await line(api, L);
    if (l0.rows?.length) { console.log('  already assigned', short(l0.rows)); return; }
    const r = await saveLine(api, L, l0.assignmentVersion, [row({ personResourceId: S.res.driver, vehicleResourceId: S.res.sedan, startAt: at(ARR, '14:30'), endAt: at(ARR, '16:00'), adults: 2 })]);
    console.log('  clash save', r.s, short(r.j));
    expect((await line(api, L)).rows.length, `double-booked driver saved without a reason: HTTP ${r.s} ${short(r.j)}`).toBe(0);
    const fails = r.j?.failures ?? [];
    expect(fails.some((f: any) => f.resourceId === S.res.driver), 'the clash names our driver').toBe(true);
    // with an empty reason: still refused
    const empty = await saveLine(api, L, l0.assignmentVersion, [row({ personResourceId: S.res.driver, vehicleResourceId: S.res.sedan, startAt: at(ARR, '14:30'), endAt: at(ARR, '16:00'), adults: 2 })],
      fails.map((f: any) => ({ rowIndex: f.rowIndex ?? 0, resourceId: f.resourceId, check: f.check, reason: '  ' })));
    expect((await line(api, L)).rows.length, `override with an empty reason accepted: ${empty.s}`).toBe(0);
    // with a reason: allowed, reason kept
    const ok = await saveLine(api, L, l0.assignmentVersion, [row({ personResourceId: S.res.driver, vehicleResourceId: S.res.sedan, startAt: at(ARR, '14:30'), endAt: at(ARR, '16:00'), adults: 2 })],
      fails.filter((f: any) => f.canOverride !== false).map((f: any) => ({ rowIndex: f.rowIndex ?? 0, resourceId: f.resourceId, check: f.check, reason: 'Both families on the same EK flight - one car, shared pick-up agreed with both' })));
    console.log('  override save', ok.s, short(ok.j));
    const l = await line(api, L); console.log('  line', short(l.rows));
    if (l.rows.length) expect(JSON.stringify(l.rows), 'override reason stored').toContain('same EK flight');
  });
  test('B6 two people saving the same line: the older version is refused', async ({ api }) => {
    const L = S.bk.r2.tour; const l0 = await line(api, L);
    const a = await saveLine(api, L, l0.assignmentVersion, [row({ personResourceId: S.res.guide, startAt: at('2027-01-27', '09:00'), endAt: at('2027-01-27', '13:00'), adults: 2 })]);
    console.log('  first', a.s, short(a.j));
    const b = await saveLine(api, L, l0.assignmentVersion, [row({ personResourceId: S.res.driver2, startAt: at('2027-01-27', '09:00'), endAt: at('2027-01-27', '13:00'), adults: 2 })]);
    console.log('  second (old version)', b.s, short(b.j));
    expect(b.s, `stale assignmentVersion accepted: ${short(b.j)}`).toBe(409);
    const l = await line(api, L); expect(short(l.rows)).toContain(String(S.res.guide));
  });
  test('B7 PAPI-192: apply one template to both tours (guide); refused for a line that does not exist', async ({ api }) => {
    const r = await call(api, 'POST', '/operations/assignments/apply', { lineIds: [S.bk.r1.tour], reservationId: S.bk.r1.rid, rows: [{ personResourceId: S.res.guide, vehicleResourceId: null, remarks: 'Meet in the Hilton The Walk lobby 08:45' }], overrides: [] });
    console.log('  apply', r.s, short(r.j));
    expect(r.s, short(r.j)).toBeLessThan(300);
    expect(short((await line(api, S.bk.r1.tour)).rows)).toContain(String(S.res.guide));
    const wrong = await badCases(api, [
      ['unknown line', 'POST', '/operations/assignments/apply', { lineIds: [999999999], rows: [{ personResourceId: S.res.guide }], overrides: [] }],
      ['no lines', 'POST', '/operations/assignments/apply', { lineIds: [], rows: [{ personResourceId: S.res.guide }], overrides: [] }],
      ['unknown person', 'POST', '/operations/assignments/apply', { lineIds: [S.bk.r2.tour], rows: [{ personResourceId: 999999999 }], overrides: [] }],
      ['vehicle given as a person', 'POST', '/operations/assignments/apply', { lineIds: [S.bk.r2.tour], rows: [{ personResourceId: S.res.sedan }], overrides: [] }],
    ]);
    expect(wrong, wrong.join('\n')).toEqual([]);
  });
  test('B8 PAPI-193 (other day): bad assignment saves are refused, never 500', async ({ api }) => {
    const L = S.bk.r1.transfer; const v = (await line(api, L)).assignmentVersion;
    const inactive = (await list(api, '/core/resource?pageSize=500')).find((x: any) => !x.isActive && x.resourceTypeId === T.driver)?.id;
    const P_ = `/operations/assignments/lines/${L}`;
    const body = (o: object) => ({ assignmentVersion: v, rows: [row({ personResourceId: S.res.driver, vehicleResourceId: S.res.sedan, ...o })], overrides: [] });
    const wrong = await badCases(api, [
      ['person that does not exist', 'PUT', P_, body({ personResourceId: 999999999 })],
      ['vehicle given as the person', 'PUT', P_, body({ personResourceId: S.res.van })],
      ['person given as the vehicle', 'PUT', P_, body({ vehicleResourceId: S.res.driver2 })],
      ['inactive person', 'PUT', P_, body({ personResourceId: inactive })],
      ['end before start', 'PUT', P_, body({ startAt: at(ARR, '16:00'), endAt: at(ARR, '14:00') })],
      ['job on another day than the service', 'PUT', P_, body({ startAt: at('2027-03-15', '10:00'), endAt: at('2027-03-15', '11:00') })],
      ['adults -2', 'PUT', P_, body({ adults: -2 })],
      ['more guests than the booking (30)', 'PUT', P_, body({ adults: 30 })],
      ['traveller id of nobody', 'PUT', P_, body({ travelerIds: [999999999] })],
      ['override reason for a check that did not fail', 'PUT', P_, { assignmentVersion: v, rows: [row({ personResourceId: S.res.driver, vehicleResourceId: S.res.sedan })], overrides: [{ rowIndex: 5, resourceId: 999999999, check: 9, reason: 'x' }] }],
      ['empty body', 'PUT', P_, {}],
      ['line that does not exist', 'PUT', '/operations/assignments/lines/999999999', body({})],
      ['hotel line of a real booking (read-only target)', 'PUT', '/operations/assignments/lines/199', body({})],
    ]);
    const now = await line(api, L); await assignLindqvist(api);          // put our line back (a bad save may have moved it)
    expect(now.rows.length, `our line was changed by a bad save: ${short(now.rows)}`).toBe(1);
    expect(wrong, wrong.join('\n')).toEqual([]);
  });
  test('B9 "reviewed" needs the current version; notify refusals only (no message is sent)', async ({ api }) => {
    const L = S.bk.r1.transfer; const v = (await line(api, L)).assignmentVersion;
    const stale = await call(api, 'POST', `/operations/assignments/lines/${L}/reviewed?version=${v - 1}`);
    expect(refused(stale.s), `reviewed with an old version: ${stale.s} ${short(stale.j)}`).toBe(true);
    const ok = await call(api, 'POST', `/operations/assignments/lines/${L}/reviewed?version=${v}`);
    expect(ok.s, short(ok.j)).toBeLessThan(300);
    // NOT approved to send: only requests that must be refused before anything goes out
    const wrong = await badCases(api, [
      ['notify: empty body', 'POST', '/operations/assignments/notify', {}],
      ['notify: line that does not exist', 'POST', '/operations/assignments/notify', { lineIds: [999999999] }],
      ['notify: resource that does not exist', 'POST', '/operations/assignments/notify', { lineIds: [], resourceId: 999999999, from: ARR, to: ARR }],
    ]);
    expect(wrong, wrong.join('\n')).toEqual([]);
    expect((await (await api.get(`/operations/assignments/lines/${L}/notifications`)).json()).length, 'nothing was sent').toBe(0);
  });
});

// ───────────────────────── C. equipment (own first-aid kits only; Hand Radio 88/89 belong to the screens session) ─────────────────────────
test.describe('C. Equipment', () => {
  const EQ = '/operations/equipment';
  /** one of our kits that nobody holds and whose last movement is more than 4 hours ago (times must follow the history); else a new kit */
  async function freeKit(api: any, avoid: number[] = []): Promise<number> {
    const items = (await (await api.get(EQ)).json()).items;
    for (const id of S.kits ?? []) {
      if (avoid.includes(id)) continue;
      const it = items.find((x: any) => x.id === id); if (!it || it.holder) continue;
      const h = rows(await (await api.get(`${EQ}/${id}/history`)).json());
      const last = Math.max(0, ...h.map((x: any) => Date.parse((x.returnedAt ?? x.issuedAt) + 'Z')));
      if (last < Date.now() - 4 * 3600e3) return id;
    }
    const n = String((S.kits?.length ?? 0) + 1).padStart(2, '0');
    const r = await call(api, 'POST', '/core/resource', { name: `First Aid Kit ${TAG} #${n}`, resourceTypeId: S.kitType, supplierId: null, isActive: true, fieldValues: [] });
    expect(r.s, short(r.j)).toBeLessThan(300);
    const k = (await list(api, '/core/resource?pageSize=500')).find((x: any) => x.name === `First Aid Kit ${TAG} #${n}`);
    S.kits.push(k.id); save(); return k.id;
  }
  test('C1 own equipment type "First Aid Kit (API)" and two kits; listed under Equipment, not as a run-sheet column', async ({ api }) => {
    const name = `First Aid Kit ${TAG}`;
    let t = (await list(api, '/core/resource/types?pageSize=200')).find((x: any) => x.name === name);
    if (!t) { const r = await call(api, 'POST', '/core/resource/types', { name, description: 'Vehicle first-aid kits handed to drivers', resourceClass: 2, usedOnServices: false, runSheetOrder: 0, allowanceBasis: null, isActive: true });
      expect(r.s, short(r.j)).toBeLessThan(300); t = (await list(api, '/core/resource/types?pageSize=200')).find((x: any) => x.name === name); }
    S.kitType = t.id; S.kits = S.kits || [];
    for (const n of ['01', '02']) {
      const kn = `First Aid Kit ${TAG} #${n}`;
      let k = (await list(api, '/core/resource?pageSize=500')).find((x: any) => x.name === kn);
      if (!k) { const r = await call(api, 'POST', '/core/resource', { name: kn, resourceTypeId: t.id, supplierId: null, isActive: true, fieldValues: [] });
        expect(r.s, short(r.j)).toBeLessThan(300); k = (await list(api, '/core/resource?pageSize=500')).find((x: any) => x.name === kn); }
      if (!S.kits.includes(k.id)) S.kits.push(k.id);
    }
    save();
    const eq = await (await api.get(EQ)).json(); console.log('  equipment', short(eq.types));
    expect(eq.types.some((x: any) => x.id === S.kitType), 'kit type listed under Equipment').toBe(true);
    expect(eq.items.filter((x: any) => S.kits.includes(x.id)).length, 'our kits listed').toBeGreaterThanOrEqual(2);
    const cols = (await (await api.get(`/operations/services?ServiceDateFrom=${ARR}&ServiceDateTo=${ARR}`)).json()).resourceColumns;
    expect(cols.some((c: any) => c.resourceTypeId === S.kitType), 'equipment is not a run-sheet column').toBe(false);
    expect((await (await api.get(`/operations/assignments/resource-types?lineId=${S.bk.r1.transfer}`)).json()).some((x: any) => x.resourceTypeId === S.kitType), 'equipment not offered for assignment').toBe(false);
  });
  test('C2 issue kit #01 to our driver, transfer to our guide, return; history and "held by" follow', async ({ api }) => {
    const K = await freeKit(api);
    const item = async () => (await (await api.get(EQ)).json()).items.find((x: any) => x.id === K);
    const t0 = Date.now();
    const iss = await call(api, 'POST', `${EQ}/${K}/issue`, { to: { kind: 1, resourceId: S.res.driver, branchId: null }, at: new Date(t0 - 3 * 3600e3).toISOString(), condition: 'Sealed, all items present' });
    console.log('  issue', iss.s, short(iss.j)); expect(iss.s, short(iss.j)).toBeLessThan(300);
    expect(short((await item()).holder)).toContain('Yousef Haddad');
    expect((await (await api.get(`${EQ}/held-by/${S.res.driver}`)).json()).some((x: any) => x.id === K)).toBe(true);
    const tr = await call(api, 'POST', `${EQ}/${K}/transfer`, { to: { kind: 1, resourceId: S.res.guide, branchId: null }, at: new Date(t0 - 2 * 3600e3).toISOString(), condition: 'Seal broken - 2 plasters used' });
    console.log('  transfer', tr.s, short(tr.j)); expect(tr.s, short(tr.j)).toBeLessThan(300);
    expect((await (await api.get(`${EQ}/held-by/${S.res.driver}`)).json()).some((x: any) => x.id === K), 'driver no longer holds it').toBe(false);
    expect((await (await api.get(`${EQ}/held-by/${S.res.guide}`)).json()).some((x: any) => x.id === K)).toBe(true);
    const rt = await call(api, 'POST', `${EQ}/${K}/return`, { at: new Date(t0 - 3600e3).toISOString(), condition: 'Back in store - refill plasters' });
    expect(rt.s, short(rt.j)).toBeLessThan(300);
    expect((await item()).holder, 'nobody holds it after the return').toBeFalsy();
    const h = await (await api.get(`${EQ}/${K}/history`)).json(); console.log('  history', short(h));
    expect(JSON.stringify(h)).toContain('refill plasters');
    expect(rows(h).length, 'one history entry per holder (driver, guide)').toBeGreaterThanOrEqual(2);
  });
  test('C3 PAPI-197 (future date): equipment bad input is refused', async ({ api }) => {
    const A = await freeKit(api); const B = await freeKit(api, [A]);
    const now = Date.now();
    const out = await call(api, 'POST', `${EQ}/${B}/issue`, { to: { kind: 1, resourceId: S.res.driver2, branchId: null }, at: new Date(now - 60e3).toISOString(), condition: 'Sealed' });
    expect(out.s, 'second kit out to Sameer ' + short(out.j)).toBeLessThan(300);
    const inactive = (await list(api, '/core/resource?pageSize=500')).find((x: any) => !x.isActive && x.resourceClass === 1)?.id;
    const wrong = await badCases(api, [
      ['return a kit nobody holds', 'POST', `${EQ}/${A}/return`, { at: new Date(now).toISOString(), condition: 'x' }],
      ['issue a kit that is already out', 'POST', `${EQ}/${B}/issue`, { to: { kind: 1, resourceId: S.res.guide, branchId: null }, at: new Date(now).toISOString() }],
      ['return before it went out', 'POST', `${EQ}/${B}/return`, { at: new Date(now - 30 * 864e5).toISOString(), condition: 'x' }],
      ['issue dated next year', 'POST', `${EQ}/${A}/issue`, { to: { kind: 1, resourceId: S.res.guide, branchId: null }, at: '2028-01-01T09:00:00Z' }],
      ['issue to an inactive person', 'POST', `${EQ}/${A}/issue`, { to: { kind: 1, resourceId: inactive, branchId: null }, at: new Date(now).toISOString() }],
      ['issue to a person that does not exist', 'POST', `${EQ}/${A}/issue`, { to: { kind: 1, resourceId: 999999999, branchId: null }, at: new Date(now).toISOString() }],
      ['issue to a vehicle', 'POST', `${EQ}/${A}/issue`, { to: { kind: 1, resourceId: S.res.sedan, branchId: null }, at: new Date(now).toISOString() }],
      ['holder kind 9', 'POST', `${EQ}/${A}/issue`, { to: { kind: 9, resourceId: S.res.guide, branchId: null }, at: new Date(now).toISOString() }],
      ['issue a driver (not equipment)', 'POST', `${EQ}/${S.res.driver2}/issue`, { to: { kind: 1, resourceId: S.res.guide, branchId: null }, at: new Date(now).toISOString() }],
      ['transfer a kit nobody holds', 'POST', `${EQ}/${A}/transfer`, { to: { kind: 1, resourceId: S.res.guide, branchId: null }, at: new Date(now).toISOString() }],
      ['transfer to the person who holds it', 'POST', `${EQ}/${B}/transfer`, { to: { kind: 1, resourceId: S.res.driver2, branchId: null }, at: new Date(now).toISOString() }],
      ['empty body', 'POST', `${EQ}/${A}/issue`, {}],
    ], async (_j, label) => { if (/^issue/.test(label)) await call(api, 'POST', `${EQ}/${A}/return`, { at: /next year/.test(label) ? '2028-01-01T10:00:00Z' : new Date().toISOString(), condition: 'Undo of a wrong issue' }); });
    await call(api, 'POST', `${EQ}/${B}/return`, { at: new Date().toISOString(), condition: 'Back in store' });
    expect(wrong, wrong.join('\n')).toEqual([]);
  });
});

// ───────────────────────── D. bulk tools (only our own reservations 000822 / 000823) ─────────────────────────
test.describe('D. Bulk tools', () => {
  const svc = async (api: any, ref: string) => rows(await (await api.get(`/operations/services?ServiceDateFrom=${ARR}&ServiceDateTo=2027-01-27&Ref=${ref}`)).json());
  test('D1 bulk service update on our 4 lines: time, pick-up, drop-off, flight, remarks', async ({ api }) => {
    const lines = [...await svc(api, S.bk.r1.ref), ...await svc(api, S.bk.r2.ref)];
    expect(lines.length).toBe(4);
    const edit = lines.map((l: any) => ({ lineId: l.lineId, reservationVersion: l.reservationVersion, statusId: l.serviceStatusId,
      startTime: l.kind === KIND.transfer ? (l.ref === S.bk.r1.ref ? '14:00:00' : '05:15:00') : '08:45:00',
      pickupPoint: l.kind === KIND.transfer ? 'DXB Terminal 3 arrivals, exit 7' : 'Hilton Dubai The Walk, JBR - main lobby',
      dropoffPoint: 'Hilton Dubai The Walk, JBR',
      flightDetail: l.kind === KIND.transfer ? l.flightDetail : null, confirmationCode: l.confirmationCode, remarks: 'Child seat not needed <b>VIP</b>' }));
    const r = await call(api, 'POST', '/operations/bulk/service-update', edit); console.log('  update', r.s, short(r.j));
    expect(r.s, short(r.j)).toBeLessThan(300);
    const after = [...await svc(api, S.bk.r1.ref), ...await svc(api, S.bk.r2.ref)];
    const t1 = after.find((x: any) => x.lineId === S.bk.r1.transfer);
    expect({ t: t1.startTime, p: t1.pickupPoint, d: t1.dropoffPoint }).toEqual({ t: '14:00:00', p: 'DXB Terminal 3 arrivals, exit 7', d: 'Hilton Dubai The Walk, JBR' });
    expect(t1.remarks, 'HTML kept as plain text').toBe('Child seat not needed <b>VIP</b>');
    const runs = await (await api.get('/operations/bulk/history/runs')).json(); console.log('  runs', short(runs));
    expect(runs.total, 'the run is in Past runs').toBeGreaterThan(0);
  });
  test('D2 bulk service update refuses a stale version, unknown line, unknown status', async ({ api }) => {
    const cur = async () => (await svc(api, S.bk.r1.ref)).find((x: any) => x.lineId === S.bk.r1.tour);
    const l = await cur();
    const one = (base: any, o: object) => [{ lineId: base.lineId, reservationVersion: base.reservationVersion, statusId: base.serviceStatusId, startTime: '08:45:00', pickupPoint: base.pickupPoint, dropoffPoint: base.dropoffPoint, flightDetail: null, confirmationCode: base.confirmationCode, remarks: base.remarks, ...o }];
    expect((await call(api, 'POST', '/operations/bulk/service-update', one(l, { remarks: 'Morning departure confirmed' }))).s).toBeLessThan(300);
    const fresh = await cur();
    const wrong = await badCases(api, [
      ['stale reservation version', 'POST', '/operations/bulk/service-update', one(l, { remarks: 'Should not save - old version' })],
      ['line that does not exist', 'POST', '/operations/bulk/service-update', [{ lineId: 999999999, statusId: DMC.status.Confirmed, startTime: '10:00:00' }]],
      ['status that does not exist', 'POST', '/operations/bulk/service-update', one(fresh, { statusId: 99999 })],
      ['time 25:70', 'POST', '/operations/bulk/service-update', one(fresh, { startTime: '25:70:00' })],
      ['empty list', 'POST', '/operations/bulk/service-update', []],
    ]);
    expect((await cur()).remarks, 'a refused update changed nothing').toBe('Morning departure confirmed');
    expect(wrong, wrong.join('\n')).toEqual([]);
  });
  test('D3 reprice: preview of our booking; apply on our Tanaka tour; price history shows it', async ({ api }) => {
    const pv = await (await api.get(`/operations/bulk/reprice/preview?ArrivalFrom=${ARR}&ArrivalTo=${ARR}&Search=${S.bk.r2.ref}&Mode=0`)).json();
    console.log('  preview', short(pv));
    expect(pv.rows.every((x: any) => x.reservationId === S.bk.r2.rid), 'search by ref only returns that booking').toBe(true);
    expect(pv.rows.some((x: any) => x.lineId === S.bk.r2.tour), 'tour line in the preview').toBe(true);
    const ap = await call(api, 'POST', '/operations/bulk/reprice', { lineIds: [S.bk.r2.tour], mode: 0 }); console.log('  apply', ap.s, short(ap.j));
    expect(ap.s, short(ap.j)).toBeLessThan(300);
    const hist = await (await api.get(`/operations/bulk/history/prices?reservationId=${S.bk.r2.rid}`)).json(); console.log('  history', short(hist));
    if (ap.j?.repriced > 0) expect(rows(hist).length || (Array.isArray(hist) ? hist.length : 0), 'price history row for the repriced line').toBeGreaterThan(0);
    else expect(ap.j?.rows?.[0]?.verdict, 'skipped lines say why').toBe('Unchanged');
    const wrong = await badCases(api, [
      ['reprice: no lines', 'POST', '/operations/bulk/reprice', { lineIds: [], mode: 0 }],
      ['reprice: line that does not exist', 'POST', '/operations/bulk/reprice', { lineIds: [999999999], mode: 0 }],
      ['reprice: mode 7', 'POST', '/operations/bulk/reprice', { lineIds: [S.bk.r2.tour], mode: 7 }],
    ]);
    const rev = await (await api.get('/operations/bulk/reprice/preview?ArrivalFrom=2027-02-01&ArrivalTo=2027-01-01')).json();
    expect(rev.total, 'arrival to before from finds nothing').toBe(0);
    expect(wrong, wrong.join('\n')).toEqual([]);
  });
  test('D4 bulk close our Lindqvist booking; closed lines refuse changes; reopen needs a reason', async ({ api }) => {
    const before = await (await api.get(`/operations/bulk/close/reservations?From=${ARR}&To=2027-01-28&Refs=${S.bk.r1.ref}`)).json(); console.log('  close list', short(before));
    const c = await call(api, 'POST', '/operations/bulk/close', { reservationIds: [S.bk.r1.rid], lineIds: [], note: 'Services delivered - file closed by operations' });
    console.log('  close', c.s, short(c.j));
    expect(c.s, short(c.j)).toBeLessThan(300);
    const l = (await svc(api, S.bk.r1.ref)).find((x: any) => x.lineId === S.bk.r1.tour);
    if (!l.isClosed) { console.log('  not closed (future services?)', short(c.j)); expect(short(c.j), 'a refusal must say why').toMatch(/future|not yet|refused|skipp/i); return; }
    const upd = await call(api, 'POST', '/operations/bulk/service-update', [{ lineId: l.lineId, reservationVersion: l.reservationVersion, statusId: l.serviceStatusId, startTime: '09:00:00', pickupPoint: l.pickupPoint, dropoffPoint: l.dropoffPoint, flightDetail: null, confirmationCode: l.confirmationCode, remarks: 'change on a closed file' }]);
    const after = (await svc(api, S.bk.r1.ref)).find((x: any) => x.lineId === S.bk.r1.tour);
    expect(after.remarks, `closed line changed by bulk update: ${upd.s} ${short(upd.j)}`).not.toBe('change on a closed file');
    const noReason = await call(api, 'POST', '/operations/bulk/close/reopen', { reservationIds: [S.bk.r1.rid], lineIds: [], reason: '' });
    expect(refused(noReason.s) || (await svc(api, S.bk.r1.ref)).every((x: any) => x.isClosed), `reopen without a reason worked: ${noReason.s}`).toBe(true);
    const re = await call(api, 'POST', '/operations/bulk/close/reopen', { reservationIds: [S.bk.r1.rid], lineIds: [], reason: 'Guest added a dinner cruise - reopened' });
    expect(re.s, short(re.j)).toBeLessThan(300);
    expect((await svc(api, S.bk.r1.ref)).every((x: any) => !x.isClosed)).toBe(true);
  });
  test('D5 bulk close bad input; close upload refuses a non-Excel file', async ({ api }) => {
    const wrong = await badCases(api, [
      ['close: nothing chosen', 'POST', '/operations/bulk/close', { reservationIds: [], lineIds: [], note: 'x' }],
      ['close: reservation that does not exist', 'POST', '/operations/bulk/close', { reservationIds: [999999999], lineIds: [], note: 'x' }],
      ['reopen: reservation that is not closed', 'POST', '/operations/bulk/close/reopen', { reservationIds: [S.bk.r2.rid], lineIds: [], reason: 'not closed' }],
    ]);
    const up = await api.raw('POST', '/operations/bulk/close/upload', { multipart: { file: { name: 'refs.txt', mimeType: 'text/plain', buffer: Buffer.from('000822\n') } } });
    if (!refused(up.status())) wrong.push(`close upload of a .txt -> HTTP ${up.status()} ${(await up.text()).slice(0, 150)}`);
    expect(wrong, wrong.join('\n')).toEqual([]);
  });
});

// ───────────────────────── D6. reservation upload (one realistic booking, cancelled at the end) ─────────────────────────
test.describe('D6. Reservation upload', () => {
  const HEAD = ['Group key', 'Agent', 'Currency', 'Branch', 'Department', 'Arrival', 'Departure', 'Booking name', 'Client ref', 'Kind', 'Service date', 'End date', 'Description', 'Supplier code', 'Product', 'Contract code', 'City code', 'Adults', 'Children', 'Infants', 'Cost', 'Sell', 'Status', 'Confirmation no.', 'Start time', 'Pickup', 'Drop-off', 'Remarks'];
  async function xlsx(services: any[][], travellers: any[][]) {
    const ExcelJS = (await import('exceljs')).default; const wb = new ExcelJS.Workbook();
    const a = wb.addWorksheet('Services'); a.addRow(HEAD); services.forEach(r => a.addRow(r));
    const b = wb.addWorksheet('Travellers'); b.addRow(['Group key', 'First name', 'Last name', 'Type', 'Age', 'Lead']); travellers.forEach(r => b.addRow(r));
    return Buffer.from(await wb.xlsx.writeBuffer());
  }
  const good = (g: string, over: Record<number, any> = {}) => { const r: any[] = [g, AGENT, 'AED', '', '', '02-02-2027', '05-02-2027', 'Okonkwo couple - Dubai, 2-5 Feb 2027', 'AGH-77314', 'Transfer', '02-02-2027', '',
    'DXB arrival QR 1002, lands 16:10 T1', 'DXB-004', 'DXB Airport to Dubai Hotel - Private Sedan', 'DFPT-2627', 'DXB', 2, 0, 0, '', '', '', '', '16:45', 'DXB T1 arrivals', 'Rove Downtown', 'Meet with name board']; for (const [k, v] of Object.entries(over)) r[Number(k)] = v; return r; };
  const trav = (g: string) => [[g, 'Chidi', 'Okonkwo', 'Adult', '', 'Y'], [g, 'Amaka', 'Okonkwo', 'Adult', '', '']];
  const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const up = async (api: any, buf: Buffer, create: boolean, name = 'okonkwo.xlsx', mime = XLSX_MIME) =>
    { const r = await api.raw('POST', `/operations/bulk/reservation-upload?create=${create}`, { multipart: { file: { name, mimeType: mime, buffer: buf } } }); return { s: r.status(), j: await json(r) }; };
  const newest = async (api: any) => rows(await (await api.get('/reservations?page=1&pageSize=5')).json()).map((x: any) => x.id ?? x.reservationId)[0];
  test('D6a template downloads', async ({ api }) => {
    const r = await api.raw('GET', '/operations/bulk/reservation-upload/template');
    expect(r.status()).toBe(200); expect(r.headers()['content-type']).toContain('spreadsheetml');
    expect((await r.body()).length).toBeGreaterThan(3000);
  });
  test('D6b a file with bad rows: every bad row gets a reason, nothing is created', async ({ api }) => {
    const top = await newest(api);
    const keys = ['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8'];
    const buf = await xlsx([
      good('B1', { 1: 'No Such Agent LLC' }), good('B2', { 2: 'XYZ' }), good('B3', { 9: 'Flight' }), good('B4', { 10: '31-02-2027' }),
      good('B5', { 13: 'NOPE-999' }), good('B6', { 17: -2 }), good('B7', { 16: 'ZZZ' }), good('B8', { 5: '05-02-2027', 6: '02-02-2027' }),
    ], [...trav('B1')]);
    const r = await up(api, buf, false); console.log('  check', r.s, short(r.j).slice(0, 1500));
    expect(r.s, short(r.j)).toBeLessThan(500);
    const txt = JSON.stringify(r.j);
    const missing = keys.filter((g, i) => !new RegExp(`"${g}"|row ${i + 2}\\b|"row":${i + 2}\\b|"rowNumber":${i + 2}\\b`).test(txt));
    expect(missing, `bad rows without an error: ${missing.join(', ')}`).toEqual([]);
    expect(await newest(api), 'no reservation created by a check').toBe(top);
    const errFile = await api.raw('POST', '/operations/bulk/reservation-upload/errors', { multipart: { file: { name: 'bad.xlsx', mimeType: XLSX_MIME, buffer: buf } } });
    expect(errFile.status(), 'error file').toBe(200);
  });
  test('D6c one good row with create=true makes one realistic booking (cancelled at the end)', async ({ api }) => {
    if (S.upload?.rid) { console.log('  already made', S.upload.rid); return; }
    const top = await newest(api);
    const r = await up(api, await xlsx([good('OK1')], trav('OK1')), true); console.log('  create', r.s, short(r.j).slice(0, 800));
    expect(r.s, short(r.j)).toBeLessThan(300);
    const rid = await newest(api);
    expect(rid, 'a new reservation').not.toBe(top); S.upload = { rid }; save();
    const items = rows(await (await api.get(`/reservations/${rid}/itinerary`)).json());
    console.log('  line', short(items[0]));
    expect(items.length).toBe(1);
    expect(items[0].startTime).toBe('16:45:00');
    expect({ city: items[0].cityId, sup: items[0].supplierId }, 'uploaded line knows city and supplier').toEqual({ city: DUBAI, sup: 404 });
    const res = await (await api.get(`/reservations/${rid}`)).json(); console.log('  reservation', short(res));
    expect(JSON.stringify(res)).toContain('Okonkwo');
  });
  test('D6d upload refuses a non-Excel file and an empty file', async ({ api }) => {
    const wrong: string[] = [];
    for (const [label, buf, name, mime] of [['csv file', Buffer.from('Group key,Agent\nG1,Gulf'), 'list.csv', 'text/csv'], ['empty file named .xlsx', Buffer.alloc(0), 'empty.xlsx', XLSX_MIME],
      ['PDF renamed .xlsx', Buffer.from('%PDF-1.4 fake'), 'fake.xlsx', XLSX_MIME]] as [string, Buffer, string, string][]) {
      const r = await up(api, buf, false, name, mime); if (!refused(r.s) && !nothingDone(r.j)) wrong.push(`${label} -> HTTP ${r.s} ${short(r.j).slice(0, 120)}`);
    }
    expect(wrong, wrong.join('\n')).toEqual([]);
  });
});

// ───────────────────────── E. allowance sheets (only our own chauffeur Omar Farouk (API)) ─────────────────────────
test.describe('E. Allowance sheets', () => {
  const AS = '/operations/allowance-sheets';
  const NOTE = `Omar Farouk ${TAG} - 26-27 Jan 2027`;
  test('E1 chauffeur Omar Farouk (API) meets the Tanaka couple (second row on our transfer)', async ({ api }) => {
    const L = S.bk.r2.transfer; const l = await (await api.get(`/operations/assignments/lines/${L}`)).json();
    if (l.rows.some((r: any) => r.personResourceId === S.res.chauffeur)) return;
    const keep = l.rows.map((r: any) => ({ id: r.id, personResourceId: r.personResourceId, vehicleResourceId: r.vehicleResourceId, startAt: r.startAt, endAt: r.endAt, adults: r.adults, children: r.children, infants: r.infants, travelerIds: r.travelerIds ?? [] }));
    const rowsNew = [...keep, { id: null, personResourceId: S.res.chauffeur, vehicleResourceId: null, startAt: `${ARR}T04:00:00`, endAt: `${ARR}T06:00:00`, adults: 2, children: 0, infants: 0, travelerIds: [] }];
    let r = await call(api, 'PUT', `/operations/assignments/lines/${L}`, { assignmentVersion: l.assignmentVersion, rows: rowsNew, overrides: [] });
    if (!r.j?.saved) r = await call(api, 'PUT', `/operations/assignments/lines/${L}`, { assignmentVersion: l.assignmentVersion, rows: rowsNew,
      overrides: (r.j?.failures ?? []).filter((f: any) => f.canOverride).map((f: any) => ({ rowIndex: f.rowIndex, resourceId: f.resourceId, check: f.check, reason: 'Both families on the same EK flight - one car, shared pick-up agreed with both' })) });
    console.log('  save', r.s, short(r.j).slice(0, 300)); expect(r.j?.saved, short(r.j)).toBe(true);
  });
  test('E2 build a sheet for 26-27 Jan, Omar only: his line at the day rate', async ({ api }) => {
    const mine = (await list(api, AS)).filter((x: any) => x.fromDate === ARR && /Omar Farouk/.test(x.filters) && x.state !== 5 && x.state !== 9);
    if (mine.length) S.sheet = mine[0].id;
    else {
      const b = await call(api, 'POST', AS, { from: ARR, to: '2027-01-27', resourceTypeId: S.chType, resourceId: S.res.chauffeur, branchId: null, note: NOTE });
      console.log('  build', b.s, short(b.j)); expect(b.s, short(b.j)).toBeLessThan(300); S.sheet = idOf(b.j) ?? (await list(api, AS)).find((x: any) => x.note === NOTE)?.id;
    }
    save();
    const sh = await (await api.get(`${AS}/${S.sheet}`)).json(); console.log('  sheet', short(sh).slice(0, 1500));
    const lines = sh.lines ?? sh.items ?? [];
    expect(lines.length, 'a line for Omar').toBeGreaterThan(0);
    expect(JSON.stringify(sh)).not.toMatch(/Farhan|Svetlana|Yousef|Mehta|Okafor/);
    expect(JSON.stringify(sh)).toContain('125');
  });
  test('E3 PAPI-198 (pay below zero): edit the line (extras, adjustment with reason), recalculate; bad edits refused', async ({ api }) => {
    const sh = await (await api.get(`${AS}/${S.sheet}`)).json(); const ln = (sh.lines ?? sh.items)[0];
    const P_ = `${AS}/${S.sheet}/lines/${ln.id}`;
    const body = (o: object = {}) => ({ actualStart: `${ARR}T03:50:00`, actualEnd: `${ARR}T06:20:00`, nightHalt: false, outstation: false, extras: 25, adjustment: 10, adjustmentReason: 'Flight landed early - parking at T3', ...o });
    const ok = await call(api, 'PUT', P_, body()); console.log('  edit', ok.s, short(ok.j)); expect(ok.s, short(ok.j)).toBeLessThan(300);
    const rc = await call(api, 'POST', `${AS}/${S.sheet}/recalculate`); expect(rc.s, short(rc.j)).toBeLessThan(300);
    const sh2 = await (await api.get(`${AS}/${S.sheet}`)).json(); console.log('  after', short(sh2).slice(0, 1200));
    expect(JSON.stringify(sh2), '125 + 25 extras + 10 adjustment = 160').toContain('160');
    const wrong = await badCases(api, [
      ['adjustment with no reason', 'PUT', P_, body({ adjustment: 40, adjustmentReason: '' })],
      ['end before start', 'PUT', P_, body({ actualStart: `${ARR}T06:20:00`, actualEnd: `${ARR}T03:50:00` })],
      ['negative extras', 'PUT', P_, body({ extras: -500 })],
      ['adjustment of -10,000 (pay below zero)', 'PUT', P_, body({ extras: 0, adjustment: -10000, adjustmentReason: 'deduction' })],
      ['line that does not exist', 'PUT', `${AS}/${S.sheet}/lines/999999999`, body()],
    ]);
    await call(api, 'PUT', P_, body());
    expect(wrong, wrong.join('\n')).toEqual([]);
  });
  test('E4 approve needs the separate "Approve allowances" right; statement for Omar; NO posting', async ({ api }) => {
    const sh = await (await api.get(`${AS}/${S.sheet}`)).json(); const ln = (sh.lines ?? sh.items)[0];
    const a = await call(api, 'POST', `${AS}/${S.sheet}/approve`); console.log('  approve', a.s, short(a.j));
    if (a.s === 403) {
      // our login has operations.allowancesheets but not operations.approveallowances: refusal is by design (roles are not changed by the tests)
      expect(a.j?.errorCode).toBe('PERMISSION_DENIED');
      expect((await (await api.get(`${AS}/${S.sheet}`)).json()).sheet.state, 'sheet stays Draft').toBe(1);
      const bd = await call(api, 'POST', `${AS}/${S.sheet}/back-to-draft`); expect(refused(bd.s), `back-to-draft without the right: ${bd.s}`).toBe(true);
    } else {
      expect(a.s, short(a.j)).toBeLessThan(300);
      const ed = await call(api, 'PUT', `${AS}/${S.sheet}/lines/${ln.id}`, { actualStart: null, actualEnd: null, nightHalt: true, outstation: false, extras: 999, adjustment: 0, adjustmentReason: null });
      expect(refused(ed.s), `approved sheet edited: ${ed.s}`).toBe(true);
      const ds = await call(api, 'POST', `${AS}/${S.sheet}/discard`); expect(refused(ds.s), `approved sheet discarded: ${ds.s}`).toBe(true);
      const bd = await call(api, 'POST', `${AS}/${S.sheet}/back-to-draft`); expect(bd.s, short(bd.j)).toBeLessThan(300);
    }
    const st = await api.raw('POST', `${AS}/${S.sheet}/statements`, { data: [S.res.chauffeur] }); console.log('  statements', st.status(), st.headers()['content-type']);
    if (a.s === 403) { expect(st.status(), 'statements only from an approved sheet').toBe(409); expect(await st.text()).toMatch(/approved or posted/); }
    else expect(st.status(), 'statement for Omar').toBe(200);
    const wrong = await badCases(api, [
      ['reverse a sheet that does not exist', 'POST', `${AS}/999999999/reverse`, { date: TODAY, reason: 'x' }],
      ['post a sheet that does not exist', 'POST', `${AS}/999999999/post`, { date: TODAY }],
      ['approve a sheet that does not exist', 'POST', `${AS}/999999999/approve`, undefined],
      ['build with to before from', 'POST', AS, { from: '2027-01-27', to: ARR, resourceTypeId: S.chType, resourceId: S.res.chauffeur, note: 'x' }],
      ['build for a vehicle type', 'POST', AS, { from: ARR, to: '2027-01-27', resourceTypeId: T.vehicle, resourceId: S.res.sedan, note: 'x' }],
    ], async (j) => { const id = idOf(j); if (id) await call(api, 'POST', `${AS}/${id}/discard`); });
    expect(wrong, wrong.join('\n')).toEqual([]);
  });
  test('E5 a second sheet can be built and discarded; a discarded sheet cannot be edited', async ({ api }) => {
    const b = await call(api, 'POST', AS, { from: '2027-01-26', to: '2027-01-26', resourceTypeId: S.chType, resourceId: S.res.chauffeur, branchId: null, note: `Omar Farouk ${TAG} - 26 Jan only (to discard)` });
    console.log('  build2', b.s, short(b.j).slice(0, 300));
    if (b.s >= 300) { expect(short(b.j), 'overlapping sheet refused with a reason').toMatch(/already|overlap|sheet/i); return; }
    const id = idOf(b.j); const d = await call(api, 'POST', `${AS}/${id}/discard`); expect(d.s, short(d.j)).toBeLessThan(300);
    const g = await (await api.get(`${AS}/${id}`)).json(); console.log('  discarded', short(g.sheet));
    const ln = g.lines?.[0];
    if (ln) { const e = await call(api, 'PUT', `${AS}/${id}/lines/${ln.id}`, { actualStart: null, actualEnd: null, nightHalt: false, outstation: false, extras: 5, adjustment: 0, adjustmentReason: null });
      expect(refused(e.s), `discarded sheet edited: ${e.s}`).toBe(true); }
  });
});

// ───────────────────────── F-G. staff payables and messaging: read only ─────────────────────────
test.describe('F-G. Staff payables and messaging (read only)', () => {
  test('F1 staff balance / open items / settlements read; invalid money requests refused', async ({ api }) => {
    for (const p of [`/accounts/payables/staff/${S.res.chauffeur}/balance`, `/accounts/payables/staff/${S.res.chauffeur}/open-items`, '/accounts/payables/staff/settlements']) {
      const r = await call(api, 'GET', p); console.log(' ', p, r.s, short(r.j).slice(0, 200)); expect(r.s, `${p} ${short(r.j)}`).toBe(200);
    }
    const wrong = await badCases(api, [
      ['adjustment: empty body', 'POST', '/accounts/payables/staff/adjustments', {}],
      ['payment: party that does not exist', 'POST', '/accounts/payables/staff/payments', { partyId: 999999999, date: TODAY, currencyId: DMC.currency.AED, amount: 100, notes: 'x' }],
      ['payment: empty body', 'POST', '/accounts/payables/staff/payments', {}],
      ['settlement that does not exist', 'GET', '/accounts/payables/staff/settlements/999999999', undefined],
      ['cancel a settlement that does not exist', 'POST', '/accounts/payables/staff/settlements/999999999/cancel', { date: TODAY, reason: 'x' }],
    ]);
    expect(wrong, wrong.join('\n')).toEqual([]);
  });
  test('G1 company messaging and WhatsApp templates: no secret values come back', async ({ api }) => {
    const m = await (await api.get('/core/companies/3/messaging')).json();
    const w = await (await api.get('/core/message-templates/whatsapp?companyId=3')).json();
    const txt = JSON.stringify(m) + JSON.stringify(w);
    expect(txt).not.toMatch(/"(authToken|apiKey|accessToken|password|secretValue)"\s*:\s*"[^"]+"/i);
    expect(m.account?.secrets ?? null, 'secrets never returned').toBeNull();
    const other = await call(api, 'GET', '/core/companies/1/messaging');
    expect(refused(other.s), `another company's messaging setup readable: ${other.s} ${short(other.j).slice(0, 120)}`).toBe(true);
  });
});
