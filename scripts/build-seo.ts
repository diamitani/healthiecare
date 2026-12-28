// Runs after `vite build`: writes crawlable HTML pages and the sitemap into dist/.
import fs from 'fs';
import path from 'path';
import { loadListings, type Listing } from '../src/server/healthieApi.ts';
import { serviceLabels } from '../src/lib/labels.ts';
import { STATE_BY_CODE } from '../src/data/usStates.ts';

const SITE = 'https://www.healthiecare.com';
const DIST = path.resolve(process.cwd(), 'dist');
const ANALYTICS = '<script defer src="/_vercel/insights/script.js"></script>';
const urls: string[] = [];

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const titleCase = (s: string) => (s === s.toUpperCase() ? s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : s).trim();
const count = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'location' : 'locations'}`;

function write(route: string, html: string) {
  const dir = path.join(DIST, route);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), html);
}

const CSS = 'body{margin:0;background:#F5F1E7;color:#1B2420;font:16px/1.55 system-ui,sans-serif}main,header,footer{max-width:880px;margin:auto;padding:16px 20px}a{color:#01696f}header a{margin-right:16px}h1{font:500 34px/1.15 Georgia,serif}ul.cols{columns:2 240px;padding-left:18px}.card{background:#FDFBF6;border:1px solid #E2DACB;border-radius:10px;padding:12px 16px;margin:10px 0}.card h3{margin:0;font-size:17px}.card p{margin:4px 0;font-size:14px}.cta{display:inline-block;background:#01696f;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none}.note{color:#A85C2A;font-size:14px}';

type Crumb = [string, string];
function page(route: string, title: string, description: string, h1: string, body: string, crumbs: Crumb[] = []) {
  const url = `${SITE}/${route}/`;
  urls.push(url);
  const trail: Crumb[] = [['Home', '/'], ...crumbs];
  const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [...trail, [h1, `/${route}/`] as Crumb].map(([name, href], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + href })) };
  write(route, `<!doctype html><html lang="en"><head><script async src="https://www.googletagmanager.com/gtag/js?id=G-K702BBGXP1"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-K702BBGXP1');</script><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(description)}"><link rel="canonical" href="${url}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:url" content="${url}"><meta property="og:type" content="website"><link rel="icon" href="/assets/aistudio/healthiecarelogo_d9c94b60.png"><style>${CSS}</style><script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>${ANALYTICS}</head><body><header><a href="/"><strong>Healthie</strong></a><a href="/clinics">Search by ZIP</a><a href="/free-clinics/">By state</a><a href="/charity-care">Medical bills</a><a href="/insurance">Insurance</a></header><main><p class="note">Medical emergency? Call 911.</p><nav>${trail.map(([n, h]) => `<a href="${h}">${esc(n)}</a>`).join(' / ')}</nav><h1>${esc(h1)}</h1>${body}</main><footer><p><a href="/services/primary-care/">Primary care</a> · <a href="/services/dental/">Dental</a> · <a href="/services/mental-health/">Mental health</a> · <a href="/guides/no-insurance/">No insurance</a> · <a href="/guides/sliding-scale-fees/">Sliding-scale fees</a> · <a href="/about/">About</a> · <a href="/about/#privacy">Privacy</a> · <a href="/about/">Data Sources</a></p><p>Informational directory, not medical advice. Hours, fees and openings change, so call before you go.</p></footer></body></html>`);
}

const seen = new Set<string>();
const rows = loadListings().filter((r) => {
  const key = slug(`${r.sourceDirectory} ${r.name} ${r.address} ${r.zip}`);
  if (!r.name || !STATE_BY_CODE.has(r.state) || seen.has(key)) return false;
  seen.add(key);
  return true;
});

const card = (r: Listing) => {
  const services = serviceLabels(r.services).slice(0, 8).join(', ');
  return `<div class="card"><h3><a href="/clinic/${encodeURIComponent(r.id)}">${esc(r.name)}</a></h3><p>${esc([r.address, titleCase(r.city), `${r.state} ${r.zip}`].filter(Boolean).join(', '))}</p>${r.phone ? `<p><a href="tel:${esc(r.phone.replace(/[^\d+]/g, ''))}">${esc(r.phone)}</a></p>` : ''}${services ? `<p>${esc(services)}</p>` : ''}${r.siteNote ? `<p class="note">${esc(r.siteNote)}</p>` : ''}</div>`;
};
const byName = (a: Listing, b: Listing) => a.name.localeCompare(b.name);
const group = (list: Listing[], key: (r: Listing) => string) => {
  const out = new Map<string, Listing[]>();
  for (const r of list) { const k = key(r); if (k) { if (!out.has(k)) out.set(k, []); out.get(k)!.push(r); } }
  return out;
};

const states = [...group(rows, (r) => r.state)]
  .map(([code, list]) => ({ code, name: STATE_BY_CODE.get(code)!.name, list }))
  .sort((a, b) => a.name.localeCompare(b.name));

const SERVICES: Array<[string, string, string]> = [
  ['primary-care', 'Primary Care', 'primary care'], ['dental', 'Dental', 'dental'],
  ['mental-health', 'Mental Health', 'mental health'], ['womens-health', "Women's Health", "women's health"],
  ['pediatrics', 'Pediatrics', "children's health"], ['vision', 'Vision', 'vision'], ['pharmacy', 'Pharmacy', 'pharmacy'],
];
const offers = (r: Listing, label: string) => serviceLabels(r.services).includes(label);

// State and city pages
page('free-clinics', 'Free and Low-Cost Clinics by State | Healthie', 'Browse community health centers and low-cost clinics in every state, with addresses and phone numbers.',
  'Free and low-cost clinics by state', `<p>${count(rows.length)} from public directories.</p><ul class="cols">${states.map((s) => `<li><a href="/free-clinics/${slug(s.name)}/">${esc(s.name)}</a> (${s.list.length.toLocaleString('en-US')})</li>`).join('')}</ul>`);

for (const s of states) {
  const base = `free-clinics/${slug(s.name)}`;
  const cities = [...group(s.list, (r) => slug(r.city))].sort((a, b) => a[0].localeCompare(b[0]));
  const big = cities.filter(([, l]) => l.length >= 5);
  const small = cities.filter(([, l]) => l.length < 5).flatMap(([, l]) => l);
  const serviceLinks = SERVICES.filter(([, label]) => s.list.some((r) => offers(r, label)))
    .map(([path_, label]) => `<a href="/services/${path_}/${slug(s.name)}/">${esc(label)}</a>`).join(' · ');
  page(base, `Free and Low-Cost Clinics in ${s.name} | Healthie`, `${count(s.list.length)} for free and sliding-scale care in ${s.name}: health centers, addresses and phone numbers by city.`,
    `Free and low-cost clinics in ${s.name}`,
    `<p>${count(s.list.length)} from public directories. Many health centers charge on a sliding scale based on income. <a href="/guides/sliding-scale-fees/">How sliding-scale fees work</a>.</p><p><a class="cta" href="/clinics?state=${s.code}">Search ${esc(s.name)} on the map</a></p><p>${serviceLinks}</p>${big.length ? `<h2>Cities</h2><ul class="cols">${big.map(([k, l]) => `<li><a href="/${base}/${k}/">${esc(titleCase(l[0].city))}</a> (${l.length})</li>`).join('')}</ul>` : ''}${small.length ? `<h2>Other towns</h2>${[...small].sort((a, b) => a.city.localeCompare(b.city)).map(card).join('')}` : ''}`,
    [['By state', '/free-clinics/']]);
  for (const [k, l] of big) {
    const city = titleCase(l[0].city);
    page(`${base}/${k}`, `Free and Low-Cost Clinics in ${city}, ${s.code} | Healthie`, `${count(l.length)} for free and sliding-scale care in ${city}, ${s.name}, with addresses, phone numbers and services.`,
      `Free and low-cost clinics in ${city}, ${s.code}`,
      `<p>${count(l.length)}. Call to confirm fees, hours and new-patient openings.</p><p><a class="cta" href="/clinics?zip=${l.find((r) => /^\d{5}/.test(r.zip))?.zip.slice(0, 5) || ''}">Search near ${esc(city)} by distance</a></p>${[...l].sort(byName).map(card).join('')}`,
      [['By state', '/free-clinics/'], [s.name, `/${base}/`]]);
  }
}

// Service pages
for (const [path_, label, words] of SERVICES) {
  const withService = states.map((s) => ({ ...s, list: s.list.filter((r) => offers(r, label)) })).filter((s) => s.list.length);
  const total = withService.reduce((n, s) => n + s.list.length, 0);
  page(`services/${path_}`, `Low-Cost ${label} Clinics by State | Healthie`, `Find free and sliding-scale ${words} services by state.`, `Low-cost ${words} clinics`,
    `<p>${count(total)} list ${esc(words)} services. Services are often reported for the whole organization, so ask whether the site you pick offers them.</p><ul class="cols">${withService.map((s) => `<li><a href="/services/${path_}/${slug(s.name)}/">${esc(s.name)}</a> (${s.list.length.toLocaleString('en-US')})</li>`).join('')}</ul>`);
  for (const s of withService) {
    const sorted = [...s.list].sort((a, b) => a.city.localeCompare(b.city) || byName(a, b));
    page(`services/${path_}/${slug(s.name)}`, `Low-Cost ${label} Clinics in ${s.name} | Healthie`, `${count(s.list.length)} listing free or sliding-scale ${words} services in ${s.name}.`,
      `Low-cost ${words} clinics in ${s.name}`,
      `<p>${count(s.list.length)}${s.list.length > 100 ? ', first 100 by city shown' : ''}. Ask whether the site you pick offers ${esc(words)} care.</p><p><a class="cta" href="/clinics?state=${s.code}">Search all of ${esc(s.name)}</a></p>${sorted.slice(0, 100).map(card).join('')}`,
      [[`${label}`, `/services/${path_}/`]]);
  }
}

// Guides and about
const link = (href: string, text: string) => `<a href="${href}" rel="noopener">${text}</a>`;
page('guides/sliding-scale-fees', 'How Sliding-Scale Clinic Fees Work | Healthie', 'What a sliding fee discount is, who qualifies at federally funded health centers and what to bring.', 'How sliding-scale fees work',
  `<p>Federally funded health centers must offer a sliding fee discount based on household income and family size, and may not turn patients away because they cannot pay.</p><ul><li>At or below 100% of the federal poverty guidelines: full discount, though a small nominal fee is allowed.</li><li>Above 100% and up to 200%: partial discounts in steps.</li><li>Above 200%: no required discount. Ask about self-pay prices.</li></ul><p>For 2026 in the 48 states and DC, the guideline is $15,960 for one person and $33,000 for a family of four. Alaska and Hawaii are higher.</p><p>Bring photo ID, proof of income if you have it, and the number of people in your household.</p><p>Sources: ${link('https://bphc.hrsa.gov/compliance/compliance-manual/chapter9', 'HRSA Compliance Manual, chapter 9')}, ${link('https://aspe.hhs.gov/topics/poverty-economic-mobility/poverty-guidelines', 'HHS poverty guidelines')}.</p><p><a class="cta" href="/clinics">Find a clinic by ZIP</a></p>`);
page('guides/no-insurance', 'How to See a Doctor Without Insurance | Healthie', 'Where to get care with no insurance: health centers, free clinics, hospital financial assistance and coverage options.', 'How to see a doctor without insurance',
  `<ol><li><strong>Community health centers.</strong> They charge on a ${'<a href="/guides/sliding-scale-fees/">sliding scale</a>'}. <a href="/clinics">Search by ZIP</a>.</li><li><strong>Free clinics.</strong> Many have income or residency rules, so call first.</li><li><strong>Hospital financial assistance.</strong> Nonprofit hospitals must have a written policy. Ask the billing office for it. <a href="/charity-care">How it works</a>.</li><li><strong>Coverage.</strong> Check Medicaid and CHIP at any time of year at ${link('https://www.healthcare.gov/medicaid-chip/', 'HealthCare.gov')}. <a href="/insurance">Options</a>.</li></ol><p>In an emergency, call 911 or go to the nearest emergency room.</p><p>Source for hospital policies: ${link('https://www.irs.gov/charities-non-profits/financial-assistance-policy-and-emergency-medical-care-policy-section-501r4', 'IRS, section 501(r)(4)')}.</p>`);
page('about', 'About Healthie: Sources and Corrections | Healthie', 'Where Healthie listings come from and what to check before you visit.', 'About Healthie',
  `<p>Healthie is a free directory that helps people find low-cost health care. No account is needed.</p><h2>Where listings come from</h2><ul><li>HRSA health center sites</li><li>Indian Health Service facilities</li><li>Title X family planning clinics</li><li>Ryan White HIV care providers</li><li>Dental schools</li></ul><p>Most listings do not have a posted price. Some have no street-level map point, so distance is measured from the center of their ZIP area and shown with "~".</p><p>Hours, fees, services and openings change. Call before you go.</p><h2 id="privacy">Privacy</h2><p>Healthie uses Google Analytics and Vercel Analytics to count visits and see which pages are used. Google Analytics uses cookies and receives the address of the pages you view, which can include a ZIP code, search or clinic name. <a href="https://policies.google.com/technologies/partner-sites">How Google uses this data</a>.</p>`);

// App routes: same app shell, their own title and a crawlable summary
const shell = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
const APP: Array<[string, string, string, string]> = [
  ['clinics', 'Find Free & Sliding-Scale Clinics by ZIP Code | Healthie', 'Search community health centers and low-cost clinics by ZIP code, city or state, with map and phone numbers.', 'Find free and sliding-scale clinics'],
  ['charity-care', 'Hospital Charity Care: Help With Medical Bills | Healthie', 'How nonprofit hospital financial assistance works and where to apply.', 'Hospital charity care'],
  ['insurance', 'Low-Cost Health Insurance, Medicaid & CHIP Options | Healthie', 'Medicaid, CHIP and marketplace options for people with low or no income.', 'Low-cost health insurance options'],
  ['states', 'Free Clinics and Coverage by State | Healthie', 'State-by-state guide to low-cost care, Medicaid and marketplace links.', 'Care and coverage by state'],
];
const fallbackLinks = '<p><a href="/free-clinics/">Clinics by state</a> · <a href="/guides/no-insurance/">No insurance guide</a></p>';
const withHead = (html: string, title: string, description: string, url: string) => html
  .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`)
  .replace(/<meta\s+name="description"[\s\S]*?\/>/, `<meta name="description" content="${esc(description)}" />`)
  .replace(/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${url}" />`)
  .replace(/<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${url}" />`);
for (const [route, title, description, h1] of APP) {
  urls.push(`${SITE}/${route}`);
  write(route, withHead(shell, title, description, `${SITE}/${route}`)
    .replace('<div id="root"></div>', `<div id="root"><h1>${esc(h1)}</h1><p>${esc(description)}</p>${fallbackLinks}</div>`));
}
write('index', shell.replace(/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${SITE}/clinics" />`));
// Clinic pages share a shell with no canonical; the app sets it per clinic.
fs.writeFileSync(path.join(DIST, 'app.html'), shell.replace(/\s*<link rel="canonical"[^>]*>/, ''));
fs.writeFileSync(path.join(DIST, 'index.html'), shell.replace('<div id="root"></div>',
  `<div id="root"><h1>Find free and affordable health care near you</h1><p>Search free and sliding-scale clinics by ZIP code across the US.</p><p><a href="/clinics">Search clinics</a></p>${fallbackLinks}</div>`));

fs.writeFileSync(path.join(DIST, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[`${SITE}/`, ...urls].map((u) => `  <url><loc>${u}</loc></url>`).join('\n')}\n</urlset>\n`);
console.log(`SEO: ${urls.length + 1} URLs in sitemap, ${rows.length} listings`);
