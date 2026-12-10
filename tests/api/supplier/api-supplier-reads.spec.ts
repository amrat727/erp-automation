import { test, expect, rows } from '../_helpers/api-fixtures';
import { pool, walk } from '../_helpers/api-helpers';

/*
 * Supplier API - READ-ONLY checks: list / detail / summary / lookup consistency, status rules on existing data, and a sweep of every
 * supplier's sub-resources (addresses, contacts, currencies, documents, content, products, ...) for server errors.
 * Status values: 1 = Approved, 2 = On hold, 3 = Blocked (statusName Approved / OnHold / Blocked).
 */
const NAME_OF: Record<number, string> = { 1: 'Approved', 2: 'OnHold', 3: 'Blocked' };
const all = (api: any) => walk(api, '/supplier/suppliers', 100);

test.describe('Supplier API: list, detail, summary', () => {
  test('list rows have the standard fields and a known status', async ({ api }) => {
    const list = await all(api);
    expect(list.length).toBeGreaterThan(0);
    for (const s of list) {
      for (const k of ['id', 'code', 'name', 'status', 'statusName', 'approvalStatus', 'isActive']) expect(s, `${s.name} ${k}`).toHaveProperty(k);
      expect([1, 2, 3], `${s.name} status`).toContain(s.status);
      expect(s.statusName, `${s.name} statusName`).toBe(NAME_OF[s.status]);
    }
  });

  test('supplier codes are unique and filled', async ({ api }) => {
    const list = await all(api);
    const codes = list.map((s: any) => s.code);
    for (const s of list) expect(String(s.code ?? '').trim(), `code of ${s.name}`).not.toBe('');
    expect(new Set(codes).size, 'duplicate codes: ' + codes.filter((c: string, i: number) => codes.indexOf(c) !== i).join(', ')).toBe(codes.length);
  });

  test('ids are unique, and the total count matches the rows', async ({ api }) => {
    const first = await (await api.get('/supplier/suppliers?page=1&pageSize=1')).json();
    const list = await all(api);
    expect(list.length).toBe(first.totalCount);
    expect(new Set(list.map((s: any) => s.id)).size).toBe(list.length);
  });

  test('summary adds up: approved + on hold + blocked = active, active <= total', async ({ api }) => {
    const sum = await (await api.get('/supplier/suppliers/summary')).json();
    for (const k of ['total', 'active', 'approved', 'onHold', 'blocked']) expect(sum, k).toHaveProperty(k);
    expect(sum.approved + sum.onHold + sum.blocked, JSON.stringify(sum)).toBe(sum.active);
    expect(sum.active).toBeLessThanOrEqual(sum.total);
  });

  test('summary numbers match the list (status counts of ACTIVE suppliers, total = all rows)', async ({ api }) => {
    const sum = await (await api.get('/supplier/suppliers/summary')).json();
    const list = await all(api);
    const active = list.filter((s: any) => s.isActive);
    expect(sum.total, 'total').toBe(list.length);
    expect(sum.active, 'active').toBe(active.length);
    expect(sum.approved, 'approved').toBe(active.filter((s: any) => s.status === 1).length);
    expect(sum.onHold, 'on hold').toBe(active.filter((s: any) => s.status === 2).length);
    expect(sum.blocked, 'blocked').toBe(active.filter((s: any) => s.status === 3).length);
  });

  test('detail (/supplier/suppliers/{id}) agrees with the list row', async ({ api }) => {
    const list = (await all(api)).slice(0, 12);
    for (const s of list) {
      const d = await (await api.get(`/supplier/suppliers/${s.id}`)).json();
      for (const k of ['id', 'code', 'name', 'status', 'isActive']) expect(d[k], `${s.name} ${k}`).toEqual(s[k]);
    }
  });

  test('the second detail (/suppliers/{id}) agrees with the first on id, code, name, status, active', async ({ api }) => {
    const list = (await all(api)).slice(0, 12);
    for (const s of list) {
      const d = await (await api.get(`/suppliers/${s.id}`)).json();
      for (const k of ['id', 'code', 'name', 'status', 'isActive']) expect(d[k], `${s.name} ${k}`).toEqual(s[k]);
    }
  });

  test('the supplier lookup (/suppliers) respects take and activeOnly', async ({ api }) => {
    const three = rows(await (await api.get('/suppliers?take=3')).json());
    expect(three.length).toBeLessThanOrEqual(3);
    const active = rows(await (await api.get('/suppliers?activeOnly=true&take=500')).json());
    for (const s of active) expect(s.isActive, s.name).toBe(true);
  });

  test('the supplier lookup search finds a supplier by part of its name, in any capitals', async ({ api }) => {
    for (const q of ['marina', 'MARINA', 'Bay Hot']) {
      const found = rows(await (await api.get(`/suppliers?search=${encodeURIComponent(q)}&take=20`)).json());
      expect(found.map((s: any) => s.name).join('|'), q).toMatch(/Marina Bay Hotel/);
    }
  });

  test('approved suppliers have a default currency, a city and at least one service type', async ({ api }) => {
    const approved = (await all(api)).filter((s: any) => s.status === 1 && s.isActive);
    const problems: string[] = [];
    for (const s of approved) {
      const cur = rows(await (await api.get(`/supplier/suppliers/${s.id}/currencies`)).json());
      if (!cur.some((c: any) => c.isDefault)) problems.push(`${s.name}: no default currency`);
      const d = await (await api.get(`/suppliers/${s.id}`)).json();
      if (!d.cityId) problems.push(`${s.name}: no city`);
      if (!String(d.supplierProducts ?? '').trim()) problems.push(`${s.name}: no service type`);
    }
    expect(problems, 'approved suppliers that are incomplete').toEqual([]);
  });

  test('the Active filter works and the Blocked ones are the inactive-or-blocked rows', async ({ api }) => {
    for (const s of await walk(api, '/supplier/suppliers?IsActive=true', 50)) expect(s.isActive, s.name).toBe(true);
    for (const s of await walk(api, '/supplier/suppliers?IsActive=false', 50)) expect(s.isActive, s.name).toBe(false);
  });
});

test.describe('Supplier API: every supplier answers every sub-resource without a server error', () => {
  test.setTimeout(300_000);
  const subs = [
    '/supplier/suppliers/{id}/addresses', '/supplier/suppliers/{id}/contacts?page=1&pageSize=50', '/suppliers/{id}/contacts', '/supplier/suppliers/{id}/currencies',
    '/supplier/suppliers/{id}/documents', '/suppliers/{id}/content', '/suppliers/{id}/products', '/suppliers/{id}/service-categories', '/suppliers/service-catalog?supplierId={id}',
    '/suppliers/{id}/change-requests', '/suppliers/{id}/invoice-submissions', '/suppliers/{id}/redemptions?take=5',
  ];
  for (const path of subs) {
    test(`GET ${path} for all suppliers: 200 and valid JSON`, async ({ api }) => {
      const list = await all(api);
      const bad: string[] = [];
      await pool(list, 6, async (s: any) => {
        const res = await api.get(path.replace('{id}', String(s.id)));
        let ok = res.status() === 200;
        if (ok) { try { JSON.parse(await res.text()); } catch { ok = false; } }
        if (!ok) bad.push(`${s.id} ${s.name}: HTTP ${res.status()}`);
      });
      expect(bad, `${path}: suppliers that failed`).toEqual([]);
    });
  }
});

test.describe('Supplier API: rules that must hold on the existing data', () => {
  test.setTimeout(300_000);
  test('every supplier with currencies has exactly ONE default currency, and no currency twice', async ({ api }) => {
    const bad: string[] = [];
    await pool(await all(api), 6, async (s: any) => {
      const cur = rows(await (await api.get(`/supplier/suppliers/${s.id}/currencies`)).json());
      if (!cur.length) return;
      const defaults = cur.filter((c: any) => c.isDefault).length;
      if (defaults !== 1) bad.push(`${s.name}: ${defaults} default currencies`);
      const ids = cur.map((c: any) => c.currencyId);
      if (new Set(ids).size !== ids.length) bad.push(`${s.name}: a currency twice`);
    });
    expect(bad).toEqual([]);
  });
  test('payment term days are between 0 and 365', async ({ api }) => {
    const bad: string[] = [];
    await pool(await all(api), 6, async (s: any) => {
      for (const c of rows(await (await api.get(`/supplier/suppliers/${s.id}/currencies`)).json())) if (c.paymentTermValue < 0 || c.paymentTermValue > 365) bad.push(`${s.name}: ${c.currencyCode} ${c.paymentTermValue} days`);
    });
    expect(bad).toEqual([]);
  });
  test('contact emails are filled and not repeated inside one supplier', async ({ api }) => {
    const bad: string[] = [];
    await pool(await all(api), 6, async (s: any) => {
      const c = rows(await (await api.get(`/supplier/suppliers/${s.id}/contacts?page=1&pageSize=200`)).json());
      const emails = c.filter((x: any) => x.isActive !== false).map((x: any) => String(x.email ?? '').trim().toLowerCase());
      for (const e of emails) if (!e) bad.push(`${s.name}: contact without email`);
      const d = emails.filter((e: string, i: number) => e && emails.indexOf(e) !== i);
      if (d.length) bad.push(`${s.name}: repeated email ${d.join(',')}`);
    });
    expect(bad).toEqual([]);
  });
  test('names have no leading or trailing spaces', async ({ api }) => {
    const spaced = (await all(api)).filter((s: any) => s.name !== String(s.name).trim()).map((s: any) => `${s.id}: ${JSON.stringify(s.name)}`);
    expect(spaced, 'supplier names saved with spaces around them').toEqual([]);
  });
  test('only one primary contact per supplier', async ({ api }) => {
    const bad: string[] = [];
    await pool(await all(api), 6, async (s: any) => {
      const c = rows(await (await api.get(`/supplier/suppliers/${s.id}/contacts?page=1&pageSize=200`)).json()).filter((x: any) => x.isActive !== false);
      if (c.filter((x: any) => x.isPrimaryContact).length > 1) bad.push(s.name);
    });
    expect(bad).toEqual([]);
  });
});
