'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {publicOffer,readPublicOffer,closeCheckout,closeLandingOffer,publicInstallersReady}=require('../scripts/sync-installer-access');
const profile='srdjankotarlic Select a tier Choose a custom amount';
test('only the exact public installer checkout card keeps paid access active',()=>{
  assert.equal(publicOffer(profile+' <a href="/login?return_to=%2Fsponsors%3Ftier_id%3D692198">Select</a><p>ProTimer — $1 once. Official downloads.</p>'),true);
  assert.equal(publicOffer(profile+' <a href="/sponsorships?tier_id=692198&amp;preview=false">Select</a><p>ProTimer — $1 once. Official downloads.</p>'),true);
  assert.equal(publicOffer(profile),false);
  assert.equal(publicOffer(profile+' <a href="/sponsorships?tier_id=6921981">Another tier</a>'),false);
  assert.equal(publicOffer(profile+' <a href="/sponsorships?tier_id=690013">Select</a><p>Kyron Studio — $4 once. Official downloads.</p>'),false);
});
test('unknown sponsorship state cannot change the checkout',()=>{
  for(const value of ['',null,'GitHub outage','<p>ProTimer — $1 once. Official downloads.</p>'])
    assert.throws(()=>publicOffer(value),/Cannot confirm/);
  assert.throws(()=>publicOffer(profile+' <p>ProTimer — $1 once. Official downloads.</p>'),/format changed/);
});
test('public offer checks transmit no account credentials and reject HTTP failures',async()=>{
  await readPublicOffer(async(url,options)=>{
    assert.equal(url,'https://github.com/sponsors/srdjankotarlic?frequency=one-time');
    assert.equal(options.headers.Authorization,undefined);
    assert.equal(options.redirect,'error');
    return new Response(profile);
  });
  await assert.rejects(readPublicOffer(async()=>new Response('outage',{status:503})),/503/);
});

test('closing the offer shows the two public installers and preserves buyers’ access',()=>{
  const page = `<title>ProTimer — $1 once</title>
<div id="bundle-checkout"><p>One payment includes three installers.</p><a href="https://github.com/sponsors/srdjankotarlic/sponsorships?tier_id=692198">Buy</a></div>
<h2>Also in the bundle</h2>
<a href="../kyron-studio/">Buy Kyron Studio</a>
<a href="https://github.com/protimer-downloads/installers/releases/tag/v2.8.2">ProTimer</a>
<a href="https://github.com/protimer-downloads/installers/releases/tag/pptbridge-v0.5.13-mac-v0.5.10-win">PPTBridge SK</a>
<a href="https://github.com/protimer-downloads/installers/releases/tag/kyron-v2.0.2">Kyron Studio</a>`;
  const closed = closeCheckout(page, true);
  assert.doesNotMatch(closed, /sponsorships\?tier_id=692198/);
  assert.match(closed, /ProTimer and PPTBridge SK installers are free to download/);
  for (const repo of ['protimer', 'pptbridge-sk-obs']) {
    assert.ok(closed.includes(`https://github.com/srdjankotarlic/${repo}/releases`));
  }
  for (const tag of ['v2.8.2', 'pptbridge-v0.5.13-mac-v0.5.10-win', 'kyron-v2.0.2']) {
    assert.ok(closed.includes(`https://github.com/protimer-downloads/installers/releases/tag/${tag}`));
  }
  assert.doesNotMatch(closed, /srdjankotarlic\/kajron-atomic-studio\/releases/);
  assert.match(closed, /href="\.\.\/kyron-studio\/">Buy Kyron Studio/);
  assert.doesNotMatch(closed, /\$1|1 USD|One payment includes/);
  assert.match(closed, /<h2>Related tools<\/h2>/);
  const restoring = closeCheckout(page, false);
  assert.doesNotMatch(restoring, /sponsorships\?tier_id=692198|href="https:\/\/github.com\/srdjankotarlic\/[^"]+\/releases/);
  assert.match(restoring, /GitHub is restoring the ProTimer and PPTBridge SK installers/);
  assert.doesNotMatch(restoring, /\$1|1 USD|One payment includes/);
  assert.throws(()=>closeCheckout('<main>Unexpected template</main>'), /exactly one/);
});

test('the free checkout waits for the Windows PPTBridge release as well as Mac', async () => {
  const published = () => Response.json({draft: false, assets: [{}]});
  assert.equal(await publicInstallersReady(async (url) =>
    url.endsWith('pptbridge-sk-obs/releases/tags/v0.5.10') ? new Response(null, {status: 404}) : published()), false);
  assert.equal(await publicInstallersReady(async () => published()), true);
});

test('the landing page stops advertising a closed offer in visible and structured copy', () => {
  const page = `<script type="application/ld+json">
{"@graph":[{"@type":"SoftwareApplication","name":"ProTimer","offers": {"price": "1","priceCurrency":"USD"}}]}
</script>
<a href="download/">Get ProTimer<span data-active-offer> · $1 once</span></a>
<small data-active-offer>One payment also includes PPTBridge SK and Kyron Studio.</small>`;
  for (const markup of [page, page.replace(/\r?\n/g, '\r\n')]) {
    for (const available of [true, false]) {
      const closed = closeLandingOffer(markup, available);
      assert.doesNotMatch(closed, /data-active-offer|\$1|One payment/);
      assert.match(closed, /href="download\/">Get ProTimer<\/a>/);
      const data = JSON.parse(closed.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
      const application = data['@graph'].find(item => item['@type'] === 'SoftwareApplication');
      assert.equal(application.offers?.price, available ? '0' : undefined);
    }
  }
});
