import { rows } from './api-fixtures';
import { DMC, REAL_NAMES } from './dmc-data';

/*
 * Shared helpers for the Supplier API specs. The company is DMC (REAL data).
 * Suppliers cannot be removed, so every supplier a test creates is retired: Blocked + inactive.
 * A test only ever changes suppliers it created itself: they carry an @example.invalid email (OWN_MAIL), and the real DMC suppliers are refused outright.
 */
export const SUP = '/supplier/suppliers';
export const ONHOLD = 2, BLOCKED = 3;
/** run tag - used by the volume spec only, never put it in a saved value of the other specs */
export const STAMP = process.env.RUN_STAMP || 'KLMNPQ';

/** number of suppliers the volume run creates (default 20 - suppliers can never be deleted, so keep it small) */
export const SUP_BULK = Math.max(5, Number(process.env.API_SUPPLIER_BULK || 20));

/** every supplier a test creates gets an email in this domain - that is how "own" records are recognised */
export const OWN_MAIL = '@example.invalid';
export const MAIL = REAL_NAMES.email('Reservations Al Khayma');   // reservations.al.khayma@example.invalid

const REAL_SUPPLIER_IDS = new Set<number>(Object.values(DMC.supplier));
const norm = (s: any) => String(s ?? '').trim().replace(/\s+/g, ' ');

/** realistic text of exactly n characters (for length limits) */
export const longText = (n: number, phrase = 'Al Khayma Desert Camp and Bedouin Heritage Experiences Tourism Services ') =>
  phrase.repeat(Math.ceil(n / phrase.length) + 1).slice(0, n).replace(/ $/, 's');

/** DMC ids (dmc-data.ts); currency3 = a third currency if the lookup has one, else USD */
export async function lookups(api: any) {
  const cur = rows(await (await api.get('/core/lookups/currencies?take=50')).json()).map((c: any) => c.id as number);
  const known: number[] = [DMC.currency.AED, DMC.currency.USD];
  return {
    cityId: DMC.city.Dubai as number, otherCityId: DMC.city.AbuDhabi as number | undefined,
    currencyId: DMC.currency.AED as number, currency2: DMC.currency.USD as number, currency3: (cur.find((id: number) => !known.includes(id)) ?? DMC.currency.USD) as number,
    productTypeId: DMC.productType.DesertSafari as number,
  };
}

export const supplierBody = (l: any, name: string, over: object = {}) => ({
  name, legalName: /\bLLC$/.test(norm(name)) ? String(name).slice(0, 100) : `${String(name).slice(0, 96)} LLC`, status: ONHOLD,
  productTypeIds: [l.productTypeId ?? DMC.productType.DesertSafari], email: MAIL, phone: '', cityId: l.cityId, isActive: true,
  defaultCurrency: { currencyId: l.currencyId, isDefault: true, paymentTerm: 1, paymentTermValue: 30, advanceType: 1, advanceValue: 0 }, ...over,
});

export const allSuppliers = async (api: any) => rows(await (await api.get(`${SUP}?page=1&pageSize=1000`)).json());
/** ids of all suppliers now - take it before creating, to find what was created afterwards */
export const supplierIds = async (api: any) => new Set<number>((await allSuppliers(api)).map((s: any) => s.id));
const isOwnMail = (d: any) => String(d?.email ?? '').toLowerCase().endsWith(OWN_MAIL);

/** suppliers that appeared since `before` and belong to this test: our @example.invalid email, or exactly one of the names we sent */
export async function newOwn(api: any, before: Set<number>, names: string[] = []) {
  const out: any[] = [];
  for (const s of (await allSuppliers(api)).filter((x: any) => !before.has(x.id) && !REAL_SUPPLIER_IDS.has(x.id))) {
    if (names.map(norm).includes(norm(s.name)) || isOwnMail(await (await api.get(`/suppliers/${s.id}`)).json())) out.push(s);
  }
  return out;
}

/** Block (never approve) and deactivate a supplier the test created. Refuses the real DMC suppliers. */
export async function retire(api: any, id: number, l: any) {
  if (REAL_SUPPLIER_IDS.has(id)) throw new Error(`refusing to retire REAL DMC supplier ${id}`);
  const d = await (await api.get(`/suppliers/${id}`)).json();
  const name = norm(d.name).slice(0, 150) || REAL_NAMES.supplier[0];
  if (d.status !== BLOCKED) await api.send('PUT', `${SUP}/${id}`, supplierBody(l, name, { status: BLOCKED, email: isOwnMail(d) ? d.email : MAIL, legalName: norm(d.legalName).slice(0, 100) || name }));
  await api.send('DELETE', `${SUP}/${id}`);
}

/** retire every supplier created since `before` that is ours and not yet Blocked + inactive */
export async function retireNew(api: any, l: any, before: Set<number>, names: string[] = []) {
  for (const s of (await newOwn(api, before, names)).filter((x: any) => x.isActive || x.status !== BLOCKED)) await retire(api, s.id, l);
}

/** retire every OWN supplier (our email) whose name contains the marker and is not yet Blocked + inactive - also leftovers of an interrupted run */
export async function retireAll(api: any, l: any, marker: string) {
  for (const s of (await allSuppliers(api)).filter((x: any) => String(x.name ?? '').includes(marker) && (x.isActive || x.status !== BLOCKED) && !REAL_SUPPLIER_IDS.has(x.id))) {
    if (isOwnMail(await (await api.get(`/suppliers/${s.id}`)).json())) await retire(api, s.id, l);
  }
}

/** create a supplier and return its id from the answer (never look it up by name: earlier runs left Blocked twins with the same name) */
export async function createSupplier(api: any, l: any, name: string, over: object = {}) {
  const res = await api.post(SUP, supplierBody(l, name, over));
  if (res.status() !== 201) throw new Error(`create supplier "${name}": HTTP ${res.status()} ${(await res.text()).slice(0, 200)}`);
  return (await res.json()).id as number;
}

/** an EXISTING active contact role of DMC (never created by a test) - prefers Reservations / Sales / Operations / Accounts */
export async function contactRole(api: any) {
  const list = rows(await (await api.get('/core/application/contacttypes?page=1&pageSize=200&IsActive=true')).json()).filter((r: any) => r.isActive !== false);
  return list.find((r: any) => /reserv|sales|operat|account/i.test(String(r.name))) ?? list[0];
}
/** an existing INACTIVE contact role, if DMC has one */
export async function inactiveContactRole(api: any) {
  return rows(await (await api.get('/core/application/contacttypes?page=1&pageSize=200&IsActive=false')).json()).find((r: any) => r.isActive === false);
}

/** category + type ids of a product type in the service catalog of a supplier (catalog ids differ per company) */
export async function catalogPick(api: any, supplierId: number, typeId: number) {
  const cat = await (await api.get(`/suppliers/service-catalog?supplierId=${supplierId}`)).json();
  for (const c of Array.isArray(cat) ? cat : []) { const t = (c.types ?? []).find((x: any) => x.id === typeId); if (t) return { cat: c.id as number, type: t.id as number }; }
  return undefined;
}

/** realistic, distinct mailbox names: n=0 -> reservations.<tag>@example.invalid, ... */
const BOXES = ['reservations', 'sales', 'operations', 'accounts', 'groups', 'contracts', 'marketing', 'frontoffice', 'concierge', 'finance', 'purchasing', 'events'];
export const mailN = (n: number, tag: string) => `${BOXES[n % BOXES.length]}${n >= BOXES.length ? Math.floor(n / BOXES.length) + 1 : ''}.${tag}${OWN_MAIL}`;
