import { rows } from './api-fixtures';

/** Shared helpers for the Supplier API specs. Suppliers cannot be removed, so every QA supplier is retired: Blocked + inactive, NEVER Approved. */
export const SUP = '/supplier/suppliers';
export const ONHOLD = 2, BLOCKED = 3;
export const STAMP = process.env.RUN_STAMP || 'KLMNPQ';

/** number of suppliers the volume run creates (default 20 - suppliers can never be deleted, so keep it small) */
export const SUP_BULK = Math.max(5, Number(process.env.API_SUPPLIER_BULK || 20));

export async function lookups(api: any) {
  const cities = rows(await (await api.get('/core/region/cities?page=1&pageSize=50&IsActive=true')).json());
  const currencies = rows(await (await api.get('/core/lookups/currencies?take=10')).json());
  return { cityId: cities[0].id as number, currencyId: currencies[0].id as number };
}

export const supplierBody = (l: any, name: string, over: object = {}) => ({
  name, legalName: `${name}`.slice(0, 100) + ' LLC', status: ONHOLD, productTypeIds: [1], email: 'qa.api.supplier@example.com', phone: '', cityId: l.cityId, isActive: true,
  defaultCurrency: { currencyId: l.currencyId, isDefault: true, paymentTerm: 1, paymentTermValue: 30, advanceType: 1, advanceValue: 0 }, ...over,
});

export const allSuppliers = async (api: any) => rows(await (await api.get(`${SUP}?page=1&pageSize=1000`)).json());

/** Block (never approve) and deactivate a supplier */
export async function retire(api: any, id: number, l: any) {
  const d = await (await api.get(`/suppliers/${id}`)).json();
  if (d.status !== BLOCKED) await api.send('PUT', `${SUP}/${id}`, supplierBody(l, String(d.name ?? '').trim() || `QA Auto API Supplier ${STAMP}`, { status: BLOCKED, email: d.email || 'qa.api.supplier@example.com', legalName: d.legalName ?? 'QA LLC' }));
  await api.send('DELETE', `${SUP}/${id}`);
}

/** retire every supplier whose name contains the marker and is not yet Blocked + inactive */
export async function retireAll(api: any, l: any, marker: string) {
  for (const s of (await allSuppliers(api)).filter((x: any) => String(x.name ?? '').includes(marker) && (x.isActive || x.status !== BLOCKED))) await retire(api, s.id, l);
}
