// Draws art/range.svg and art/numbers.svg from live GitHub data. Runs daily in .github/workflows/draw.yml.
import { mkdirSync, writeFileSync } from 'node:fs';
const LOGIN = 'tejaspinjala', ORGS = ['Tula-Solutions'], SKIP = new Set(['Jupyter Notebook', 'HTML', 'CSS', 'Dockerfile', 'Makefile', 'Shell', 'Cuda', 'C++', 'PLpgSQL', 'Mako', 'Batchfile']);
const token = process.env.GITHUB_TOKEN; if (!token) throw new Error('Set GITHUB_TOKEN');
const ask = async (query) => { const r = await fetch('https://api.github.com/graphql', { method: 'POST', headers: { authorization: `bearer ${token}` }, body: JSON.stringify({ query }) }), j = await r.json(); if (!r.ok || j.errors) throw new Error(JSON.stringify(j.errors ?? j)); return j.data; };

const now = new Date(), repos = 'repositories(first:100,isFork:false,privacy:PUBLIC,ownerAffiliations:OWNER){nodes{languages(first:12,orderBy:{field:SIZE,direction:DESC}){edges{size node{name}}}}}';
const { user: { contributionsCollection: year } } = await ask(`{user(login:"${LOGIN}"){contributionsCollection{totalCommitContributions totalPullRequestContributions totalIssueContributions contributionYears contributionCalendar{totalContributions weeks{contributionDays{contributionCount}}}}}}`);
const past = await ask(`{user(login:"${LOGIN}"){${year.contributionYears.map((y) => `y${y}:contributionsCollection(from:"${y}-01-01T00:00:00Z",to:"${y}-12-31T23:59:59Z"){contributionCalendar{totalContributions}}`).join(' ')}}}`);
const code = await ask(`{user(login:"${LOGIN}"){${repos}} ${ORGS.map((o, i) => `o${i}:organization(login:"${o}"){repositories(first:100,isFork:false,privacy:PUBLIC){nodes{languages(first:12,orderBy:{field:SIZE,direction:DESC}){edges{size node{name}}}}}}`).join(' ')}}`);

const years = Object.entries(past.user).map(([k, v]) => [k.slice(1), v.contributionCalendar.totalContributions]).sort(), total = years.reduce((a, [, n]) => a + n, 0), fmt = (n) => n.toLocaleString('en-US');
const size = {}; for (const { repositories } of Object.values(code)) for (const { languages } of repositories.nodes) for (const { size: s, node } of languages.edges) if (!SKIP.has(node.name)) size[node.name] = (size[node.name] ?? 0) + s;
const all = Object.values(size).reduce((a, b) => a + b, 0), langs = Object.entries(size).map(([k, v]) => [k, v / all]).filter(([, v]) => v >= 0.01).sort((a, b) => b[1] - a[1]).slice(0, 5);

const FONT = `font-family="Archivo,'Avenir Next','Segoe UI','Helvetica Neue',Arial,sans-serif"`, INK = '#ffb85c', NAVY = '#0b1530';
const svg = (w, h, title, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${title}"><title>${title}</title>${body}</svg>\n`;

/* ---------- the range: one ridge per weekday, one peak per week, height = contributions ---------- */
const W = 1200, H = 560, weeks = year.contributionCalendar.weeks.map((w) => w.contributionDays.map((d) => d.contributionCount)), n = weeks.length;
const lift = (v) => Math.log1p(v) / Math.log1p(Math.max(1, ...weeks.flat()));
const smooth = (a) => a.map((_, i) => (0.25 * (a[i - 1] ?? a[i]) + 0.5 * a[i] + 0.25 * (a[i + 1] ?? a[i])));
const curve = (p) => p.slice(1).reduce((d, [x, y], i) => { const [a, b] = p[i], m = (a + x) / 2; return `${d}C${m.toFixed(1)} ${b.toFixed(1)} ${m.toFixed(1)} ${y.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`; }, `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`);
let front, layers = '';
for (let d = 0; d < 7; d++) {
  const base = 322 + d * 31, tall = 150 + d * 6, row = smooth(weeks.map((w) => lift(w[d] ?? 0))), pts = row.map((v, i) => [-20 + i * (W + 40) / (n - 1), base - v * tall]); front = pts;
  const c = curve(pts), id = `r${d}`, k = d / 6, fill = [18 + k * -8, 32 - k * 12, 74 - k * 32].map(Math.round);
  layers += `<clipPath id="${id}"><path d="${c}L${W + 20} ${H}L-20 ${H}Z"/></clipPath><path d="${c}L${W + 20} ${H}L-20 ${H}Z" fill="rgb(${fill})"/><g clip-path="url(#${id})" fill="none" stroke="${INK}" stroke-opacity="${(0.1 + k * 0.12).toFixed(2)}">${[1, 2, 3, 4, 5].map((j) => `<path d="${curve(pts.map(([x, y]) => [x, y + j * 13]))}"/>`).join('')}</g><path class="ridge" style="animation-delay:${(d * 0.14).toFixed(2)}s" d="${c}" pathLength="1" fill="none" stroke="${INK}" stroke-width="${(1.1 + k * 1.3).toFixed(1)}" stroke-opacity="${(0.45 + k * 0.5).toFixed(2)}"/>`;
}
const ride = curve(front.slice(1, -1).map(([x, y]) => [x, y - 3])), stars = Array.from({ length: 70 }, (_, i) => { const x = (i * 397) % W, y = (i * 173) % 230, r = 0.6 + (i % 5) * 0.22; return `<circle cx="${x}" cy="${y}" r="${r.toFixed(1)}" fill="#fff" opacity="${(0.25 + (i % 4) * 0.18).toFixed(2)}"${i % 6 ? '' : ` class="tw" style="animation-delay:${i % 5}s"`}/>`; }).join('');
const range = svg(W, H, `Tejas Pinjala. My last 12 months on GitHub as a mountain range: ${fmt(year.contributionCalendar.totalContributions)} contributions.`, `
<style>.ridge{stroke-dasharray:1;animation:draw 2.4s ease-out both}@keyframes draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}.tw{animation:tw 4s ease-in-out infinite}@keyframes tw{50%{opacity:.1}}@media (prefers-reduced-motion:reduce){.ridge,.tw{animation:none}.rider{display:none}}</style>
<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#070d22"/><stop offset=".42" stop-color="#26315f"/><stop offset=".66" stop-color="#a8607a"/><stop offset=".85" stop-color="#ffb27a"/></linearGradient><radialGradient id="sun"><stop offset="0" stop-color="#fff3dc"/><stop offset=".25" stop-color="#ffd59a" stop-opacity=".75"/><stop offset="1" stop-color="#ffb27a" stop-opacity="0"/></radialGradient><clipPath id="card"><rect width="${W}" height="${H}" rx="28"/></clipPath></defs>
<g clip-path="url(#card)"><rect width="${W}" height="${H}" fill="url(#sky)"/>${stars}<circle cx="880" cy="262" r="150" fill="url(#sun)"/>
<text x="56" y="118" ${FONT} font-size="76" font-weight="900" letter-spacing="-2.5" fill="#f6f8ff">TEJAS PINJALA</text>
<text x="60" y="160" ${FONT} font-size="25" font-weight="600" fill="#dfe6fa">I build AI you can trust with real work.</text>
${layers}
<g class="rider"><g><path d="M-13 1Q0 4 13 1" stroke="#1fd1c4" stroke-width="4" stroke-linecap="round" fill="none"/><path d="M-5 0L-2-9L4-9L6 0" stroke="#d8cbb0" stroke-width="4.5" stroke-linejoin="round" fill="none"/><path d="M1-9L2-20" stroke="#9fb38c" stroke-width="8" stroke-linecap="round"/><circle cx="3" cy="-28" r="5" fill="#a87350"/><path d="M-3-29a6 6 0 0 1 12-1" stroke="#14100f" stroke-width="5" fill="none"/><path d="M0-22Q-10-24-17-19" stroke="#eceae4" stroke-width="3" fill="none"/><animateMotion dur="16s" repeatCount="indefinite" rotate="auto" path="${ride}"/></g></g>
<text x="${W - 40}" y="${H - 26}" text-anchor="end" ${FONT} font-size="19" font-weight="650" fill="#fff">My last 12 months on GitHub. Each peak is a week.</text></g>`);

/* ---------- the numbers ---------- */
const w2 = 1200, h2 = 380, shown = years.slice(-4), most = Math.max(...shown.map(([, v]) => v)), t = (x, y, s, size, o = '') => `<text x="${x}" y="${y}" ${FONT} font-size="${size}" ${o}>${s}</text>`, soft = 'fill="#aebadb" font-weight="550"', big = 'fill="#f6f8ff" font-weight="850" letter-spacing="-1.5"';
const stat = (x, v, l) => t(x, 104, v, 62, big) + t(x + 2, 138, l, 20, soft);
const numbers = svg(w2, h2, `${fmt(year.contributionCalendar.totalContributions)} contributions in the last year, ${fmt(total)} in total.`, `<rect width="${w2}" height="${h2}" rx="28" fill="${NAVY}"/>
${stat(56, fmt(year.contributionCalendar.totalContributions), 'contributions in 12 months')}${stat(400, fmt(year.totalCommitContributions), 'commits')}${stat(660, fmt(year.totalPullRequestContributions), 'pull requests')}${stat(900, fmt(total), 'contributions all time')}
<path d="M56 172H1144" stroke="#fff" stroke-opacity=".14"/>
${t(56, 212, 'By year', 20, 'fill="#f6f8ff" font-weight="700"')}${shown.map(([y, v], i) => { const yy = 238 + i * 32, len = Math.max(4, v / most * 300); return t(56, yy + 13, y, 18, soft) + `<rect x="112" y="${yy}" width="${len.toFixed(0)}" height="15" rx="4" fill="${i === shown.length - 1 ? INK : '#5d719f'}"/>` + t(122 + len, yy + 13, fmt(v), 18, 'fill="#f6f8ff" font-weight="650"'); }).join('')}
${t(660, 212, 'What I write (public repos)', 20, 'fill="#f6f8ff" font-weight="700"')}${langs.map(([k, v], i) => { const yy = 234 + i * 27, len = Math.max(4, v * 270); return t(660, yy + 13, k, 18, soft) + `<rect x="790" y="${yy}" width="${len.toFixed(0)}" height="13" rx="4" fill="${i ? '#5d719f' : INK}"/>` + t(800 + len, yy + 13, `${Math.round(v * 100)}%`, 18, 'fill="#f6f8ff" font-weight="650"'); }).join('')}`);

mkdirSync('art', { recursive: true }); writeFileSync('art/range.svg', range); writeFileSync('art/numbers.svg', numbers);
console.log(fmt(year.contributionCalendar.totalContributions), 'this year;', fmt(total), 'total;', langs.map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(', '));
