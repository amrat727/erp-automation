import fs from 'fs';
import path from 'path';

// Reads tests/api/swagger.json (saved from https://pilottest.runasp.net/swagger/v1/swagger.json on 30 Nov 2026).
// Refresh it with:  curl -s https://pilottest.runasp.net/swagger/v1/swagger.json -o tests/api/swagger.json
export type Op = { method: string; path: string; tag: string; id: string; hasPathParam: boolean; requiredQuery: string[]; multipart: boolean; guidParams: string[] };

const spec = JSON.parse(fs.readFileSync(path.join(__dirname, 'swagger.json'), 'utf-8'));

export const ALL_OPS: Op[] = [];
for (const [p, item] of Object.entries<any>(spec.paths)) {
  for (const [m, d] of Object.entries<any>(item)) {
    if (!['get', 'post', 'put', 'delete', 'patch'].includes(m)) continue;
    const params = [...(item.parameters || []), ...(d.parameters || [])];
    ALL_OPS.push({
      method: m.toUpperCase(), path: p, tag: (d.tags || ['-'])[0], id: d.operationId || '',
      hasPathParam: /\{/.test(p),
      multipart: !!d.requestBody?.content?.['multipart/form-data'],
      guidParams: params.filter((x: any) => x.in === 'path' && x.schema?.format === 'uuid').map((x: any) => x.name),
      requiredQuery: params.filter((x: any) => x.in === 'query' && x.required).map((x: any) => x.name),
    });
  }
}
// tags that are open on purpose (login, public site forms, machine-to-machine) - not part of the "needs a token" check
export const OPEN_TAGS = /^(Auth|Public|PublicLeads|Internal.*|Pilot\.API|Search|Hotel|Flight|Activity|Transfer)$/;
export const withBase = (p: string) => p.replace(/^\//, '');

/** Placeholder id for a path: 0 for numbers, the all-zero GUID for GUID params (nothing real can match) */
export const fillPath = (o: Op) => o.path.replace(/{([^}]+)}/g, (_m, n) => (o.guidParams.includes(n) ? '00000000-0000-0000-0000-000000000000' : '0'));
