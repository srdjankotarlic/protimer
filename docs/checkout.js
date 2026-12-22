// Campaign tags belong on product journeys, never on private downloads or GitHub payment URLs.
(() => {
  const revealSection = () => {
    const target = document.getElementById(location.hash.slice(1));
    if (target instanceof HTMLDetailsElement) target.open = true;
  };
  revealSection();
  window.addEventListener('hashchange', revealSection);

  const incoming = new URLSearchParams(location.search);
  const tags = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term']
    .map(key => [key, incoming.get(key)])
    .filter(([, value]) => value && /^[\p{L}\p{N}._+~ -]{1,150}$/u.test(value));
  if (!tags.length) return;

  for (const link of document.querySelectorAll('a[href]')) {
    const url = new URL(link.href);
    const internal = url.origin === location.origin &&
      /^\/(?:protimer|pptbridge-sk-obs)\//.test(url.pathname) &&
      /(?:\/|\.html)$/.test(url.pathname) &&
      !/^\/protimer\/(?:kyron-studio\/|guides\/obs-lower-thirds\.html|privacy\.html)/.test(url.pathname);
    const store = url.origin === 'https://srdjankotarlic.itch.io' && url.pathname === '/protimer';
    if (!internal && !store) continue;
    if (link.getAttribute('href').startsWith('#')) continue;
    for (const [key, value] of tags) url.searchParams.set(key, value);
    link.href = url.href;
  }
})();
