import { test as base, request, APIRequestContext, APIResponse } from '@playwright/test';
import { API_BASE } from '../../../env';

/*
 * API tests talk to the ERP API directly (no browser).
 *   api     = logged in as the ERP company admin (token from POST /auth/login, ONE login per worker)
 *   anon    = no token at all (for the "must be refused" security checks)
 * Credentials come from .env (ERP_COMPANY_CODE / ERP_USERNAME / ERP_PASSWORD) - never written in a test.
 */
export type Api = {
  get: (path: string) => Promise<APIResponse>;
  post: (path: string, data?: unknown) => Promise<APIResponse>;
  send: (method: string, path: string, data?: unknown) => Promise<APIResponse>;
  /** any request with full control: headers, raw string body, content type */
  raw: (method: string, path: string, opts?: { data?: any; headers?: Record<string, string>; timeout?: number; multipart?: any }) => Promise<APIResponse>;
  token: string;
};

async function newContext(token?: string): Promise<APIRequestContext> {
  return request.newContext({
    baseURL: API_BASE + '/',
    extraHTTPHeaders: token ? { Authorization: `Bearer ${token}` } : {},
    ignoreHTTPSErrors: true,
  });
}
const rel = (p: string) => p.replace(/^\//, ''); // keep the /pilot prefix of the base URL

export async function login(code: string, user: string, password: string) {
  const ctx = await newContext();
  const res = await ctx.post('auth/login', { data: { companyCode: code, userName: user, password } });
  const body = await res.json().catch(() => ({}));
  await ctx.dispose();
  return { res, body };
}

export const test = base.extend<{ anon: Api }, { api: Api }>({
  api: [async ({}, use) => {
    const { res, body } = await login(process.env.ERP_COMPANY_CODE!, process.env.ERP_USERNAME!, process.env.ERP_PASSWORD!);
    if (res.status() !== 200 || !body.token) throw new Error(`API login failed: HTTP ${res.status()}`);
    const ctx = await newContext(body.token);
    await use({ get: p => ctx.get(rel(p)), post: (p, d) => ctx.post(rel(p), { data: d }), send: (m, p, d: any) => ctx.fetch(rel(p), d?.multipart ? { method: m, multipart: d.multipart } : { method: m, data: d }), raw: (m, p, o) => ctx.fetch(rel(p), { method: m, ...(o || {}), failOnStatusCode: false }), token: body.token });
    await ctx.dispose();
  }, { scope: 'worker' }],
  anon: async ({}, use) => {
    const ctx = await newContext();
    await use({ get: p => ctx.get(rel(p)), post: (p, d) => ctx.post(rel(p), { data: d }), send: (m, p, d: any) => ctx.fetch(rel(p), d?.multipart ? { method: m, multipart: d.multipart } : { method: m, data: d }), raw: (m, p, o) => ctx.fetch(rel(p), { method: m, ...(o || {}), failOnStatusCode: false }), token: '' });
    await ctx.dispose();
  },
});

export { expect } from '@playwright/test';

/** The list a screen shows, whatever the wrapper is called (plain array, items, data, results) */
export function rows(body: any): any[] {
  if (Array.isArray(body)) return body;
  for (const k of ['items', 'data', 'results', 'records']) if (Array.isArray(body?.[k])) return body[k];
  return [];
}
