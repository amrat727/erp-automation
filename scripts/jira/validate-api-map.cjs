// Maps every failing test of a Playwright JSON report to the PAPI bug that covers it.
//   node scripts/jira/validate-api-map.cjs scratch-validate.json
const r = JSON.parse(require('fs').readFileSync(process.argv[2], 'utf8'));
// [file part, title regex, PAPI key]
const MAP = [
  // agent
  ['agent-crud', /status (0|4|99)/, 'PAPI-72'], ['agent-crud', /empty name|only spaces/, 'PAPI-73'], ['agent-crud', /300 characters/, 'PAPI-74'],
  ['agent-crud', /country|currency that does not exist|exchange type/, 'PAPI-75'], ['agent-crud', /segment|payment term type/, 'PAPI-76'], ['agent-crud', /account manager missing/, 'PAPI-77'],
  ['agent-crud', /address with an invalid e-mail|address type 9/, 'PAPI-79'], ['agent-crud', /address in a country/, 'PAPI-80'],
  ['agent-edge', /page 0|negative page/, 'PAPI-81'], ['agent-edge', /does not exist -> 404|ids 0, -1|writes on the sub-resources|credit requests/, 'PAPI-80'],
  ['agent-edge', /edit refused: status/, 'PAPI-72'], ['agent-edge', /edit refused: (empty name|name of only spaces)/, 'PAPI-73'], ['agent-edge', /edit refused: name of 300/, 'PAPI-74'],
  ['agent-edge', /edit refused: country/, 'PAPI-75'], ['agent-edge', /edit refused: segment/, 'PAPI-76'], ['agent-edge', /sales channel/, 'PAPI-78'], ['agent-edge', /cart/, 'PAPI-82'],
  ['agent-other', /rank/, 'PAPI-83'], ['agent-other', /disguised/, 'PAPI-84'], ['agent-other', /currency the agent does not have|currency line/, 'PAPI-85'],
  // contract
  ['contract-crud', /time based/, 'PAPI-89'], ['contract-crud', /service type that does not exist/, 'PAPI-87'], ['contract-other', /supplier \/ service type that does not exist/, 'PAPI-88'],
  // reservation
  ['reservation-reads', /page 0|negative page/, 'PAPI-100'], ['reservation-reads', /itinerary: a (reservation|quote) that does not exist/, 'PAPI-101'], ['reservation-reads', /writes on records/, 'PAPI-102'],
  ['reservation-writes', /enquiry create refused/, 'PAPI-103'], ['reservation-writes', /quote create refused: (agent|currency|exchange)/, 'PAPI-93'], ['reservation-writes', /quote create refused: (name|contact)/, 'PAPI-94'],
  ['reservation-writes', /quote create refused/, 'PAPI-96'], ['reservation-writes', /reservation create refused: (name|remarks|client reference)/, 'PAPI-94'],
  ['reservation-writes', /reservation create refused: (agent|currency|exchange|branch|department)/, 'PAPI-92'], ['reservation-writes', /reservation create refused/, 'PAPI-95'],
  ['reservation-writes', /Blocked|On hold agent/, 'PAPI-91'], ['reservation-writes', /Ticketed/, 'PAPI-98'], ['reservation-writes', /traveller|lead/, 'PAPI-97'], ['reservation-writes', /transactions/, 'PAPI-99'],
  // accounts
  ['accounts', /page 0|negative page/, 'PAPI-105'], ['accounts', /periods year/, 'PAPI-106'], ['accounts', /0001/, 'PAPI-107'],
  ['accounts', /(exchange type|account group|tax) create refused: (empty name|name of 300)/, 'PAPI-108'], ['accounts', /(tax|account group) create refused/, 'PAPI-109'],
  ['accounts', /rate create refused/, 'PAPI-110'], ['accounts', /tax detail/, 'PAPI-111'],
  // commercial / remaining
  ['commercial', /loyalty/, 'PAPI-117'], ['commercial', /coupon|pricing rule/, 'PAPI-118'],
  ['remaining', /isActive=false/, 'PAPI-119'], ['remaining', /create accepts can also be edited/, 'PAPI-127'], ['reservation-writes', /itinerary: an item/, 'PAPI-128'], ['remaining', /package create refused: (name of 300|currency|city|description)/, 'PAPI-121'], ['remaining', /package create refused/, 'PAPI-120'],
  ['remaining', /page 0|negative page|notifications/, 'PAPI-122'], ['remaining', /image upload/, 'PAPI-123'], ['remaining', /task create refused|status values/, 'PAPI-124'],
  ['remaining', /unknown task id/, 'PAPI-125'], ['remaining', /disruption/, 'PAPI-126'],
];
let pass = 0, fail = 0, skip = 0; const byBug = {}; const unmapped = [];
const walk = (s, file) => {
  const f = s.file || file;
  (s.specs || []).forEach(sp => sp.tests.forEach(t => {
    const x = t.results[t.results.length - 1];
    if (x.status === 'passed') return pass++;
    if (x.status === 'skipped') { skip++; unmapped.push(`SKIPPED ${f} | ${sp.title}`); return; }
    fail++;
    const hit = MAP.find(([fp, re]) => f.includes(fp) && re.test(sp.title));
    if (hit) (byBug[hit[2]] = byBug[hit[2]] || []).push(sp.title);
    else unmapped.push(`UNMAPPED ${f} | ${sp.title} => ${((x.error && x.error.message) || '').replace(/\x1b\[[0-9;]*m/g, '').split('\n')[0].slice(0, 180)}`);
  }));
  (s.suites || []).forEach(c => walk(c, f));
};
r.suites.forEach(s => walk(s, s.file));
console.log(`pass ${pass}  fail ${fail}  skip ${skip}`);
for (const [k, v] of Object.entries(byBug).sort()) console.log(k.padEnd(9), String(v.length).padStart(3), 'failures');
console.log(unmapped.length ? unmapped.join('\n') : 'every failure maps to a raised bug, nothing skipped');
