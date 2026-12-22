'use strict';

// Run alongside npm test on all three OSes. All checks are local and do not create visits.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const root = 'https://srdjankotarlic.github.io/protimer/';
const config = JSON.parse(read('i18n/config.json'));
const sponsor = 'https://github.com/sponsors/srdjankotarlic/sponsorships?tier_id=692198';
const itch = 'https://srdjankotarlic.itch.io/protimer';
const gumroad = 'https://kotagimna.gumroad.com/l/protimer';
const pkg = JSON.parse(read('package.json'));
// Prereleases keep the public pages on the last stable downloads.
const version = pkg.version.includes('-') ? pkg.config.stableVersion : pkg.version;
const release = 'https://github.com/srdjankotarlic/protimer/releases/download/v' + version + '/';
const windows = release + 'ProTimer-Setup-' + version + '.exe';
const mac = release + 'ProTimer-' + version + '-arm64.dmg';
const sitemap = read('docs/sitemap.xml');
const homes = ['docs/index.html', ...config.languages.map(lang => 'docs/' + lang + '/index.html')];
const paths = [
  ...homes,
  ...['free-stage-timer', 'obs-stage-timer', 'companion-stage-timer', 'guides', 'press', 'watch']
    .flatMap(dir => fs.readdirSync(path.join(__dirname, '..', 'docs', dir), { recursive: true })
      .map(name => 'docs/' + dir + '/' + name.replaceAll('\\', '/'))
      .filter(file => file.endsWith('.html') && file !== 'docs/guides/obs-lower-thirds.html'))
];
const pages = new Map(paths.map(file => [root + file.slice(5).replace(/index\.html$/, ''), read(file)]));

function checkOffers(text, file) {
  const offers = [...text.matchAll(/https:\/\/(?:github\.com\/sponsors\/|srdjankotarlic\.itch\.io\/|kotagimna\.gumroad\.com\/)[^\s"')<>]+/g)]
    .map(m => new URL(m[0].replaceAll('&amp;', '&')))
    .map(url => url.origin === new URL(itch).origin ? url.origin + url.pathname : url.href);
  // ProTimer is free: direct downloads first, free store copies second, no checkout.
  assert.deepEqual([...new Set(offers)], [itch, gumroad], file);
  assert.ok(text.includes(windows), file + ' Windows download');
  assert.ok(text.includes(mac), file + ' Mac download');
  assert.doesNotMatch(text, /[·>] ?(?:GitHub Sponsors · )?\$1 once|\$0\.70/, file);
}

test('free ProTimer downloads and short demos on the landing pages and all localized guides', () => {
  for (const file of ['README.md', 'README.sr.md']) checkOffers(read(file), file);
  for (const file of paths) {
    const html = read(file);
    checkOffers(html, file);
    assert.match(html, /<script defer src="(?:\.\.\/)*checkout\.js"><\/script>/, file);
    assert.match(html, /<video [^>]*\bcontrols\b/, file);
    if (file !== 'docs/watch/index.html') assert.match(html, /src="(?:\.\.\/)*demo\.mp4"/, file);
    if (homes.includes(file)) {
      assert.match(html, /href="https:\/\/srdjankotarlic\.github\.io\/pptbridge-sk-obs\/(?:[a-z-]+\/)?#buy-installers"/, file);
      for (const id of ['demo', 'download', 'windows', 'mac', 'bundle-checkout', 'verify', 'previous-purchase', 'rehearse']) {
        assert.ok(html.includes('id="' + id + '"'), file + '#' + id);
      }
      assert.match(html, /protimer-downloads\/protimer-installers/);
      assert.match(html, /protimer-downloads\/installers\/releases\/tag/);
      assert.match(html, /crew\/stage-check-en\.pdf/);
      assert.match(html, /crew\/buehnencheck-de\.pdf/);
      const app = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1])
        ['@graph'].find(node => node['@type'] === 'SoftwareApplication');
      assert.equal(app.offers.price, '0');
      assert.match(html, /https:\/\/srdjankotarlic\.github\.io\/stagedeck\//);
      assert.equal(app.offers.priceCurrency, 'USD');
      assert.equal(app.downloadUrl, app.url + '#download');
    }
  }
});

test('ProTimer canonicals, localized page identities, alternates, assets and anchors', () => {
  const alternates = html => [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)]
    .map(m => [m[1], m[2]]);
  for (const [url, html] of pages) {
    assert.deepEqual([...html.matchAll(/<link rel="canonical" href="([^"]+)"/g)].map(m => m[1]), [url]);
    assert.ok(sitemap.includes('<loc>' + url + '</loc>'), url);
    assert.doesNotMatch(html, /<meta name="robots" content="[^"]*noindex/i);
    assert.match(html, /<title>[^<]+<\/title>/);
    assert.match(html, /<meta name="description" content="[^"]+"/);
    for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      for (const node of JSON.parse(json)['@graph'] || []) {
        if (node['@type'] === 'WebPage') assert.equal(node.url, url);
      }
    }
    const locales = alternates(html);
    if (locales.length) {
      assert.ok(locales.some(([, dest]) => dest === url), url);
      assert.equal(locales.length, config.languages.length + 2, url);
      for (const [, dest] of locales) assert.deepEqual(alternates(pages.get(dest)), locales, dest);
    }
    for (const [, attr] of html.matchAll(/(?:href|src|poster)="([^"]+)"/g)) {
      const out = new URL(attr.replaceAll('&amp;', '&'), url);
      if (!out.href.startsWith(root)) continue;
      const local = root + out.pathname.slice('/protimer/'.length);
      const file = 'docs/' + local.slice(root.length) + (local.endsWith('/') ? 'index.html' : '');
      assert.ok(fs.existsSync(path.join(__dirname, '..', file)), url + ' -> ' + attr);
      if (out.hash && pages.has(local)) assert.ok(pages.get(local).includes('id="' + out.hash.slice(1) + '"'), url + ' -> ' + attr);
    }
  }
});

test('legacy download routing preserves query parameters and only known fragments', () => {
  const script = read('docs/download/index.html').match(/<script>([\s\S]+?)<\/script>/)[1];
  for (const hash of ['', '#bundle-checkout', '#previous-purchase', '#verify', '#unknown']) {
    let destination;
    const search = '?utm_source=forum&utm_content=old%20link';
    vm.runInNewContext(script, { location: { hash, search, replace: path => { destination = path; } } });
    const expected = hash && hash !== '#unknown' ? hash : '#download';
    assert.equal(new URL(destination, root + 'download/').href, root + search + expected);
  }
});

test('carry campaign context to product pages and itch only, leave other links and private parameters alone', () => {
  const links = [sponsor, itch + '?utm_campaign=protimer', gumroad, root + 'de/#download', root + 'crew/stage-check-en.pdf',
    'https://github.com/protimer-downloads/protimer-installers', root + 'kyron-studio/', 'https://itch.io/docs/buying/already-bought'];
  function route(search) {
    const anchors = links.map(href => ({ href, getAttribute: () => href }));
    const location = { search, hash: '', origin: new URL(root).origin };
    vm.runInNewContext(read('docs/checkout.js'), {
      URL, URLSearchParams, location, HTMLDetailsElement: class {},
      window: { addEventListener() {} },
      document: { querySelectorAll: () => anchors, getElementById: () => null }
    });
    return anchors.map(a => a.href);
  }
  assert.deepEqual(route(''), links);
  const result = route('?utm_source=forum&utm_medium=social&utm_content=original&utm_campaign=events&utm_term=stage%20timer&secret=never');
  for (const [i, address] of result.entries()) {
    if (![1, 3].includes(i)) { assert.equal(address, links[i]); continue; }
    const u = new URL(address);
    assert.deepEqual(Object.fromEntries(u.searchParams), {
      utm_source: 'forum', utm_medium: 'social', utm_content: 'original', utm_campaign: 'events', utm_term: 'stage timer'
    });
    assert.equal(u.hash, new URL(links[i]).hash);
  }
});

test('both READMEs retain working download, badge and installer anchors', () => {
  for (const file of ['README.md', 'README.sr.md']) {
    const md = read(file);
    const headings = [...md.matchAll(/^#+ (.+)$/gm)].map(m => m[1].toLowerCase().replace(/[^\p{L}\d -]/gu, '').replaceAll(' ', '-'));
    for (const [, href] of md.matchAll(/(?:\]\(|(?:href|src)=")([^ ")]*)/g)) {
      if (href.startsWith('#')) assert.ok(headings.includes(href.slice(1)), href);
      else if (href.startsWith(root)) {
        const u = new URL(href);
        const target = 'docs/' + u.pathname.slice('/protimer/'.length) + (u.pathname.endsWith('/') ? 'index.html' : '');
        const source = read(target);
        if (u.hash) assert.ok(source.includes('id="' + u.hash.slice(1) + '"'), href);
      } else if (!href.includes(':')) {
        assert.ok(fs.existsSync(path.join(__dirname, '..', href.split('#')[0])), href);
      }
    }
  }
});
