// 8 Dec 2026 (WRITE, NEW company only): B2B travel agencies from data/real-company/agents.json with every sub-section:
// detail (country/city/market/account manager), primary + correspondence address, currencies with credit + payment terms,
// bank account per currency (valid IBAN / IFSC), products, credit line, amendment approval; created On hold, then Approved.
// No portal password is set (the user creates portal logins). Re-runnable: an agent with the same name is updated.
import fs from 'fs';
import 'dotenv/config';
import { api, list, items, note } from './seed-lib.mjs';
const D = JSON.parse(fs.readFileSync('data/real-company/agents.json', 'utf-8'));
const only = process.argv[2] ? process.argv[2].split(',') : null;
const [LOCAL, DOMAIN] = String(process.env.NEW_USER_EMAIL_DOMAIN || '').replace(/^@/, '').split('@');
if (!LOCAL || !DOMAIN) throw new Error('NEW_USER_EMAIL_DOMAIN must be a mailbox like name@domain');
const mail = tag => `${LOCAL}+${tag}@${DOMAIN}`;
const by = (arr, k = 'name', v = 'id') => Object.fromEntries(arr.map(x => [x[k], x[v]]));
const cur = by(await list('/core/application/currencies'), 'code');
const ctry = by(await list('/core/region/countries'), 'code');
const cities = Object.fromEntries((await list('/core/region/cities')).map(c => [c.code, c]));
const markets = await list('/core/region/markets');
const types = by(await list('/core/product/types'));
const users = await list('/core/application/users');
const manager = users.find(u => /sahil/i.test(u.fullName ?? u.name ?? u.userName))?.id ?? users[0]?.id; // until the sales team users exist
const exchangeTypeId = (await list('/accounts/exchangetypes'))[0]?.id;
const existing = (await api('GET', '/agent/agents?Page=1&PageSize=100')).json.items || [];

// ISO 13616 IBAN check digits for any country
const iban = (cc, bban) => { const n = (bban + cc + '00').toUpperCase().replace(/[A-Z]/g, ch => String(ch.charCodeAt(0) - 55)); let r = 0; for (const d of n) r = (r * 10 + +d) % 97; return cc + String(98 - r).padStart(2, '0') + bban; };
const digits = (seed, len) => { let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0; let s = ''; while (s.length < len) { h = (h * 1103515245 + 12345) >>> 0; s += String(h % 10); } return s; };
function bankFor(a, code) {
  const b = a.bank; if (!b) return null;
  const acct = digits(a.key + code, b.country === 'GB' ? 8 : b.country === 'SA' ? 18 : 16);
  const cc = b.country || 'AE';
  const ibanIfsc = b.ifsc ? b.ifsc : cc === 'AE' ? iban('AE', b.bankCode + acct) : cc === 'GB' ? iban('GB', 'BUKB' + b.sortCode + acct) : cc === 'SA' ? iban('SA', '10' + acct) : null; // Oman: no IBAN in use
  return { id: null, payTo: a.name, banker: b.banker, accountNumber: acct, ibanIfsc, swiftCode: b.swift, sortCode: b.sortCode ?? null, isPrimary: true };
}

for (const a of D.agents) {
  if (only && !only.includes(a.key)) continue;
  const c = cities[a.city], mk = markets.find(m => m.name === a.market);
  const body = {
    agentName: a.name, defaultCountryId: ctry[a.country], defaultStateId: c.stateId, defaultCityId: c.id, nationalityId: ctry[a.country], exchangeTypeId,
    defaultCurrencyId: cur[a.currency], paymentTermValue: a.termDays, paymentTerm: 1, creditAllowed: a.credit > 0, creditLimit: a.credit,
    status: 2, segment: 1, salesChannelId: (await api('GET', '/agent/agents/sales-channels')).json.find(s => s.kind === 1).id, clientType: 0,
    isOnline: a.status === 'approved', apiAccessEnabled: false, loginId: null, password: null, email: mail('agent.' + a.key), designation: a.designation,
    accountManagerUserId: manager, portalModules: null, markets: [{ id: mk.id, name: mk.name, isActive: true }], allotmentMarkets: [{ id: mk.id, name: mk.name, isActive: true }], isActive: true,
  };
  let hit = existing.find(x => x.agentName === a.name), id = hit?.agentId;
  if (!id) {
    const r = await api('POST', '/agent/agents', body);
    if (!r.ok) { console.log(`   !! ${a.name} NOT created`); continue; }
    id = typeof r.json === 'number' ? r.json : r.json?.agentId ?? r.json?.id;
  }
  note('agent', a.key, id);
  // addresses: primary (1) and correspondence (2)
  const addr = t => ({ addressType: t, addressLine1: a.address[0], addressLine2: a.address[1], countryId: ctry[a.country], stateId: c.stateId, cityId: c.id, phone: a.phone, email: mail('agent.' + a.key + (t === 1 ? '' : '.accounts')), fax: null });
  for (const t of [1, 2]) await api('PUT', `/agent/agents/${id}/addresses`, addr(t));
  // extra currencies (credit line per currency is shared with the default one - user 6 Dec)
  let have = (await api('GET', `/agent/agents/${id}/currencies`)).json || [];
  for (const [code, limit, days] of a.extraCurrencies || []) if (!have.some(x => x.currencyCode === code))
    await api('POST', `/agent/agents/${id}/currencies`, { currencyId: cur[code], isDefault: false, paymentTermValue: days, paymentTerm: 1, creditAllowed: limit > 0, creditLimit: limit });
  have = (await api('GET', `/agent/agents/${id}/currencies`)).json || [];
  for (const x of have) { const acc = bankFor(a, x.currencyCode); if (acc && !x.bankAccounts?.length) await api('PUT', `/agent/agents/${id}/currencies/${x.currencyId}/bank-accounts`, { accounts: [acc] }); }
  await api('PUT', `/agent/agents/${id}/products`, { productTypeIds: a.products.map(p => types[p]).filter(Boolean) });
  if (a.credit > 0) await api('PUT', `/agent/agents/${id}/credit`, { allowed: true, limit: a.credit, note: `Credit line approved by Finance: ${a.currency} ${a.credit.toLocaleString('en')} on ${a.termDays} days after invoice.` });
  await api('PUT', `/agent/agents/${id}/amendment-approval`, { agencyUsersCanAmendDirectly: false, subAgentsCanAmendDirectly: false });
  // approve (On hold -> Approved) unless the agency is still waiting for documents
  const det = (await api('GET', `/agent/agents/${id}`)).json;
  if (a.status === 'approved' && det.status !== 1) await api('PUT', `/agent/agents/${id}`, { ...det, ...body, status: 1, markets: body.markets, allotmentMarkets: body.allotmentMarkets });
  const fin = (await api('GET', `/agent/agents/${id}`)).json, cr = (await api('GET', `/agent/agents/${id}/credit`)).json;
  console.log(`-> ${id} ${fin.agentName} status ${fin.status} ${fin.defaultCityName} market ${fin.marketNames} manager ${fin.accountManagerName} credit ${cr.allowed} ${cr.limit} ${cr.defaultCurrency} currencies ${(await api('GET', `/agent/agents/${id}/currencies`)).json.map(x => x.currencyCode + (x.bankAccounts?.length ? '+bank' : '')).join('/')}`);
}
