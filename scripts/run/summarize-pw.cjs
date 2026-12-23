// Prints pass/fail counts and one line per failing test from a Playwright JSON report.   node scripts/run/summarize-pw.cjs file.json
const r = JSON.parse(require('fs').readFileSync(process.argv[2], 'utf8'));
let p = 0, f = 0, sk = 0;
const walk = s => {
  (s.specs || []).forEach(sp => sp.tests.forEach(t => {
    const x = t.results[t.results.length - 1];
    if (x.status === 'passed') p++;
    else if (x.status === 'skipped') sk++;
    else {
      f++;
      const m = ((x.error && x.error.message) || '').replace(/\x1b\[[0-9;]*m/g, '').split('\n').filter(l => l.trim() && !/^\s*at |^\s*[0-9]+ \||^\s*>|\^/.test(l)).slice(0, 3).join(' | ');
      console.log('FAIL', sp.title, '=>', m.slice(0, 300));
    }
  }));
  (s.suites || []).forEach(walk);
};
r.suites.forEach(walk);
console.log('pass', p, 'fail', f, 'skip', sk);
