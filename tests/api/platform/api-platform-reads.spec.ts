import { test, expect, rows } from '../_helpers/api-fixtures';

/*
 * Platform area - READ-ONLY copy of api-platform.spec.ts, safe for a company with real data (DMC).
 * Only GET calls (with and without a token): no chat group, help article, policy, configuration, notification
 * "read" mark, AI call or public form is sent. The write and "invalid input" checks stay in api-platform.spec.ts,
 * which must only run on a test company. Company and user ids come from /auth/me (no fixed ids).
 */
const isRefused = (s: number) => s >= 400 && s < 500;
const RUN = Array.from({ length: 6 }, () => 'KLMNPQRSTV'[Math.floor(Math.random() * 10)]).join('');
const INTERNAL = /at [A-Z][\w.]+\.[\w<>]+\(|System\.[A-Z]\w+Exception|NullReferenceException|Microsoft\.(EntityFrameworkCore|Data\.SqlClient)|SqlException|stack ?trace|Server=[^;]+;|Data Source=|Password=|User ID=|Initial Catalog=/i;
const SECRET_VALUE = /Server=[^;]+;|Data Source=|Password=[^;]+|AccountKey=|SharedAccessKey=|sk-[A-Za-z0-9_-]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY|eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,}|AKIA[0-9A-Z]{16}|xox[bp]-/;
const SECRET_KEY = /pass(word)?|pwd|secret|connection ?string|api[-_ ]?key|access[-_ ]?key|private[-_ ]?key|token|signing ?key|jwt[-_ ]?key|credential/i;
const masked = (v: any) => v === null || v === undefined || typeof v === 'boolean' || typeof v === 'number' || (typeof v === 'string' && (/^[*•x.]*$/i.test(v) || /^\(?(hidden|masked|set|not set|configured)\)?$/i.test(v)));
/** key paths whose value looks like an exposed secret (paths only - never the value) */
function secretPaths(o: any, p = ''): string[] {
  const out: string[] = [];
  if (o && typeof o === 'object') { for (const k of Object.keys(o)) { const v = o[k]; const path = p ? `${p}.${k}` : k;
    if (v && typeof v === 'object') out.push(...secretPaths(v, path));
    else if ((SECRET_KEY.test(k) && !/^has|label|help|hint|description|placeholder|expir|lifetime|minutes|enabled|required|length/i.test(k) && !masked(v)) || (typeof v === 'string' && SECRET_VALUE.test(v) && !/…|<[^>]+>|\.\.\./.test(v))) out.push(path + ` (length ${String(v).length})`); } }
  return out;
}

let me: { userId: number; companyId: number; companyName: string };
test.beforeAll(async ({ api }) => { me = await (await api.get('/auth/me')).json(); });

// ------------------------------------------------------------------ security (GET endpoints only)
const GUARDED = ['/chat/contacts', '/chat/conversations', '/chat/conversations/1/messages', '/chat/search?q=a', '/chat/moderation/conversations', '/chat/attachments/1/download',
  '/system/help', '/system/help/manage', '/system/help/options', '/system/help/1',
  '/intelligence/datasets', '/intelligence/datasets/Agent', '/intelligence/datasets/Agent/values?field=AgentName', '/intelligence/reports', '/intelligence/published',
  '/system/data-retention/catalog', '/system/data-retention/policies', '/system/data-retention/log', '/system/data-retention/records/Reservation/1',
  '/system/configurations', '/system/configurations/values', '/core/environment-settings',
  '/notifications/types', '/notifications/unread-count', '/auth/me', '/auth/userdetails', '/auth/submenu/1', '/crm/feedback'];

test.describe('Platform security (reads): no token and bad tokens are refused with 401', () => {
  test('no token -> 401 on every platform GET endpoint', async ({ anon }) => {
    const bad: string[] = [];
    for (const p of [...GUARDED, `/core/companies/${me.companyId}/email-sending`]) { const s = (await anon.get(p)).status(); if (s !== 401) bad.push(`GET ${p} -> ${s}`); }
    expect(bad, 'every call without a token must be 401').toEqual([]);
  });
  test('garbage token, unsigned (alg none) token and a token with a broken signature -> 401', async ({ anon, api }) => {
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const none = `${b64({ alg: 'none', typ: 'JWT' })}.${b64({ sub: String(me.userId), userId: me.userId, companyId: me.companyId, role: 'CompanyAdmin', exp: 4102444800 })}.`;
    const parts = api.token.split('.'); const broken = `${parts[0]}.${parts[1]}.${parts[2].slice(0, -4)}${parts[2].slice(-4) === 'AAAA' ? 'BBBB' : 'AAAA'}`;
    const bad: string[] = [];
    for (const [label, tok] of [['garbage', 'garbage-token'], ['alg none', none], ['broken signature', broken], ['empty bearer', '']] as [string, string][])
      for (const p of GUARDED) { const s = (await anon.raw('GET', p, { headers: { Authorization: `Bearer ${tok}` } })).status(); if (s !== 401) bad.push(`${label}: GET ${p} -> ${s}`); }
    expect(bad, 'a token that is not a valid signed token must be 401').toEqual([]);
  });
});

// ------------------------------------------------------------------ chat
test.describe('Chat: reads', () => {
  test('contacts: list of people of the own company, no secrets', async ({ api }) => {
    const r = await api.get('/chat/contacts'); expect(r.status()).toBe(200); const l = await r.json(); const t = JSON.stringify(l.map((c: any) => ({ ...c, avatarUrl: undefined })));
    expect(Array.isArray(l)).toBe(true);
    for (const c of l) { expect(typeof c.id).toBe('number'); expect(c.name).toBeTruthy(); }
    expect(l.some((c: any) => c.id === me.userId), 'the logged-in user is not its own contact').toBe(false);
    expect(t).not.toMatch(/passw|hash|salt|refreshToken|"token"|twoFactor|"email"/i);
  });
  test('contacts: only users of the own company (the platform "Pilot Support" user is recorded, not failed)', async ({ api }) => {
    const contacts = await (await api.get('/chat/contacts')).json();
    const own = new Set(rows(await (await api.get('/core/application/users?page=1&pageSize=1000')).json()).map((u: any) => u.id));
    // OPEN QUESTION (13 Dec, DMC): user 1 "Platform Administrator" (designation "Pilot Support") is in the DMC contact list.
    // Probably on purpose (customers chat with support) - ask the owner before raising it as a bug.
    const support = contacts.filter((c: any) => c.id === 1);
    if (support.length) test.info().annotations.push({ type: 'question', description: `chat contacts include user 1 "${support[0].name}" (${support[0].designation || '-'}) of the platform company` });
    const foreign = contacts.filter((c: any) => c.id !== 1 && !own.has(c.id)).map((c: any) => `${c.id} ${c.name}`);
    expect(foreign, 'the chat contact list of a company should only list that company\'s users').toEqual([]);
  });
  test('conversations (with and without archived), search and moderation answer with lists', async ({ api }) => {
    for (const p of ['/chat/conversations', '/chat/conversations?includeArchived=true', '/chat/conversations?includeArchived=maybe']) expect((await api.get(p)).status(), p).toBeLessThan(500);
    const s = await api.get('/chat/search?q=a&page=1&pageSize=5'); expect(s.status()).toBe(200); expect(await s.json()).toMatchObject({ page: 1, pageSize: 5 });
    const m = await api.get('/chat/moderation/conversations?page=1&pageSize=5'); expect(m.status()).toBe(200); expect(Array.isArray((await m.json()).items)).toBe(true);
  });
  test('search with odd values never gives a 500', async ({ api }) => {
    const bad: string[] = [];
    for (const q of ['', 'q=', 'q=' + 'a'.repeat(5000), 'q=' + encodeURIComponent("x' OR '1'='1"), 'q=%00', 'q=a&page=0&pageSize=0', 'q=a&page=-1&pageSize=-5', 'q=a&pageSize=100000', 'q=a&page=abc', 'q=a&conversationId=999999999', 'q=a&conversationId=abc', 'q=' + encodeURIComponent('<script>alert(1)</script>')]) {
      const s = (await api.get(`/chat/search?${q}`)).status(); if (s >= 500) bad.push(`${q.slice(0, 40)} -> ${s}`);
    }
    expect(bad).toEqual([]);
  });
  test('conversations of other people / other companies cannot be read (ids 1..5 that are not ours)', async ({ api }) => {
    const mine = new Set(rows(await (await api.get('/chat/conversations?includeArchived=true')).json()).map((c: any) => c.id));
    const leaks: string[] = [];
    for (let id = 1; id <= 5; id++) { if (mine.has(id)) continue;
      const r = await api.get(`/chat/conversations/${id}/messages?page=1&pageSize=5`); const t = await r.text();
      if (r.status() === 200 && rows(JSON.parse(t)).length) leaks.push(`GET /chat/conversations/${id}/messages -> 200 with ${rows(JSON.parse(t)).length} messages`);
      else if (r.status() !== 200 && !isRefused(r.status())) leaks.push(`GET /chat/conversations/${id}/messages -> ${r.status()}`);
      const a = await api.get(`/chat/attachments/${id}/download`); if (a.status() === 200) leaks.push(`GET /chat/attachments/${id}/download -> 200`); else if (!isRefused(a.status())) leaks.push(`attachment ${id} -> ${a.status()}`);
    }
    expect(leaks, 'messages / files of conversations the user is not part of must be refused').toEqual([]);
  });
  test('unknown and odd ids (GET): 404 / 400, never 200 or 500', async ({ api }) => {
    const bad: string[] = [];
    for (const p of ['/chat/conversations/999999999/messages', '/chat/attachments/999999999/download', '/chat/moderation/conversations/999999999/messages']) { const s = (await api.get(p)).status(); if (!isRefused(s)) bad.push(`GET ${p} -> ${s}`); }
    for (const b of ['0', '-1', 'abc', '99999999999999999999']) { const s = (await api.get(`/chat/conversations/${b}/messages`)).status(); if (s >= 500 || s === 200) bad.push(`messages of ${b} -> ${s}`); }
    expect(bad, 'unknown chat ids must be refused').toEqual([]);
  });
  test('moderation messages of an unknown conversation -> 404', async ({ api }) => {
    expect((await api.get('/chat/moderation/conversations/999999999/messages')).status()).toBe(404);
  });
});

// ------------------------------------------------------------------ help
test.describe('Help: reads', () => {
  test('help, manage and options answer with sections / articles / screens', async ({ api }) => {
    const h = await (await api.get('/system/help')).json(); expect(Array.isArray(h.sections)).toBe(true); expect(Array.isArray(h.articles)).toBe(true);
    for (const a of h.articles) expect(a.title).toBeTruthy();
    const m = await (await api.get('/system/help/manage')).json(); expect(Array.isArray(m.sections)).toBe(true);
    const o = await (await api.get('/system/help/options')).json(); expect(Array.isArray(o.screens)).toBe(true); expect(o.screens.length).toBeGreaterThan(5);
  });
  test('every article listed in help can be opened by id and matches the list', async ({ api }) => {
    const h = await (await api.get('/system/help')).json(); const bad: string[] = [];
    for (const a of h.articles.slice(0, 15)) { const r = await api.get(`/system/help/${a.id}`); if (r.status() !== 200) { bad.push(`${a.id} -> ${r.status()}`); continue; } const d = await r.json(); if ((d.title ?? d.article?.title) !== a.title) bad.push(`${a.id} title differs`); }
    expect(bad).toEqual([]);
  });
  test('the reader list only shows published articles', async ({ api }) => {
    const h = await (await api.get('/system/help')).json();
    expect(h.articles.filter((a: any) => a.published === false).map((a: any) => a.id), 'the reader list must not contain unpublished articles').toEqual([]);
  });
  test('unknown and odd article ids (GET) -> 404 / 400, never 500', async ({ api }) => {
    const bad: string[] = [];
    { const s = (await api.get('/system/help/999999999')).status(); if (!isRefused(s)) bad.push(`GET /system/help/999999999 -> ${s}`); }
    for (const b of ['0', '-1', 'abc', '99999999999999999999']) { const s = (await api.get(`/system/help/${b}`)).status(); if (s >= 500 || s === 200) bad.push(`GET help ${b} -> ${s}`); }
    expect(bad, 'unknown help ids must be refused').toEqual([]);
  });
});

// ------------------------------------------------------------------ intelligence (datasets only, no query / AI call)
test.describe('Intelligence: datasets (reads)', () => {
  test('datasets list and one dataset: fields with types', async ({ api }) => {
    const l = await (await api.get('/intelligence/datasets')).json(); expect(l.length).toBeGreaterThan(10);
    for (const d of l) { expect(d.key).toBeTruthy(); expect(d.label).toBeTruthy(); }
    const d = await (await api.get('/intelligence/datasets/Agent')).json(); expect(d.key).toBe('Agent'); expect(d.fields.length).toBeGreaterThan(5);
    for (const f of d.fields) expect(['number', 'text', 'date', 'boolean', 'datetime', 'money', 'enum']).toContain(f.dataType);
  });
  test('datasets do not offer system / security tables of the platform', async ({ api }) => {
    const keys = (await (await api.get('/intelligence/datasets')).json()).map((d: any) => d.key);
    expect(keys.filter((k: string) => /^(User|Users|Company|Companies|RefreshToken|AspNet|Password|ApiKey|Secret|AuditLog)$/i.test(k)), 'user / company / token tables must not be reportable').toEqual([]);
    const fields = (await (await api.get('/intelligence/datasets/Agent')).json()).fields.map((f: any) => f.path);
    expect(fields.filter((f: string) => /password|hash|salt|secret|token|apikey/i.test(f)), 'no password / secret fields in a dataset').toEqual([]);
  });
  test('dataset values only contain the own company\'s data (agent names = own agent list)', async ({ api }) => {
    const own = new Set(rows(await (await api.get('/agent/agents?page=1&pageSize=1000')).json()).map((a: any) => String(a.agentName).trim()));
    const vals: string[] = await (await api.get('/intelligence/datasets/Agent/values?field=AgentName')).json();
    expect(vals.filter(v => !own.has(String(v).trim())), 'values that are not agents of the own company').toEqual([]);
  });
  test('unknown dataset / field and odd values never give a 500', async ({ api }) => {
    const bad: string[] = [];
    for (const [p, exp] of [['/intelligence/datasets/NoSuchDataset', 404], ['/intelligence/datasets/' + 'a'.repeat(3000), 0], ['/intelligence/datasets/..%2F..%2Fetc', 0], ['/intelligence/datasets/Agent/values?field=NoSuchField', 400], ['/intelligence/datasets/Agent/values', 0],
      ['/intelligence/datasets/Agent/values?field=' + encodeURIComponent('AgentName; DROP TABLE Agents--'), 400], ['/intelligence/datasets/Agent/values?field=AgentName&search=' + encodeURIComponent("x' OR '1'='1"), 0], ['/intelligence/datasets/Agent/values?field=AgentName&search=' + 'a'.repeat(5000), 0], ['/intelligence/reports/999999999', 404]] as [string, number][]) {
      const s = (await api.get(p)).status(); if (s >= 500 || (exp && s !== exp)) bad.push(`${p.slice(0, 70)} -> ${s} (expected ${exp || '<500'})`);
    }
    expect(bad).toEqual([]);
  });
  test('search with SQL text in dataset values finds nothing (no injection)', async ({ api }) => {
    const r = await api.get('/intelligence/datasets/Agent/values?field=AgentName&search=' + encodeURIComponent(`zq${RUN}' OR '1'='1`)); expect(r.status()).toBeLessThan(500);
    if (r.status() === 200) expect((await r.json()).length).toBe(0);
  });
});

// ------------------------------------------------------------------ data retention, system configuration (reads only)
test.describe('Data retention and system configuration: reads', () => {
  test('retention catalog and policies: every module has a policy, anchors and fields come from the catalog', async ({ api }) => {
    const cat = await (await api.get('/system/data-retention/catalog')).json(); const pol = await (await api.get('/system/data-retention/policies')).json();
    expect(cat.length).toBeGreaterThan(0);
    for (const c of cat) { const p = pol.find((x: any) => x.module === c.key); expect(p, `policy for ${c.key}`).toBeTruthy();
      expect(c.anchors.map((a: any) => a.key)).toContain(p.anchor); for (const f of p.fields) expect(c.fields.map((x: any) => x.key)).toContain(f); }
  });
  test('retention log and record reads: odd paging never 500, unknown records -> 4xx', async ({ api }) => {
    const bad: string[] = [];
    for (const q of ['page=1&pageSize=5', 'page=0&pageSize=0', 'page=-1&pageSize=-5', 'pageSize=100000', 'page=abc', 'module=NoSuch', 'search=' + 'a'.repeat(5000), 'search=' + encodeURIComponent("x' OR '1'='1")]) { const s = (await api.get(`/system/data-retention/log?${q}`)).status(); if (s >= 500) bad.push(`log ${q.slice(0, 30)} -> ${s}`); }
    for (const p of ['/system/data-retention/records/Reservation/999999999', '/system/data-retention/records/NoSuchModule/1']) { const s = (await api.get(p)).status(); if (!isRefused(s)) bad.push(`GET ${p} -> ${s}`); }
    expect(bad).toEqual([]);
  });
  test('configuration: every value belongs to a definition and is one of its options', async ({ api }) => {
    const defs = await (await api.get('/system/configurations')).json(); const vals = await (await api.get('/system/configurations/values')).json();
    for (const d of defs) { expect(d.key).toBeTruthy(); expect(d.type).toBeTruthy(); }
    const bad: string[] = [];
    for (const [k, v] of Object.entries(vals)) { const d = defs.find((x: any) => x.key === k); if (!d) { bad.push(`${k}: no definition`); continue; } if (d.type === 'select' && d.options?.length && !d.options.some((o: any) => o.value === v)) bad.push(`${k}: value not an option`); }
    expect(bad).toEqual([]);
  });
  test('environment settings: company admin is refused, or answered without secrets', async ({ api }) => {
    const r = await api.get('/core/environment-settings'); const t = await r.text();
    expect(r.status()).toBeLessThan(500);
    if (r.status() === 200) { expect(secretPaths(JSON.parse(t)), 'settings that expose a secret value (paths only)').toEqual([]); expect(SECRET_VALUE.test(t), 'no connection string / key / token text').toBe(false); }
    else expect(r.status()).toBe(403);
  });
});

// ------------------------------------------------------------------ company e-mail sending (read only, no test mail)
test.describe('Company e-mail sending: reads', () => {
  test('own company: settings readable, the SMTP password is never returned', async ({ api }) => {
    const r = await api.get(`/core/companies/${me.companyId}/email-sending`); expect(r.status()).toBe(200); const d = JSON.parse(await r.text());
    expect(Array.isArray(d.providers)).toBe(true); expect(d.companyName).toBe(me.companyName);
    if (d.account) { expect(typeof d.account.hasPassword).toBe('boolean'); expect(Object.keys(d.account).filter(k => /pass|secret|token/i.test(k) && k !== 'hasPassword' && !masked(d.account[k])), 'password fields with a value').toEqual([]); }
    expect(secretPaths(d.account ?? {}), 'secret values (paths only)').toEqual([]);
  });
  test('other / unknown company ids: GET is refused', async ({ api }) => {
    const bad: string[] = [];
    for (const id of [1, 2, 3, 999999999]) { if (id === me.companyId) continue; const s = (await api.get(`/core/companies/${id}/email-sending`)).status(); if (!isRefused(s)) bad.push(`GET company ${id} -> ${s}`); }
    expect(bad).toEqual([]);
  });
});

// ------------------------------------------------------------------ notifications (no "mark read")
test.describe('Notifications: reads', () => {
  test('types: list of type + count', async ({ api }) => {
    const r = await api.get('/notifications/types'); expect(r.status()).toBe(200); const l = await r.json();
    expect(Array.isArray(l)).toBe(true); for (const x of l) { expect(typeof x.type).toBe('string'); expect(x.count).toBeGreaterThanOrEqual(0); }
  });
  test('types counts = notifications in the list per type', async ({ api }) => {
    const types = await (await api.get('/notifications/types')).json(); const bad: string[] = [];
    for (const t of types.slice(0, 6)) { const l = await (await api.get(`/notifications?page=1&pageSize=1&type=${encodeURIComponent(t.type)}`)).json(); const total = l.totalCount ?? l.total ?? rows(l).length; if (total !== t.count) bad.push(`${t.type}: types says ${t.count}, list says ${total}`); }
    expect(bad).toEqual([]);
  });
});

// ------------------------------------------------------------------ auth, health, feedback
test.describe('Auth, health and CRM feedback: reads', () => {
  test('me and userdetails: own user and company, no secrets', async ({ api }) => {
    expect(me.userId).toBeGreaterThan(0); expect(me.companyId).toBeGreaterThan(0); expect(me.companyName).toBeTruthy();
    const t = await (await api.get('/auth/userdetails')).text(); expect(t).not.toMatch(/passwordHash|"password"\s*:\s*"[^"]|twoFactorSecret|refreshToken|securityStamp/i);
  });
  test('submenu: unknown and odd parent ids never 500', async ({ api }) => {
    const bad: string[] = [];
    for (const id of ['999999999', '0', '-1', 'abc']) { const s = (await api.get(`/auth/submenu/${id}`)).status(); if (s >= 500) bad.push(`${id} -> ${s}`); }
    expect(bad).toEqual([]);
  });
  test('health: anonymous 200, no internal details', async ({ anon }) => {
    const r = await anon.get('/health'); expect(r.status()).toBe(200); const t = await r.text();
    expect(t).not.toMatch(INTERNAL); expect(t).not.toMatch(/version|machine|host(name)?|database|sql|redis|\\\\|C:\\/i);
  });
  test('crm feedback: summary adds up, odd filters never 500', async ({ api }) => {
    const d = await (await api.get('/crm/feedback')).json(); expect(d.summary).toBeTruthy();
    const sum = Object.values(d.summary.byRating as Record<string, number>).reduce((a, b) => a + b, 0); expect(sum).toBe(d.summary.count); expect(d.items.length).toBe(d.summary.count);
    const bad: string[] = [];
    for (const q of ['rating=0', 'rating=6', 'rating=-1', 'rating=abc', 'reservationId=999999999', 'reservationId=abc', 'search=' + 'a'.repeat(5000), 'search=' + encodeURIComponent("x' OR '1'='1")]) { const s = (await api.get(`/crm/feedback?${q}`)).status(); if (s >= 500) bad.push(`${q.slice(0, 30)} -> ${s}`); }
    expect(bad).toEqual([]);
  });
});
