// 8 Dec 2026 (WRITE, NEW company only): product masters from data/real-company/product.json - product types, classes, room types,
// view types, supplements, add-ons, languages, contact roles, landmarks. Re-runnable.
import fs from 'fs';
import { list, upsert } from './seed-lib.mjs';
const D = JSON.parse(fs.readFileSync('data/real-company/product.json', 'utf-8'));
const prod = Object.fromEntries((await list('/core/product/products')).map(p => [p.name, p.id]));
const T = {}; let ex = await list('/core/product/types');
for (const [p, names] of Object.entries(D.types)) for (const n of names)
  T[n] = await upsert('productType', '/core/product/types', ex.filter(x => (x.productId ?? prod[p]) === prod[p]), n, { name: n, description: `${n} (${p})`, productId: prod[p], isActive: true });
ex = await list('/core/product/classes');
for (const [t, names] of Object.entries(D.classes)) for (const n of names)
  await upsert('productClass', '/core/product/classes', ex.filter(x => x.productTypeId === T[t]), n, { name: n, description: `${t} - ${n}`, productTypeId: T[t], isActive: true });
ex = await list('/core/product/roomtypes');
for (const r of D.roomTypes) await upsert('roomType', '/core/product/roomtypes', ex, r.name, { defaultInfants: 0, defaultExtraBed: false, defaultRollBed: false, defaultAdultChildSharing: false, isDefault: false, ...r, isActive: true });
ex = await list('/core/product/viewtypes');
for (const n of D.viewTypes) await upsert('viewType', '/core/product/viewtypes', ex, n, { name: n, isActive: true });
ex = await list('/core/product/supplements');
for (const [t, names] of Object.entries(D.supplements)) for (const [i, n] of names.entries())
  await upsert('supplement', '/core/product/supplements', ex.filter(x => x.productTypeId === T[t]), n, { name: n, productTypeId: T[t], sequence: i + 1, isActive: true });
ex = await list('/core/product/addons');
for (const [t, names] of Object.entries(D.addons)) for (const n of names)
  await upsert('addon', '/core/product/addons', ex.filter(x => x.productTypeId === T[t]), n, { name: n, productTypeId: T[t], isActive: true });
ex = await list('/core/application/languages');
for (const n of D.languages) await upsert('language', '/core/application/languages', ex, n, { name: n, isActive: true });
ex = await list('/core/application/contacttypes');
for (const n of D.contactTypes) await upsert('contactType', '/core/application/contacttypes', ex, n, { name: n, isActive: true });
const city = Object.fromEntries((await list('/core/region/cities')).map(c => [c.code, c.id]));
ex = await list('/core/region/landmarks');
for (const l of D.landmarks) await upsert('landmark', '/core/region/landmarks', ex, l.name, { name: l.name, description: l.description, cityId: city[l.city], latitude: l.lat, longitude: l.lng, isActive: true });
console.log('product types', Object.keys(T).length);
