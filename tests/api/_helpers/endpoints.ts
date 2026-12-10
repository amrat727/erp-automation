// The read (GET) list endpoints the ERP screens call - found by scripts/probes/discover-api.mjs
// (reports/API/endpoints.json). `keys` = fields every row must have (taken from the 30 Nov 2026 build).
export type Endpoint = { name: string; path: string; keys: string[]; paged?: boolean };

export const LIST_ENDPOINTS: Endpoint[] = [
  { name: 'Suppliers', path: '/supplier/suppliers?page=1&pageSize=10', keys: ['id', 'code', 'name', 'approvalStatus'], paged: true },
  { name: 'Agents', path: '/agent/agents?page=1&pageSize=10', keys: ['agentId', 'agentName'], paged: true },
  { name: 'Contracts', path: '/suppliers/services/contracts?page=1&pageSize=10', keys: ['id', 'supplierId', 'contractName', 'contractCode', 'currencyCode'], paged: true },
  { name: 'Reservations', path: '/reservations?page=1&pageSize=10', keys: ['id', 'ref', 'status'], paged: true },
  { name: 'Quotes', path: '/quotes?page=1&pageSize=10', keys: ['id', 'ref', 'agentName', 'status'], paged: true },
  { name: 'Packages', path: '/packages?page=1&pageSize=10', keys: ['id', 'name', 'fromDate', 'toDate'], paged: true },
  { name: 'Enquiries', path: '/crm/enquiries', keys: ['id', 'ref', 'subject'] },
  { name: 'Users', path: '/core/application/users?page=1&pageSize=10', keys: ['id', 'userName', 'name', 'role', 'isActive'], paged: true },
  { name: 'Restriction groups', path: '/core/application/restrictions?page=1&pageSize=10', keys: ['id', 'name', 'isActive'], paged: true },
  { name: 'Departments', path: '/core/accounts/departments?page=1&pageSize=10', keys: ['id', 'name', 'isActive'], paged: true },
  { name: 'Countries', path: '/core/region/countries?page=1&pageSize=10', keys: ['id', 'code', 'name', 'isActive'], paged: true },
  { name: 'Cities', path: '/core/region/cities?page=1&pageSize=10', keys: ['id', 'code', 'name', 'countryId'], paged: true },
  { name: 'Airports', path: '/core/region/airports/admin?page=1&pageSize=10', keys: ['id', 'code', 'name', 'isActive'], paged: true },
  { name: 'Currencies lookup', path: '/core/lookups/currencies?take=50', keys: ['id', 'name', 'code'] },
  { name: 'Supplier lookup', path: '/core/lookups/suppliers?take=50', keys: ['id', 'name', 'code'] },
  { name: 'Agent statuses', path: '/core/lookups/agentstatuses?take=50', keys: ['id', 'name', 'code'] },
  { name: 'Sales channels', path: '/agent/agents/sales-channels', keys: ['id', 'name', 'kind'] },
  { name: 'Reservation statuses', path: '/core/application/statuses/active?scope=Reservation', keys: ['id', 'name'] },
];

// Single-object endpoints
export const OBJECT_ENDPOINTS: { name: string; path: string; keys: string[] }[] = [
  { name: 'Dashboard partners', path: '/dashboard/partners', keys: ['agents', 'suppliers', 'contracts'] },
  { name: 'Dashboard insights', path: '/dashboard/insights', keys: ['reservations', 'cancelledReservations', 'quotes', 'conversion'] },
  { name: 'My company', path: '/core/companies/mine', keys: ['id', 'code', 'name'] },
  { name: 'My permissions', path: '/core/application/users/me/permissions', keys: ['fullAccess', 'permissions'] },
  { name: 'Unread notifications', path: '/notifications/unread-count', keys: ['count'] },
];
