import { rows } from './api-fixtures';

/** Run `fn` for every item with at most `limit` calls at the same time (gentle on the shared test server). Order of results = order of items. */
export async function pool<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
  }));
  return out;
}

/** time one async call in milliseconds */
export async function timed<T>(fn: () => Promise<T>): Promise<{ value: T; ms: number }> {
  const t = Date.now();
  const value = await fn();
  return { value, ms: Date.now() - t };
}

/** Number of rows to create in the volume tests. Default 60 per list; set API_BULK=200 for a heavier run. */
export const BULK = Math.max(5, Number(process.env.API_BULK || 60));

/** every row of a paged list, walking the pages with the given page size */
export async function walk(api: any, path: string, pageSize: number, maxPages = 400): Promise<any[]> {
  const out: any[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const sep = path.includes('?') ? '&' : '?';
    const res = await api.get(`${path}${sep}page=${page}&pageSize=${pageSize}`);
    if (res.status() !== 200) throw new Error(`${path} page ${page} -> HTTP ${res.status()}`);
    const list = rows(await res.json());
    out.push(...list);
    if (list.length < pageSize) break;
  }
  return out;
}

/** Characters that often break things. Every value starts with a letter so it is a valid-looking name. */
export const NASTY: [string, string][] = [
  ['arabic (right to left)', 'اختبار الفندق'],
  ['hindi', 'परीक्षण होटल'],
  ['chinese', '测试酒店'],
  ['emoji', 'Hotel 🏨✈️'],
  ['accents', 'Café Crème Brûlée Ñandú'],
  ['single quote', "O'Brien's"],
  ['double quote', 'Say "hello"'],
  ['ampersand and entities', 'A & B &amp; C &lt;'],
  ['html tag', '<b>bold</b> <script>alert(1)</script>'],
  ['sql injection text', "x'; DROP TABLE Departments;--"],
  ['sql or-1=1', "x' OR '1'='1"],
  ['percent and underscore', '100% sure_thing'],
  ['backslash and slashes', 'a\\b/c\\\\d'],
  ['curly braces and brackets', '{name} [x] ${y} {{z}}'],
  ['tab and new line', 'line1\tTab\nline2'],
  ['comma semicolon pipe', 'a,b;c|d'],
];
