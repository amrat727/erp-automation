// Read exported xlsx files via raw XML (sheet1 + sharedStrings) -> exports.json
import fs from 'fs'; import { execFileSync } from 'child_process';
const dir = 'scratch/acct22/exports/'; const out = {};
const un = (f, p) => { try { return execFileSync('unzip', ['-p', f, p], { maxBuffer: 1e8 }).toString('utf8').replace(/<(\/?)x:/g, '<$1'); } catch { return ''; } };
const dec = s => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'");
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.xlsx'))) {
  const ss = [...un(dir + f, 'xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => dec([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(t => t[1]).join('')));
  const sheets = un(dir + f, 'xl/workbook.xml').match(/<sheet /g)?.length || 1; const rows = [];
  for (let i = 1; i <= sheets; i++) for (const r of un(dir + f, `xl/worksheets/sheet${i}.xml`).matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    rows.push([...r[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].map(c => { const t = /t="(\w+)"/.exec(c[1])?.[1]; const v = /<v>([\s\S]*?)<\/v>/.exec(c[2] || '')?.[1]; const is = /<t[^>]*>([\s\S]*?)<\/t>/.exec(c[2] || '')?.[1];
      return t === 's' ? ss[+v] : t === 'inlineStr' ? dec(is || '') : t === 'str' ? dec(v || '') : v == null ? '' : +v; }));
  }
  out[f] = rows; console.log(f, rows.length, 'rows |', JSON.stringify(rows.slice(0, 5)).slice(0, 500));
}
fs.writeFileSync('scratch/acct22/exports.json', JSON.stringify(out, null, 1));
