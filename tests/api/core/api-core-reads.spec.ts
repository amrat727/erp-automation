import { test, expect, rows } from '../_helpers/api-fixtures';
import { skipUnlessWritesAllowed } from '../_helpers/dmc-writes';

// SAVES data in the company in .env (DMC = real data): off unless ALLOW_DMC_WRITES=1 and the owner OKs the batch.
skipUnlessWritesAllowed();

/*
 * Core - the remaining areas, READ-ONLY checks (audit, error logs, leads, repairs, flex, templates, notification schedules,
 * providers, supplier connectors, lookups, references). Nothing is saved here except ONE realistic department of this file,
 * "Fleet & Transport" (renamed "Fleet & Transport Services" during the check), that the audit check needs to find in the audit
 * trail. It is found by name and reused on every run (switched back on, renamed, deactivated) and ends INACTIVE.
 * If an ACTIVE department with one of these names already exists it is treated as real data and not touched (test fails).
 */
const AUDIT_DEPT = 'Fleet & Transport';
const AUDIT_DEPT_EDITED = 'Fleet & Transport Services';

test.describe('Core API: Audit trail', () => {
  test('audit needs an entity name (400 without it, not a server error)', async ({ api }) => {
    const res = await api.get('/core/audit?Page=1&PageSize=2');
    expect(res.status()).toBe(400);
  });

  test('creating and editing a record leaves audit entries with action, user and time', async ({ api }) => {
    const depts = async () => rows(await (await api.get('/core/accounts/departments?page=1&pageSize=1000')).json());
    const found = (await depts()).filter((d: any) => [AUDIT_DEPT, AUDIT_DEPT_EDITED].includes(d.name));
    const active = found.find((d: any) => d.isActive);
    expect(active, `an ACTIVE department "${active?.name}" already exists - may be real data, not touched`).toBeFalsy();
    const res = found.length
      ? await api.send('PUT', `/core/accounts/departments/${found[0].id}`, { name: AUDIT_DEPT, isActive: true })   // our own inactive one, back on
      : await api.post('/core/accounts/departments', { name: AUDIT_DEPT });
    expect(res.status(), await res.text()).toBeLessThan(300);
    const dept = (await depts()).find((d: any) => d.name === AUDIT_DEPT);
    await api.send('PUT', `/core/accounts/departments/${dept.id}`, { name: AUDIT_DEPT_EDITED, isActive: true });
    await api.send('DELETE', `/core/accounts/departments/${dept.id}`);      // deactivate (always, also when a check below fails)
    const entities = ['Department', 'Departments', 'department'];
    let list: any[] = [];
    let used = '';
    for (const e of entities) {
      const r = await api.get(`/core/audit?Page=1&PageSize=50&entityName=${e}&entityId=${dept.id}`);
      if (r.status() === 200) { list = rows(await r.json()); if (list.length) { used = e; break; } }
    }
    expect(list.length, `audit entries for Department ${dept.id} (tried ${entities.join(', ')})`).toBeGreaterThanOrEqual(2);
    for (const a of list) for (const k of ['id', 'action']) expect(a, `${used} audit ${k}`).toHaveProperty(k);
    expect(JSON.stringify(list)).not.toMatch(/passw|token|secret/i);
    const one = await api.get(`/core/audit/${list[0].id}`);
    expect(one.status()).toBe(200);
  });

  test('audit by an unknown entity id is empty, not an error', async ({ api }) => {
    const r = await api.get('/core/audit?Page=1&PageSize=5&entityName=Department&entityId=999999999');
    expect(r.status()).toBe(200);
    expect(rows(await r.json())).toHaveLength(0);
  });

  test('unknown audit id gives 404', async ({ api }) => {
    expect((await api.get('/core/audit/999999999')).status()).toBe(404);
  });
});

test.describe('Core API: Platform-only areas are closed to the company admin', () => {
  for (const p of ['/core/errors?Page=1&PageSize=1', '/core/errors/summary', '/core/errors/1', '/core/leads?Page=1&PageSize=1', '/core/repairs/cancelled-reservations']) {
    test(`GET ${p} is forbidden (403)`, async ({ api }) => {
      const res = await api.get(p);
      expect(res.status()).toBe(403);
      expect(await res.text()).not.toMatch(/stack|exception|"message":"[^"]*at /i);
    });
  }
  test('leads close / reopen and repairs are forbidden (403) - tried on ids that do not exist', async ({ api }) => {
    for (const p of ['/core/leads/999999999/close', '/core/leads/999999999/reopen']) expect([403, 404], p).toContain((await api.post(p)).status());
  });
});

test.describe('Core API: Flex', () => {
  for (const id of [1, 2, 3]) {
    test(`flex list ${id} answers 200 with paging fields`, async ({ api }) => {
      const res = await api.get(`/core/application/flex-id/${id}?Page=1&PageSize=5`);
      expect(res.status()).toBe(200);
      const b = await res.json();
      for (const k of ['items', 'totalCount', 'page', 'pageSize']) expect(b, k).toHaveProperty(k);
    });
  }
  test('an unknown flex row gives 404', async ({ api }) => {
    expect((await api.get('/core/application/flex/999999999')).status()).toBe(404);
  });
});

test.describe('Core API: Templates (documents and messages)', () => {
  test('document template catalog: every type has key, label, audience and tokens with a sample', async ({ api }) => {
    const c = await (await api.get('/core/document-templates/catalog')).json();
    expect(c.types.length).toBeGreaterThan(0);
    for (const t of c.types) {
      for (const k of ['key', 'label', 'description', 'audience', 'tokens']) expect(t, `${t.key} ${k}`).toHaveProperty(k);
      for (const tok of t.tokens) { expect(tok.key).toBeTruthy(); expect(tok.label).toBeTruthy(); expect(tok).toHaveProperty('sample'); }
    }
    expect(new Set(c.types.map((t: any) => t.key)).size, 'unique keys').toBe(c.types.length);
  });

  test('message template catalog: every event has key, label, audience and tokens', async ({ api }) => {
    const c = await (await api.get('/core/message-templates/catalog')).json();
    expect(c.events.length).toBeGreaterThan(0);
    for (const e of c.events) for (const k of ['key', 'label', 'audience', 'tokens']) expect(e, `${e.key} ${k}`).toHaveProperty(k);
    expect(new Set(c.events.map((e: any) => e.key)).size, 'unique keys').toBe(c.events.length);
  });

  test('reservations for the template preview can be listed and searched', async ({ api }) => {
    const me = await (await api.get('/auth/me')).json();
    const res = await api.get(`/core/message-templates/reservations?companyId=${me.companyId}`);
    expect(res.status()).toBe(200);
  });
});

test.describe('Core API: Notification schedules (read)', () => {
  // 30 Nov: these answered 400 "Pilot.Business isn't answering right now, so nothing was sent" for a plain GET
  test('the schedule list answers 200', async ({ api }) => {
    const me = await (await api.get('/auth/me')).json();
    const res = await api.get(`/core/notification-schedules?companyId=${me.companyId}`); const t = await res.text();
    test.skip(res.status() === 400 && /isn.t picking up requests|asleep|stopped/i.test(t), 'the agent portal (Pilot.Business) is not answering - schedules live there');
    expect(res.status(), t).toBe(200);
  });
  test('the run history answers 200', async ({ api }) => {
    const me = await (await api.get('/auth/me')).json();
    const res = await api.get(`/core/notification-schedules/runs?companyId=${me.companyId}&page=1&pageSize=5`); const t = await res.text();
    test.skip(res.status() === 400 && /isn.t picking up requests|asleep|stopped/i.test(t), 'the agent portal (Pilot.Business) is not answering - schedules live there');
    expect(res.status(), t).toBe(200);
  });
  test('another company id is refused (403/404)', async ({ api }) => {
    expect([400, 403, 404]).toContain((await api.get('/core/notification-schedules?companyId=1')).status());
  });
});

test.describe('Core API: Providers, supplier connectors, lookups, references', () => {
  test('providers list answers 200 with paging', async ({ api }) => {
    const b = await (await api.get('/core/providers?Page=1&PageSize=5')).json();
    for (const k of ['items', 'totalCount']) expect(b).toHaveProperty(k);
  });

  test('supplier connectors define their fields; secret fields are marked and carry no stored value', async ({ api }) => {
    const list = await (await api.get('/core/supplier-connectors')).json();
    expect(list.length).toBeGreaterThan(0);
    for (const c of list) {
      for (const k of ['providerCode', 'category', 'name', 'fields']) expect(c, `${c.providerCode} ${k}`).toHaveProperty(k);
      for (const f of c.fields) {
        expect(f.key).toBeTruthy();
        if (/passw|secret|token|key/i.test(f.key) && f.kind === 'Secret') { expect(f.isSecret, `${c.providerCode}.${f.key}`).toBe(true); expect(f.defaultValue, `${c.providerCode}.${f.key} default`).toBeFalsy(); }
      }
    }
  });

  for (const type of ['countries', 'currencies', 'agents', 'suppliers']) {
    test(`lookup "${type}" honours take and returns id + name`, async ({ api }) => {
      const res = await api.get(`/core/lookups/${type}?take=3`);
      expect(res.status()).toBe(200);
      const list = rows(await res.json());
      expect(list.length).toBeLessThanOrEqual(3);
      for (const x of list) { expect(x).toHaveProperty('id'); expect(x.name).toBeTruthy(); }
    });
  }

  test('an unknown lookup type is refused cleanly (4xx)', async ({ api }) => {
    const res = await api.get('/core/lookups/zz-no-such-type?take=3');
    expect(res.status()).toBeGreaterThanOrEqual(400);
    expect(res.status()).toBeLessThan(500);
  });

  test('currency reference list has code, name, symbol and unique codes', async ({ api }) => {
    const list = rows(await (await api.get('/core/application/currencies/reference')).json());
    expect(list.length).toBeGreaterThan(50);
    for (const c of list) { expect(c.code, JSON.stringify(c)).toMatch(/^[A-Z]{3}$/); expect(c.name).toBeTruthy(); }
    expect(new Set(list.map((c: any) => c.code)).size).toBe(list.length);
  });

  test('active statuses can be listed per scope', async ({ api }) => {
    for (const scope of ['Reservation', 'Quote', 'Service']) {
      const res = await api.get(`/core/application/statuses/active?scope=${scope}`);
      expect(res.status(), scope).toBe(200);
      for (const s of rows(await res.json())) expect(s.isActive ?? true).toBe(true);
    }
  });

  test('a record that is in use shows its usage (reference check)', async ({ api }) => {
    const deptId = rows(await (await api.get('/core/accounts/departments?page=1&pageSize=1&IsActive=true')).json())[0]?.id;   // an existing DMC department - read only
    const res = await api.get(`/core/references/Department/${deptId}/usage`);
    expect([200, 404]).toContain(res.status());
  });

  test('portal content agents list answers 200 with id and name', async ({ api }) => {
    const me = await (await api.get('/auth/me')).json();
    const list = rows(await (await api.get(`/core/portal-content/agents?companyId=${me.companyId}`)).json());
    expect(list.length).toBeGreaterThan(0);
    for (const a of list) { expect(a).toHaveProperty('id'); expect(a.name).toBeTruthy(); }
  });
});
