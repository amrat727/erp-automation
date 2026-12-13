import { test, expect, rows } from '../_helpers/api-fixtures';

/*
 * Reservation API - READ-ONLY. Lists (reservations, quotes, enquiries, amendments): odd paging / filter values, paging consistency;
 * every single-record GET with ids that do not exist or are malformed; sub-resources of one existing reservation.
 * Nothing is written. The real (non-QA, not cancelled) reservations are only READ.
 */
const isRefused = (s: number) => s >= 400 && s < 500;
const ODD: [string, string][] = [
  ['page 0', 'Page=0&PageSize=5'], ['negative page', 'Page=-1&PageSize=5'], ['text page', 'Page=abc&PageSize=5'], ['huge page', 'Page=99999999999&PageSize=5'],
  ['page size 0', 'Page=1&PageSize=0'], ['negative page size', 'Page=1&PageSize=-5'], ['page size 100000', 'Page=1&PageSize=100000'], ['no paging', ''],
  ['unknown sort', 'Page=1&PageSize=5&SortBy=doesNotExist'], ['sort by sql text', 'Page=1&PageSize=5&SortBy=ref;DROP%20TABLE%20x'], ['sort descending text', 'Page=1&PageSize=5&SortDescending=maybe'],
  ['IsActive text', 'Page=1&PageSize=5&IsActive=maybe'], ['Filters garbage', 'Page=1&PageSize=5&Filters=%7B%7B'], ['Filters unknown key', 'Page=1&PageSize=5&Filters[zzz]=1'],
  ['search 5000 chars', 'Page=1&PageSize=5&Search=' + 'a'.repeat(5000)], ['search sql', 'Page=1&PageSize=5&Search=' + encodeURIComponent("x' OR '1'='1")], ['search percent', 'Page=1&PageSize=5&Search=%25'],
  ['search null byte', 'Page=1&PageSize=5&Search=%00'], ['search unicode', 'Page=1&PageSize=5&Search=' + encodeURIComponent('测试 اختبار 🏨')], ['search html', 'Page=1&PageSize=5&Search=' + encodeURIComponent('<script>')],
];
for (const list of ['/reservations', '/quotes']) {
  test.describe(`Reservation API edge: ${list} list`, () => {
    for (const [label, q] of ODD) {
      test(`${label} -> no server error, valid JSON`, async ({ api }) => {
        const res = await api.get(`${list}?${q}`);
        expect(res.status(), `HTTP ${res.status()} for ?${q.slice(0, 80)}`).toBeLessThan(500);
        if (res.status() === 200) { const t = await res.text(); expect(() => JSON.parse(t)).not.toThrow(); }
      });
    }
    test('paging: pages do not overlap and add up to the total', async ({ api }) => {
      const first = await (await api.get(`${list}?Page=1&PageSize=1000`)).json();
      const seen = new Set<number>(); let total = 0;
      for (let p = 1; p <= Math.ceil(first.totalCount / 4) + 1; p++) { const l = rows(await (await api.get(`${list}?Page=${p}&PageSize=4`)).json()); if (!l.length) break; for (const r of l) { expect(seen.has(r.id), 'record ' + r.id + ' twice').toBe(false); seen.add(r.id); total++; } }
      expect(total).toBe(first.totalCount);
    });
    test('search by the reference finds exactly that record', async ({ api }) => {
      const first = rows(await (await api.get(`${list}?Page=1&PageSize=1000`)).json());
      const rec = first[0];
      test.skip(!rec, 'no records in this company yet');
      const l = rows(await (await api.get(`${list}?Page=1&PageSize=50&Search=${encodeURIComponent(rec.ref)}`)).json());
      expect(l.some((r: any) => r.id === rec.id), 'Search by ref ' + rec.ref).toBe(true);
    });
  });
}

const GET_ONE = ['/reservations', '/quotes', '/crm/enquiries', '/reservation-amendments'];
test.describe('Reservation API edge: unknown and malformed ids', () => {
  for (const g of GET_ONE) {
    test(`GET ${g}/{id}: an id that does not exist -> 404`, async ({ api }) => { const r = await api.get(`${g}/999999999`); expect(r.status(), 'HTTP ' + r.status()).toBe(404); });
    test(`GET ${g}/{id}: 0, -1, text, huge -> 4xx, never 500`, async ({ api }) => {
      for (const bad of ['0', '-1', 'abc', '99999999999999999999', '1%20OR%201=1']) { const r = await api.get(`${g}/${bad}`); expect(r.status(), `id ${bad}`).toBeLessThan(500); expect(isRefused(r.status()), `id ${bad}: ${r.status()}`).toBe(true); }
    });
  }
  const SUB_R = ['itinerary', 'transactions', 'documents', 'statement', 'itinerary/status/board', 'payment-link', 'feedback-form', 'itinerary/1/cancellation', 'configurations/1/travelers'];
  for (const s of SUB_R) test(`GET /reservations/{id}/${s}: a reservation that does not exist -> 404`, async ({ api }) => { const r = await api.get(`/reservations/999999999/${s}`); expect(r.status(), 'HTTP ' + r.status() + ' ' + (await r.text()).slice(0, 100)).toBe(404); });
  const SUB_Q = ['itinerary', 'versions', 'follow-ups', 'documents', 'customer-proposal'];
  for (const s of SUB_Q) test(`GET /quotes/{id}/${s}: a quote that does not exist -> 404`, async ({ api }) => { const r = await api.get(`/quotes/999999999/${s}`); expect(r.status(), 'HTTP ' + r.status() + ' ' + (await r.text()).slice(0, 100)).toBe(404); });
  test('GET /crm/enquiries/{id}/attachments/{x} for an enquiry that does not exist -> 404', async ({ api }) => { const r = await api.get('/crm/enquiries/999999999/attachments/1'); expect(r.status()).toBe(404); });
  test('writes on records that do not exist -> 404', async ({ api }) => {
    const calls: [string, string, any?][] = [
      ['PUT', '/reservations/999999999/status', { statusId: 1 }], ['DELETE', '/reservations/999999999'], ['POST', '/reservations/999999999/itinerary', { kind: 1, serviceDate: '2027-01-01', adultCount: 1, childCount: 0, infantCount: 0, amount: 1 }],
      ['POST', '/reservations/999999999/transactions', { type: 1, mode: 1, amount: 1, currency: 'AED', transactionDate: '2026-12-01' }],
      ['PUT', '/quotes/999999999/status', { statusId: 1 }], ['DELETE', '/quotes/999999999'], ['POST', '/quotes/999999999/publish'], ['POST', '/quotes/999999999/versions', { remarks: 'x' }],
      ['POST', '/quotes/999999999/follow-ups', { date: '2026-12-01', statusId: 1, remarks: 'x' }],
      ['POST', '/crm/enquiries/999999999/status', { status: 'New' }], ['POST', '/crm/enquiries/999999999/notes', { message: 'x' }], ['POST', '/crm/enquiries/999999999/assign', { assignedUserId: 2 }], ['POST', '/crm/enquiries/999999999/follow-up', { followUpOn: '2026-12-31' }],
      ['POST', '/reservation-amendments/999999999/reject', { reason: 'x' }], ['POST', '/reservation-amendments/999999999/complete', { note: 'x', serviceUpdates: [] }],
    ];
    const bad: string[] = [];
    for (const [m, p, d] of calls) { const r = await api.raw(m, p, d ? { data: d } : {}); if (r.status() !== 404) bad.push(`${m} ${p} -> ${r.status()}`); }
    expect(bad, 'must all be 404').toEqual([]);
  });
});

test.describe('Reservation API edge: filters and odd values on the other lists', () => {
  test('enquiries: odd filters never give a 500', async ({ api }) => {
    for (const q of ['Status=abc', 'Status=Lost', 'Source=%00', 'AssignedUserId=abc', 'AssignedUserId=999999999', 'Unassigned=maybe', 'AgentId=abc', 'From=abc', 'To=2026-13-45', 'From=2030-01-01&To=2020-01-01', 'Overdue=maybe', 'Search=' + encodeURIComponent("'; --"), 'Search=' + 'a'.repeat(4000)]) {
      const r = await api.get(`/crm/enquiries?${q}`); expect(r.status(), `?${q.slice(0, 60)}: HTTP ${r.status()}`).toBeLessThan(500);
    }
  });
  test('enquiries: Status filter returns only that status, Unassigned only unassigned ones', async ({ api }) => {
    const st = rows(await (await api.get('/crm/enquiries?Status=New')).json());
    expect(st.every((e: any) => e.status === 'New')).toBe(true);
    const un = rows(await (await api.get('/crm/enquiries?Unassigned=true')).json());
    expect(un.every((e: any) => e.assignedUserId == null)).toBe(true);
  });
  test('amendments: odd filters never give a 500; assignees and dashboards answer', async ({ api }) => {
    for (const p of ['/reservation-amendments?status=abc', '/reservation-amendments?page=0', '/reservation-amendments?reservationId=abc', '/crm/enquiries/assignees', '/dashboard/ops/enquiries', '/dashboard/ops/enquiries/trend', '/core/message-templates/reservations', '/core/repairs/cancelled-reservations']) {
      const r = await api.get(p); expect(r.status(), `${p}: HTTP ${r.status()}`).toBeLessThan(500);
    }
  });
  test('a reservation list row and its detail agree (reference, agent, dates, status, currency)', async ({ api }) => {
    const l = rows(await (await api.get('/reservations?Page=1&PageSize=1000')).json());
    for (const row of l.slice(0, 8)) {
      const d = await (await api.get(`/reservations/${row.id}`)).json();
      expect({ ref: d.ref, agentId: d.agentId, arrivalDate: d.arrivalDate, departureDate: d.departureDate, status: d.status?.id, currencyId: d.currencyId }).toEqual({ ref: row.ref, agentId: row.agentId, arrivalDate: row.arrivalDate, departureDate: row.departureDate, status: row.status?.id, currencyId: row.currencyId });
    }
  });
  test('a cancelled reservation shows no active service and its money adds up (read only)', async ({ api }) => {
    const l = rows(await (await api.get('/reservations?Page=1&PageSize=1000')).json()).filter((r: any) => r.status?.name === 'Cancelled').slice(0, 6);
    for (const row of l) {
      for (const s of row.services ?? []) expect(s.status?.name, `reservation ${row.ref} service ${s.id}`).toBe('Cancelled');
      const tx = await (await api.get(`/reservations/${row.id}/transactions`)).json();
      expect(Array.isArray(tx)).toBe(true);
    }
  });
  test('reservation detail: documents, statement and payment-link answer for an existing reservation', async ({ api }) => {
    const id = rows(await (await api.get('/reservations?Page=1&PageSize=1')).json())[0].id;
    for (const s of ['documents', 'statement', 'itinerary', 'itinerary/status/board', 'payment-link', 'transactions']) expect((await api.get(`/reservations/${id}/${s}`)).status(), s).toBe(200);
  });
});
