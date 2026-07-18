#!/usr/bin/env node
/**
 * Static site builder: HTML templates + per-language JSON dictionaries -> dist/
 * No dependencies. Usage: node build.js
 */
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, 'src');
const DIST = path.join(__dirname, 'dist');
const BASE_URL = process.env.BASE_URL || 'https://courseprofitcalc.com'; // change after buying the domain

const LANGS = ['en', 'ru', 'pl', 'uk', 'cs', 'es', 'it', 'de'];
const DEFAULT_LANG = 'en';

const platformsData = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'platforms.json'), 'utf8'));
const affiliates = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', 'affiliates.json'), 'utf8'));
const dicts = {};
for (const lang of LANGS) {
  dicts[lang] = JSON.parse(fs.readFileSync(path.join(SRC, 'i18n', lang + '.json'), 'utf8'));
}

const PAGES = [
  { tpl: 'index.html', out: '', id: 'home' },
  { tpl: 'comparison.html', out: 'comparison/', id: 'comparison' },
  { tpl: 'review.html', out: 'teachable/', id: 'review', platform: 'teachable' },
  { tpl: 'review.html', out: 'thinkific/', id: 'review', platform: 'thinkific' },
  { tpl: 'review.html', out: 'kajabi/', id: 'review', platform: 'kajabi' },
  { tpl: 'legal.html', out: 'privacy/', id: 'privacy', section: 'privacy' },
  { tpl: 'legal.html', out: 'terms/', id: 'terms', section: 'terms' },
];

// ---------- helpers ----------

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function lookup(ctx, expr) {
  const val = expr.split('.').reduce((o, k) => (o == null ? undefined : o[k]), ctx);
  if (val === undefined) throw new Error('Missing template value: ' + expr);
  return val;
}

function render(tpl, ctx) {
  return tpl.replace(/\{\{([\w.$]+)\}\}/g, (_, expr) => lookup(ctx, expr));
}

function urlPath(lang, out) {
  return lang === DEFAULT_LANG ? '/' + out : '/' + lang + '/' + out;
}

function money(n) {
  return '$' + (Number.isInteger(n) ? n.toLocaleString('en-US') : n.toFixed(2));
}

function writeFile(rel, content) {
  const abs = path.join(DIST, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content);
}

// ---------- fragment builders ----------

function hreflangBlock(out) {
  let s = '';
  for (const lang of LANGS) {
    s += `  <link rel="alternate" hreflang="${lang}" href="${BASE_URL}${urlPath(lang, out)}">\n`;
  }
  s += `  <link rel="alternate" hreflang="x-default" href="${BASE_URL}${urlPath(DEFAULT_LANG, out)}">`;
  return s;
}

function langSwitcher(lang, out) {
  const opts = LANGS.map((l) =>
    `<option value="${urlPath(l, out)}"${l === lang ? ' selected' : ''}>${esc(dicts[l].langName)}</option>`
  ).join('');
  return `<select class="lang-switch" aria-label="Language" onchange="location.href=this.value">${opts}</select>`;
}

function footerLangLinks(out) {
  return LANGS.map((l) => `<a href="${urlPath(l, out)}" hreflang="${l}">${esc(dicts[l].langName)}</a>`).join(' · ');
}

function navHtml(t, lang, activeOut) {
  const items = [
    { out: '', label: t.common.nav.calculator },
    { out: 'comparison/', label: t.common.nav.comparison },
    { out: 'teachable/', label: 'Teachable' },
    { out: 'thinkific/', label: 'Thinkific' },
    { out: 'kajabi/', label: 'Kajabi' },
  ];
  return items
    .map((i) => `<a href="${urlPath(lang, i.out)}"${i.out === activeOut ? ' class="active"' : ''}>${esc(i.label)}</a>`)
    .join('');
}

function affLink(pid, label, cls) {
  return `<a href="${esc(affiliates[pid])}" target="_blank" rel="sponsored nofollow noopener" class="${cls}">${esc(label)}</a>`;
}

function planRangeLabel(p) {
  const cheapest = p.plans[0];
  return `${money(cheapest.annualPerMonth)}–${money(p.plans[p.plans.length - 1].annualPerMonth)}`;
}

function comparisonTable(t) {
  const ps = platformsData.platforms;
  const c = t.comparison.table;
  const head = `<tr><th>${esc(c.feature)}</th>` + ps.map((p) => `<th>${esc(p.name)}</th>`).join('') + '</tr>';
  const rows = [];
  rows.push(`<tr><td>${esc(c.priceFrom)}</td>` + ps.map((p) => `<td>${planRangeLabel(p)} ${esc(c.priceAnnualNote)}</td>`).join('') + '</tr>');
  rows.push(`<tr><td>${esc(c.transactionFee)}</td>` + ps.map((p) => {
    const fees = p.plans.map((pl) => pl.transactionFeePct);
    const min = Math.min(...fees), max = Math.max(...fees);
    return `<td>${min === max ? min + '%' : min + '–' + max + '%'}</td>`;
  }).join('') + '</tr>');
  rows.push(`<tr><td>${esc(c.processingFee)}</td>` + ps.map((p) => `<td>${p.processing.pct}% + $${p.processing.fixed.toFixed(2)}</td>`).join('') + '</tr>');
  rows.push(`<tr><td>${esc(c.limits)}</td>` + ps.map((p) => `<td>${esc(t.platformNotes[p.id].limits)}</td>`).join('') + '</tr>');
  rows.push(`<tr><td>${esc(c.freeTrial)}</td>` + ps.map((p) => `<td>${p.freeTrial ? '✅' : '—'}</td>`).join('') + '</tr>');
  rows.push(`<tr><td>${esc(c.bestFor)}</td>` + ps.map((p) => `<td>${esc(t.comparison.bestFor[p.id])}</td>`).join('') + '</tr>');
  rows.push(`<tr><td></td>` + ps.map((p) => `<td>${affLink(p.id, t.common.ctaVisit.replace('{name}', p.name), 'btn btn-small')}</td>`).join('') + '</tr>');
  return `<div class="table-wrap"><table class="cmp">${head}${rows.join('')}</table></div>`;
}

function comparisonSummaries(t) {
  return platformsData.platforms
    .map((p) => `<section class="cmp-summary"><h2>${esc(p.name)}</h2><p>${esc(t.comparison.summary[p.id])}</p><p>${affLink(p.id, t.common.ctaVisit.replace('{name}', p.name), 'btn')}</p></section>`)
    .join('\n');
}

function reviewPricingTable(t, p) {
  const r = t.review.table;
  const head = `<tr><th>${esc(r.plan)}</th><th>${esc(r.monthly)}</th><th>${esc(r.annual)}</th><th>${esc(r.transactionFee)}</th></tr>`;
  const rows = p.plans
    .map((pl) => `<tr><td>${esc(pl.name)}</td><td>${money(pl.monthly)}</td><td>${money(pl.annualPerMonth)}</td><td>${pl.transactionFeePct}%</td></tr>`)
    .join('');
  return `<div class="table-wrap"><table class="cmp">${head}${rows}</table></div><p class="note">${esc(t.platformNotes[p.id].limits)} ${esc(t.platformNotes[p.id].processing)}</p>`;
}

function listHtml(items) {
  return '<ul>' + items.map((i) => `<li>${esc(i)}</li>`).join('') + '</ul>';
}

function faqHtml(faq) {
  return faq
    .map((f) => `<details class="faq-item"><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`)
    .join('');
}

function faqJsonLd(faq) {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  });
}

function webAppJsonLd(t) {
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: t.common.siteName,
    applicationCategory: 'FinanceApplication',
    operatingSystem: 'Web',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    description: t.home.metaDesc,
  });
}

function paragraphs(arr) {
  return arr.map((p) => `<p>${esc(p)}</p>`).join('\n');
}

function appDataScript(t, lang) {
  const data = {
    lang,
    platforms: platformsData.platforms,
    affiliates,
    i18n: { results: t.home.results, ctaVisit: t.common.ctaVisit },
  };
  return `<script>window.__APP__=${JSON.stringify(data)}</script>`;
}

// ---------- build ----------

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST, { recursive: true });

// assets
for (const dir of ['css', 'js']) {
  for (const f of fs.readdirSync(path.join(SRC, dir))) {
    writeFile(path.posix.join(dir, f), fs.readFileSync(path.join(SRC, dir, f)));
  }
}

const templates = {};
for (const f of fs.readdirSync(path.join(SRC, 'templates'))) {
  templates[f] = fs.readFileSync(path.join(SRC, 'templates', f), 'utf8');
}
const shell = fs.readFileSync(path.join(SRC, 'partials', 'shell.html'), 'utf8');

const sitemapUrls = [];

for (const lang of LANGS) {
  const t = dicts[lang];
  for (const page of PAGES) {
    const out = page.out;
    const url = urlPath(lang, out);
    sitemapUrls.push(BASE_URL + url);

    // page-specific meta + fragments
    let meta, body;
    const base = {
      t,
      lang,
      year: String(new Date().getFullYear()),
      baseUrl: BASE_URL,
      canonical: BASE_URL + url,
      hreflang: hreflangBlock(out),
      langSwitcher: langSwitcher(lang, out),
      footerLangs: footerLangLinks(out),
      nav: navHtml(t, lang, out),
      homeUrl: urlPath(lang, ''),
      comparisonUrl: urlPath(lang, 'comparison/'),
      privacyUrl: urlPath(lang, 'privacy/'),
      termsUrl: urlPath(lang, 'terms/'),
    };

    if (page.id === 'home') {
      meta = { title: t.home.metaTitle, desc: t.home.metaDesc };
      body = render(templates['index.html'], Object.assign({}, base, {
        appData: appDataScript(t, lang),
        faqHtml: faqHtml(t.home.faq),
        jsonld: `<script type="application/ld+json">${webAppJsonLd(t)}</script>\n<script type="application/ld+json">${faqJsonLd(t.home.faq)}</script>`,
      }));
    } else if (page.id === 'comparison') {
      meta = { title: t.comparison.metaTitle, desc: t.comparison.metaDesc };
      body = render(templates['comparison.html'], Object.assign({}, base, {
        tableHtml: comparisonTable(t),
        summariesHtml: comparisonSummaries(t),
        jsonld: '',
      }));
    } else if (page.id === 'review') {
      const p = platformsData.platforms.find((x) => x.id === page.platform);
      const rv = t.reviews[page.platform];
      meta = { title: rv.metaTitle, desc: rv.metaDesc };
      body = render(templates['review.html'], Object.assign({}, base, {
        rv,
        platformName: p.name,
        pricingTable: reviewPricingTable(t, p),
        prosHtml: listHtml(rv.pros),
        consHtml: listHtml(rv.cons),
        faqHtml: faqHtml(rv.faq),
        cta: affLink(p.id, t.common.ctaVisit.replace('{name}', p.name), 'btn btn-large'),
        jsonld: `<script type="application/ld+json">${faqJsonLd(rv.faq)}</script>`,
      }));
    } else {
      const sec = t[page.section];
      meta = { title: sec.metaTitle, desc: sec.metaTitle };
      body = render(templates['legal.html'], Object.assign({}, base, {
        legalTitle: sec.h1,
        legalBody: paragraphs(sec.body),
        jsonld: '',
      }));
    }

    const html = render(shell, Object.assign({}, base, {
      metaTitle: esc(meta.title),
      metaDesc: esc(meta.desc),
      content: body,
    }));
    writeFile(path.posix.join(url.replace(/^\//, ''), 'index.html'), html);
  }
}

// sitemap + robots
writeFile('sitemap.xml',
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  sitemapUrls.map((u) => `  <url><loc>${u}</loc></url>`).join('\n') +
  '\n</urlset>\n');
writeFile('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${BASE_URL}/sitemap.xml\n`);

console.log(`Built ${sitemapUrls.length} pages for ${LANGS.length} languages -> dist/`);
