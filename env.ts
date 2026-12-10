import 'dotenv/config';

/*
 * ONE place for the addresses of the system under test.
 * Default = the current test environment; override in .env (or a CI secret) to run the SAME suite elsewhere:
 *   BASE_URL=https://erp.nexgenpilot.com        (back-office ERP)
 *   API_HOST=pilottest.runasp.net               (the API the ERP calls - used to block / watch saves)
 *   B2B_URL=https://b2b.nexgenpilot.com         (agent portal)
 */
export const BASE_URL = (process.env.BASE_URL || 'https://erp.nexgenpilot.com').replace(/\/$/, '');
export const API_HOST = process.env.API_HOST || 'pilottest.runasp.net';
export const API_URL = `https://${API_HOST}`;
// EVERY address the ERP website may send API calls to. 9 Dec 2026: the site calls ONLY apiproxy.<...>.workers.dev/pilot,
// so blocking API_HOST alone blocked nothing. Use this to block / watch saves.
export const API_URL_RE = new RegExp(`//(${API_HOST.replace(/\./g, '\\.')}|apiproxy\\.[^/]+)/`);
// ERP API base (28 Nov build: through the proxy). Override with API_BASE in .env
export const API_BASE = (process.env.API_BASE || 'https://apiproxy.sahilprojects6856.workers.dev/pilot').replace(/\/$/, '');
// WHO the tests log in as, and HOW the app shows them (profile, audit history "<name> created ...").
// Change the user in .env only. 9 Dec 2026: Sandbox was deleted; the test company is now DMC and its admin is Amrat.
export const ERP_USER = process.env.ERP_USERNAME || '';
export const ERP_USER_DISPLAY_NAME = process.env.ERP_USER_DISPLAY_NAME || ERP_USER;
export const ERP_COMPANY_NAME = process.env.ERP_COMPANY_NAME || 'Destination management';
export const B2B_URL =(process.env.B2B_URL || 'https://b2b.nexgenpilot.com').replace(/\/$/, '');
