import { rows } from './api-fixtures';

/** Shared helpers for the Contract / Allotment / Promotion API specs. QA records go on supplier 18 "Testing season 3" (On hold), service type 2 (Excursion);
 *  they end INACTIVE and in Draft, never Approved (the supplier is On hold, so approval is refused anyway). */
export const SUPPLIER = 18, STYPE = 2;
export const RUN = Array.from({ length: 6 }, () => 'KLMNPQRSTV'[Math.floor(Math.random() * 10)]).join('');
export const CONTRACTS = '/suppliers/services/contracts';
export const base = (sup = SUPPLIER, st = STYPE) => `/suppliers/${sup}/service-types/${st}`;
export const uniq = (tag: string) => `QA Auto API Contract ${RUN} ${tag} ${Math.random().toString(36).slice(2, 6)}`;
const ALL = { monday: true, tuesday: true, wednesday: true, thursday: true, friday: true, saturday: true, sunday: true };
export const isRefused = (s: number) => s >= 400 && s < 500;

export const contractBody = (name: string, over: object = {}) => ({
  supplierId: SUPPLIER, serviceTypeId: STYPE, contractName: name, contractCode: ('QA' + Math.random().toString(36).slice(2, 8)).toUpperCase(), currencyId: 161, rateBasis: 0, priority: 1, groupFrom: 0,
  validFrom: '2027-01-01', validTo: '2027-12-31', bookBefore: 0, bookBeforeUnit: 0, status: 0, isActive: true, stayDays: ALL, checkInDays: ALL,
  hasCommission: false, commissionType: 0, commissionValue: 0, commissionDue: 0, rateFor: 0, singleMultiplier: 1, taxScheme: 0, ratesIncludeTax: false, isMealExcluded: false,
  commissionOnExtraBed: false, isSpecialRate: false, isTimeBased: false, isDatedOnly: false, isNoDates: false, isEventOnly: false, hasHeightPolicy: false, rates: [], ...over,
});

/** the create call answers the new id as a plain number */
export async function makeContract(api: any, tag: string, over: object = {}, made?: number[]) {
  const body = contractBody(uniq(tag), over);
  const res = await api.raw('POST', `${base()}/contracts`, { data: body });
  const text = await res.text();
  let id: number | undefined;
  if (res.status() === 201 || res.status() === 200) { try { const j = JSON.parse(text); id = typeof j === 'number' ? j : (j?.id ?? undefined); } catch { /* none */ } }
  if (id && made) made.push(id);
  return { res, text, id, body };
}

/** back to Draft and inactive (never Approved, never deleted) */
export async function retire(api: any, id: number) {
  const r = await api.get(`${CONTRACTS}/${id}`);
  if (r.status() !== 200) return;
  const d = await r.json();
  if (d.status !== 0) await api.raw('PUT', `${CONTRACTS}/${id}/status`, { data: { status: 0 } });
  if (d.isActive) await api.raw('DELETE', `${CONTRACTS}/${id}`);
}

export const allContracts = async (api: any) => rows(await (await api.get(`${CONTRACTS}?Page=1&PageSize=1000`)).json());

export async function retireAll(api: any, ids: number[] = []) {
  const set = new Set<number>(ids);
  for (const c of await allContracts(api)) if (String(c.contractName ?? '').includes(`QA Auto API Contract ${RUN}`) && c.isActive) set.add(c.id);
  for (const id of set) await retire(api, id);
}
