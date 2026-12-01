import { rows } from './api-fixtures';

/** Shared helpers for the Agent API specs. QA agents cannot be removed, so every QA agent ends Blocked + inactive, NEVER Approved. */
export const AG = '/agent/agents';
export const AGENT_MARK = 'QA Auto API Agent';
export const ONHOLD = 2, APPROVED = 1, BLOCKED = 3;
/** random per process so re-runs never meet the names of an older run */
export const RUN = Array.from({ length: 6 }, () => 'KLMNPQRSTV'[Math.floor(Math.random() * 10)]).join('');

/** accepted by POST /agent/agents (the e-mail is required; account manager 2 = the admin user) */
export const agentBody = (name: string, over: object = {}) => ({
  email: 'qa.api.agent@example.com', agentName: name, defaultCountryId: 243, exchangeTypeId: 1, defaultCurrencyId: 161,
  paymentTermValue: 30, paymentTerm: 1, creditAllowed: false, creditLimit: 0, status: ONHOLD, segment: 1, salesChannelId: 2,
  clientType: 0, isOnline: false, apiAccessEnabled: false, isActive: true, accountManagerUserId: 2, ...over,
});

export const uniq = (tag: string) => `${AGENT_MARK} ${RUN} ${tag} ${Math.random().toString(36).slice(2, 6)}`;

export const allAgents = async (api: any) => rows(await (await api.get(`${AG}?page=1&pageSize=1000`)).json());

/** create an agent; returns the response, its id (if it was created) and the body sent */
export async function make(api: any, tag: string, over: object = {}, made?: number[]) {
  const body = agentBody(uniq(tag), over);
  const res = await api.raw('POST', AG, { data: body });
  let json: any = null;
  try { json = await res.json(); } catch { /* not json */ }
  const id: number | undefined = res.status() === 201 || res.status() === 200 ? (json?.agentId ?? json?.id) : undefined;
  if (id && made) made.push(id);
  return { res, json, id, body };
}

/** Block (never approve) and deactivate an agent */
export async function retire(api: any, id: number) {
  const r = await api.get(`${AG}/${id}`);
  if (r.status() !== 200) return;
  const d = await r.json();
  if (d.status !== BLOCKED) {
    await api.raw('PUT', `${AG}/${id}`, { data: agentBody(String(d.agentName ?? '').trim() || uniq('retired'), { status: BLOCKED, email: d.email || 'qa.api.agent@example.com', accountManagerUserId: d.accountManagerUserId ?? 2, salesChannelId: d.salesChannelId ?? 2, defaultCountryId: d.defaultCountryId ?? 243, exchangeTypeId: d.exchangeTypeId ?? 1, segment: d.segment ?? 1, clientType: d.clientType ?? 0 }) });
  }
  await api.raw('DELETE', `${AG}/${id}`);
}

/** retire every QA agent of this run (by the run marker) that is not yet Blocked + inactive, plus the ids that were collected */
export async function retireAll(api: any, ids: number[] = [], marker = `${AGENT_MARK} ${RUN}`) {
  const set = new Set<number>(ids);
  for (const a of await allAgents(api)) if (String(a.agentName ?? '').includes(marker) && (a.isActive || a.status !== BLOCKED)) set.add(a.agentId);
  for (const id of set) await retire(api, id);
}

export const isRefused = (status: number) => status >= 400 && status < 500;
