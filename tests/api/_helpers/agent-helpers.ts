import { rows } from './api-fixtures';
import { DMC, REAL_NAMES } from './dmc-data';

/*
 * Shared helpers for the Agent API specs, on DMC (REAL data).
 * - make(): one-off agent with a realistic Indian agency name; retire() ends it Blocked + inactive.
 * - ensureAgent(): realistic agent found by exact name and reused every run (created only if missing); never retired.
 * - retire() only touches agents created by this process (never an existing DMC agent).
 */
export const AG = '/agent/agents';
export const ONHOLD = 2, APPROVED = 1, BLOCKED = 3;
/** random per process (kept for older importers; not used in agent names) */
export const RUN = Array.from({ length: 6 }, () => 'KLMNPQRSTV'[Math.floor(Math.random() * 10)]).join('');

/** sales channel / segment / client type copied at run time from an existing DMC agent (read only) */
const REF: { salesChannelId?: number; segment?: number; clientType?: number } = {};
export async function dmcRef(api: any) {
  if (REF.salesChannelId !== undefined) return REF;
  let r = await api.get(`${AG}/${DMC.agent.SahilChauhan}`);
  if (r.status() !== 200) r = await api.get(`${AG}/${(await allAgents(api))[0].agentId}`);
  const d = await r.json();
  Object.assign(REF, { salesChannelId: d.salesChannelId, segment: d.segment, clientType: d.clientType ?? 0 });
  return REF;
}

export const AGENT_EMAIL = REAL_NAMES.email('Rahul Iyer');   // @example.invalid: can never receive mail

/** accepted by POST /agent/agents (call dmcRef(api) once first; make() does) - Indian agency, AED, DMC admin as account manager */
export const agentBody = (name: string, over: object = {}) => ({
  email: AGENT_EMAIL, agentName: name, defaultCountryId: DMC.country.India, exchangeTypeId: DMC.exchangeTypeId, defaultCurrencyId: DMC.currency.AED,
  paymentTermValue: 30, paymentTerm: 1, creditAllowed: false, creditLimit: 0, status: ONHOLD, segment: REF.segment ?? 1, salesChannelId: REF.salesChannelId,
  clientType: REF.clientType ?? 0, isOnline: false, apiAccessEnabled: false, isActive: true, accountManagerUserId: DMC.adminUserId, ...over,
});

/** full PUT body rebuilt from an agent as read with GET (keeps its own values) */
export const bodyFrom = (d: any, over: object = {}) => agentBody(String(d.agentName ?? '').trim(), {
  email: d.email || AGENT_EMAIL, accountManagerUserId: d.accountManagerUserId ?? DMC.adminUserId, salesChannelId: d.salesChannelId ?? REF.salesChannelId,
  defaultCountryId: d.defaultCountryId ?? DMC.country.India, exchangeTypeId: d.exchangeTypeId ?? DMC.exchangeTypeId, defaultCurrencyId: d.defaultCurrencyId ?? DMC.currency.AED,
  segment: d.segment ?? REF.segment ?? 1, clientType: d.clientType ?? 0, paymentTermValue: d.paymentTermValue ?? 30, paymentTerm: d.paymentTerm ?? 1,
  creditAllowed: d.creditAllowed ?? false, creditLimit: d.creditLimit ?? 0, status: d.status ?? ONHOLD, ...over,
});

const FIRM = ['Shree Balaji', 'Sai Krupa', 'Navrang', 'Sahyadri', 'Ganga Sagar', 'Kaveri', 'Tulsi', 'Ashoka', 'Vrindavan', 'Kesari', 'Utsav', 'Prayag', 'Nilgiri', 'Chandni', 'Pushkar', 'Hampi', 'Gulmohar', 'Anand Vihar', 'Sitara', 'Madhuban'];
const KIND = ['Tours & Travels', 'Holidays Pvt Ltd', 'Travels Pvt Ltd', 'Journeys LLP', 'Leisure Pvt Ltd', 'Travel House'];
const CITY = ['Mumbai', 'Pune', 'Nashik', 'Surat', 'Ahmedabad', 'Jaipur', 'Indore', 'Nagpur', 'Kochi', 'Coimbatore', 'Lucknow', 'Chandigarh', 'Vadodara', 'Mysuru', 'Bhopal'];
const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
/** a realistic agency name, e.g. "Sai Krupa Holidays Pvt Ltd, Pune" (the tag is not used in the name) */
export const uniq = (_tag: string) => `${pick(FIRM)} ${pick(KIND)}, ${pick(CITY)}`;
/** a realistic name no agent on DMC has yet */
export async function freshName(api: any) {
  const taken = new Set((await allAgents(api)).map((a: any) => String(a.agentName ?? '').trim()));
  for (let i = 0; i < 50; i++) { const n = uniq(''); if (![...taken].some(t => t.includes(n))) return n; }
  throw new Error('no free realistic agent name');
}

export const allAgents = async (api: any) => rows(await (await api.get(`${AG}?page=1&pageSize=1000`)).json());

/** ids of agents created by this process - the only ones retire() may change */
const created = new Set<number>();
export const track = (id?: number) => { if (id) created.add(id); };

/** create an agent; returns the response, its id (if it was created) and the body sent */
export async function make(api: any, tag: string, over: object = {}, made?: number[]) {
  await dmcRef(api);
  const body = agentBody(uniq(tag), over);
  const res = await api.raw('POST', AG, { data: body });
  let json: any = null;
  try { json = await res.json(); } catch { /* not json */ }
  const id: number | undefined = res.status() === 201 || res.status() === 200 ? (json?.agentId ?? json?.id) : undefined;
  track(id);
  if (id && made) made.push(id);
  return { res, json, id, body };
}

/** realistic agent reused on every run: found by exact name (active first), activated if needed, created only if missing */
const reused = new Map<string, number>();
export async function ensureAgent(api: any, name: string, over: object = {}) {
  if (reused.has(name)) return reused.get(name)!;
  await dmcRef(api);
  const found = (await allAgents(api)).filter((a: any) => String(a.agentName ?? '').trim() === name).sort((a: any, b: any) => Number(b.isActive) - Number(a.isActive) || a.agentId - b.agentId)[0];
  let id: number | undefined = found?.agentId;
  if (id && !found.isActive) await api.raw('PUT', `${AG}/${id}/activate`);
  if (!id) {
    const m = await make(api, 'reuse', { agentName: name, ...over });
    if (!m.id) throw new Error(`agent "${name}" not created: ${m.res.status()} ${JSON.stringify(m.json)?.slice(0, 200)}`);
    id = m.id;
  }
  reused.set(name, id);
  return id;
}

/** change only the status of an agent (rebuilds the PUT body from the agent itself) */
export async function setStatus(api: any, id: number, status: number) {
  const d = await (await api.get(`${AG}/${id}`)).json();
  return api.raw('PUT', `${AG}/${id}`, { data: bodyFrom(d, { status }) });
}

/** Block (never approve) and deactivate an agent created by this process */
export async function retire(api: any, id: number) {
  if (!created.has(id)) throw new Error(`retire(${id}): not created by this test run - existing DMC agents are never changed`);
  const r = await api.get(`${AG}/${id}`);
  if (r.status() !== 200) return;
  const d = await r.json();
  if (d.status !== BLOCKED) await api.raw('PUT', `${AG}/${id}`, { data: bodyFrom(d, { status: BLOCKED }) });
  await api.raw('DELETE', `${AG}/${id}`);
}

/** retire the collected one-off agents (the marker argument is ignored: no name sweep on real data) */
export async function retireAll(api: any, ids: number[] = [], _marker?: string) {
  for (const id of new Set<number>(ids)) if (created.has(id)) await retire(api, id);
}

export const isRefused = (status: number) => status >= 400 && status < 500;
