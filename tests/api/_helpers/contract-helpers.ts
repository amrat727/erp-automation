import { test, rows } from './api-fixtures';
import { DMC, REAL_NAMES } from './dmc-data';

/*
 * Shared helpers for the Contract / Allotment / Promotion API specs (and the products spec), company DMC (REAL data).
 * Every record these specs write sits under the test's OWN supplier "Sahara Nights Desert Camp LLC" (found by exact name, created On hold
 * only when missing) and its own product "Overnight Desert Camp with BBQ Dinner". Real DMC suppliers / products / contracts are never written to.
 * The supplier must stay On hold, so a contract / promotion can never be Approved; test contracts end Draft + inactive.
 * Call `await ensureOwnSupplier(api)` in a beforeAll before using C / base() / contractBody().
 */
export const OWN_SUPPLIER = 'Sahara Nights Desert Camp LLC';          // On hold, owned by the tests (Al Khayma Desert Camp LLC was Blocked by a 14 Dec run and cannot return to On hold)
export const OWN_PRODUCT = 'Overnight Desert Camp with BBQ Dinner';
export const OWN_CONTRACT = 'Sahara Nights Desert Camp 2027 Contract';
export const ONHOLD = 2;
/** filled at run time by ensureOwnSupplier: own supplier id, its excursion service type / category, own product id */
export const C = { supplier: 0, stype: 0, category: 0, product: 0 };
export const CONTRACTS = '/suppliers/services/contracts';
export const base = (sup = C.supplier, st = C.stype) => `/suppliers/${sup}/service-types/${st}`;
const digits = (n: number) => String(Math.floor(Math.random() * 10 ** n)).padStart(n, '0');
/** a short reference so names of different runs do not collide, e.g. "Ref 4821" */
export const ref = () => `Ref ${1000 + Math.floor(Math.random() * 9000)}`;
const PART: Record<string, string> = { chain: 'Main', rate: 'Rates', canc: 'Cancellation Terms', bad: 'Draft', st: 'Draft', ghost: 'Draft', dup1: 'Peak Season', dup2: 'Peak Season', findme: 'Weekend', cover: 'Allotment Cover' };
export const uniq = (tag: string) => `${OWN_CONTRACT} - ${PART[tag] ?? 'Draft'} ${ref()}`;
/** realistic contract code, e.g. AK270417 (8 characters like before) */
export const code = () => `AK27${digits(4)}`;
const ALL = { monday: true, tuesday: true, wednesday: true, thursday: true, friday: true, saturday: true, sunday: true };
export const isRefused = (s: number) => s >= 400 && s < 500;

let ready: Promise<void> | undefined;
/** find (or create, On hold) the own supplier and its product; skips the calling tests when that is not possible or not safe */
export async function ensureOwnSupplier(api: any) {
  if (!ready) ready = (async () => {
    const all = rows(await (await api.get('/supplier/suppliers?page=1&pageSize=1000')).json());
    let s = all.find((x: any) => String(x.name ?? '').trim() === OWN_SUPPLIER);
    if (!s) {
      const r = await api.raw('POST', '/supplier/suppliers', { data: {
        name: OWN_SUPPLIER, legalName: OWN_SUPPLIER, status: ONHOLD, productTypeIds: [DMC.productType.DesertSafari], email: REAL_NAMES.email('reservations al khayma'), phone: REAL_NAMES.phone,
        cityId: DMC.city.Dubai, isActive: true, defaultCurrency: { currencyId: DMC.currency.AED, isDefault: true, paymentTerm: 1, paymentTermValue: 30, advanceType: 1, advanceValue: 0 },
      } });
      const t = await r.text();
      if (r.status() >= 300) throw new Error(`could not create supplier "${OWN_SUPPLIER}": HTTP ${r.status()} ${t.slice(0, 200)}`);
      s = rows(await (await api.get('/supplier/suppliers?page=1&pageSize=1000')).json()).find((x: any) => String(x.name ?? '').trim() === OWN_SUPPLIER);
    }
    if (!s) throw new Error(`supplier "${OWN_SUPPLIER}" not found after create`);
    C.supplier = s.id;
    if (s.status !== ONHOLD) throw new Error(`SKIP: supplier "${OWN_SUPPLIER}" (id ${s.id}) is not On hold (status ${s.status}) - contracts could be approved or not edited; put it back On hold first`);
    // excursion service type / category from the catalog (no guessed ids)
    const cat = rows(await (await api.get(`/suppliers/service-catalog?supplierId=${C.supplier}`)).json());
    for (const c of cat) for (const ty of c.types ?? []) if (!C.stype && !c.isAccommodation && /excursion/i.test(ty.name ?? '')) { C.stype = ty.id; C.category = c.id; }
    for (const c of cat) if (!C.stype && !c.isAccommodation && /excursion|tour|activit/i.test(c.name ?? '')) { const ty = (c.types ?? []).find((x: any) => x.isActive !== false); if (ty) { C.stype = ty.id; C.category = c.id; } }
    if (!C.stype) throw new Error('SKIP: no Excursion service type in /suppliers/service-catalog');
    const list = async () => rows(await (await api.get(`/suppliers/${C.supplier}/products`)).json());
    let p = (await list()).find((x: any) => String(x.serviceName ?? '').trim() === OWN_PRODUCT);
    if (!p) {
      const r = await api.raw('POST', `/suppliers/${C.supplier}/products`, { data: { supplierId: C.supplier, serviceCategoryId: C.category, serviceTypeId: C.stype, serviceName: OWN_PRODUCT, cityId: DMC.city.Dubai, isActive: true, hasInternet: false, isSic: false, isChauffeur: false } });
      if (r.status() >= 300) throw new Error(`could not create product "${OWN_PRODUCT}": HTTP ${r.status()} ${(await r.text()).slice(0, 200)}`);
      p = (await list()).find((x: any) => String(x.serviceName ?? '').trim() === OWN_PRODUCT);
    }
    if (!p) throw new Error(`product "${OWN_PRODUCT}" not found after create`);
    C.product = p.id;
    if (p.serviceTypeId) C.stype = p.serviceTypeId;
  })();
  try { await ready; } catch (e: any) {
    const m = String(e?.message ?? e);
    test.skip(m.startsWith('SKIP:'), m);
    throw e;
  }
}

export const contractBody = (name: string, over: object = {}) => ({
  supplierId: C.supplier, serviceTypeId: C.stype, contractName: name, contractCode: code(), currencyId: DMC.currency.AED, rateBasis: 0, priority: 1, groupFrom: 0,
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

/** back to Draft and inactive (never Approved, never deleted) - only ever called for contracts of the own supplier */
export async function retire(api: any, id: number) {
  const r = await api.get(`${CONTRACTS}/${id}`);
  if (r.status() !== 200) return;
  const d = await r.json();
  if (d.supplierId !== C.supplier) return;          // safety: never touch a contract of a real supplier
  if (d.status !== 0) await api.raw('PUT', `${CONTRACTS}/${id}/status`, { data: { status: 0 } });
  if (d.isActive) await api.raw('DELETE', `${CONTRACTS}/${id}`);
}

export const allContracts = async (api: any) => rows(await (await api.get(`${CONTRACTS}?Page=1&PageSize=1000`)).json());

/** every contract of the own supplier ends Draft + inactive */
export async function retireAll(api: any, ids: number[] = []) {
  if (!C.supplier) return;
  const set = new Set<number>(ids);
  for (const c of rows(await (await api.get(`${CONTRACTS}?Page=1&PageSize=1000&SupplierId=${C.supplier}`)).json())) if (c.supplierId === C.supplier && (c.isActive || c.status !== 0)) set.add(c.id);
  for (const id of set) await retire(api, id);
}
