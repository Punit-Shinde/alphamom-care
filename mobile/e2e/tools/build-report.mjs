// Builds docs/qa/<date>-qa-report.md from the run's results and the reviewed findings.
//   results/<area>.json   one row per check (written by lib/qa.mjs while the specs run)
//   findings/<area>.json  deviations, reviewed by hand: severity, steps, likely file
//   tools/report-intro.md   summary notes and the baseline (written by hand per run)
//   tools/manual-checklist.md  phone-only checks (not run)
// Usage: node tools/build-report.mjs [YYYY-MM-DD]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const E2E = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REPO = path.resolve(E2E, '..', '..');
const date = process.argv[2] || new Date().toISOString().slice(0, 10);
const OUT = path.join(REPO, 'docs', 'qa', `${date}-qa-report.md`);

// Order and titles of the areas in the report
const AREAS = [
  ['auth', 'Sign up, login, profile'],
  ['home', 'Home'],
  ['period', 'Period and fertility'],
  ['pregnancy', 'Pregnancy'],
  ['ivf', 'IVF and IUI'],
  ['medicines', 'Medicines'],
  ['children', 'Children'],
  ['insights', 'Health Insights'],
  ['contacts', 'My Notes, doctors, pharmacy, family, global health'],
  ['appointments', 'Appointments'],
  ['settings', 'Settings'],
  ['i18n', 'Languages (Hindi, Marathi)'],
  ['alphi', 'Alphi chat (no model)'],
  ['help', 'Help, About, Tour'],
];

const readJson = (file) => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : []);
const readText = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').trim() : '');
const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
// Links in the report are relative to docs/qa/
const link = (p) => (p ? `[shot](../../${p.replace(/\\/g, '/')})` : '');

const known = new Set(AREAS.map(([k]) => k));
const extra = fs.existsSync(path.join(E2E, 'results'))
  ? fs.readdirSync(path.join(E2E, 'results')).map((f) => f.replace(/\.json$/, '')).filter((k) => !known.has(k))
  : [];
const areas = [...AREAS, ...extra.map((k) => [k, k])];

const results = {};
const findings = [];
for (const [key] of areas) {
  results[key] = readJson(path.join(E2E, 'results', `${key}.json`));
  findings.push(...readJson(path.join(E2E, 'findings', `${key}.json`)).map((f) => ({ ...f, area: f.area || key })));
}

const SEV = { High: 0, Medium: 1, Low: 2 };
// The same defect found from two areas is written up once; the other id is listed under it
const dupes = findings.filter((f) => f.duplicateOf);
const unique = findings.filter((f) => !f.duplicateOf);
const appFindings = unique.filter((f) => !f.browserOnly).sort((a, b) => SEV[a.severity] - SEV[b.severity] || (a.priority ?? 99) - (b.priority ?? 99));
const browserFindings = unique.filter((f) => f.browserOnly);

const all = Object.values(results).flat();
const count = (s) => all.filter((r) => r.status === s).length;

const out = [];
out.push(`# QA report: browser run of every screen (${date})`, '');
out.push(
  'App run with `expo start --web` at 412×915 in Edge (Chromium), each area on a fresh account. ' +
    'Scripts: `mobile/e2e/specs/`. Screenshots: `mobile/e2e/screenshots/`.',
  ''
);
out.push('## Summary', '');
out.push(`| Checks | Passed | Deviates | Blocked |`, `|---|---|---|---|`);
out.push(`| ${all.length} | ${count('Pass')} | ${count('Deviates')} | ${count('Blocked')} |`, '');
const fixedCount = unique.filter((f) => f.fix === 'fixed').length;
const notFixed = unique.filter((f) => f.fix && f.fix !== 'fixed');
out.push(`Deviations found in the first run and written up below: ${appFindings.length} in the app (High ${appFindings.filter((f) => f.severity === 'High').length}, Medium ${appFindings.filter((f) => f.severity === 'Medium').length}, Low ${appFindings.filter((f) => f.severity === 'Low').length}), ${browserFindings.length} browser-only. Fixed since: ${fixedCount} of ${unique.length}${notFixed.length ? `; not fixed: ${notFixed.map((f) => f.id).join(', ')}` : ''}. The results tables are from the run after the fixes.`, '');
const intro = readText(path.join(E2E, 'tools', 'report-intro.md'));
if (intro) out.push(intro, '');

out.push('### Top 10 issues', '');
out.push('| # | Severity | Area | Issue | Fix |', '|---|---|---|---|---|');
appFindings.slice(0, 10).forEach((f, i) => {
  out.push(`| ${i + 1} | ${f.severity} | ${cell(f.area)} | [${cell(f.id)}](#${f.id.toLowerCase()}) ${cell(f.title)} | ${cell(f.fix || 'open')} |`);
});
out.push('');

out.push('## Results by area', '');
for (const [key, title] of areas) {
  const rows = results[key];
  if (!rows.length) continue;
  const p = rows.filter((r) => r.status === 'Pass').length;
  const d = rows.filter((r) => r.status === 'Deviates').length;
  const b = rows.filter((r) => r.status === 'Blocked').length;
  out.push(`### ${title}`, '', `${rows.length} checks: ${p} pass, ${d} deviate, ${b} blocked.`, '');
  out.push('| Check | Expected | Actual | Result | Screenshot |', '|---|---|---|---|---|');
  for (const r of rows) {
    const errs = r.errors?.length ? ` (browser errors: ${r.errors.length})` : '';
    out.push(`| ${cell(r.id)} ${cell(r.title)} | ${cell(r.expected)} | ${cell(r.actual)}${errs} | ${r.status} | ${link(r.screenshot)} |`);
  }
  out.push('');
}

const writeFinding = (f) => {
  out.push(`### ${f.id}`, '');
  out.push(`**${cell(f.title)}**  `);
  out.push(`Severity: ${f.severity}. Area: ${f.area}. Checks: ${(f.checks || []).join(', ') || 'n/a'}.  `);
  if (f.likelyFile) out.push(`Likely file: \`${f.likelyFile}\`  `);
  out.push('');
  if (f.steps?.length) {
    out.push('Steps:', '');
    f.steps.forEach((s, i) => out.push(`${i + 1}. ${s}`));
    out.push('');
  }
  out.push(`Expected: ${f.expected}  `, `Actual: ${f.actual}  `);
  if (f.fix) out.push(`**Fix: ${f.fix}.** ${cell(f.fixNote)}  `);
  if (f.screenshot) out.push(`Screenshot: ${link(f.screenshot)}  `);
  const same = dupes.filter((d) => d.duplicateOf === f.id);
  if (same.length) out.push(`Also found as: ${same.map((d) => `${d.id} (${d.area}: ${cell(d.title)})`).join('; ')}`);
  out.push('');
};

out.push('## Deviations', '');
out.push('High: wrong health data, data loss, crash, or a flow that cannot be finished. Medium: wrong or inconsistent result a user will notice, or a client request not met. Low: text, layout or wording.', '');
appFindings.forEach(writeFinding);

out.push('## Browser-only differences', '');
out.push('Seen only because the app runs in a browser here. Not app bugs; listed so they are not mistaken for them.', '');
if (browserFindings.length) browserFindings.forEach(writeFinding);
else out.push('None recorded.', '');

const manual = readText(path.join(E2E, 'tools', 'manual-checklist.md'));
if (manual) out.push(manual, '');

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, out.join('\n'));
console.log(`Wrote ${path.relative(REPO, OUT)}: ${all.length} checks, ${unique.length} findings (${dupes.length} duplicates merged)`);
