'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {publicOffer,readPublicOffer,closeCheckout,publicInstallersReady}=require('../scripts/sync-installer-access');
const profile='srdjankotarlic Select a tier Choose a custom amount';
test('only the exact public installer checkout card keeps paid access active',()=>{
  assert.equal(publicOffer(profile+' ProTimer desktop download <a href="/login?return_to=%2Fsponsors%3Ftier_id%3D690013">Select</a>'),true);
  assert.equal(publicOffer(profile+' ProTimer desktop download <a href="/sponsorships?tier_id=690013&amp;preview=false">Select</a>'),true);
  assert.equal(publicOffer(profile),false);
  assert.equal(publicOffer(profile+' <a href="/sponsorships?tier_id=6900131">Another tier</a>'),false);
});
test('unknown sponsorship state cannot change the checkout',()=>{
  for(const value of ['',null,'GitHub outage','ProTimer desktop download'])
    assert.throws(()=>publicOffer(value),/Cannot confirm/);
  assert.throws(()=>publicOffer(profile+' ProTimer desktop download'),/format changed/);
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
  const fs = require('node:fs');
  const page = fs.readFileSync(new URL('../docs/download/index.html', `file://${__filename}`), 'utf8');
  const closed = closeCheckout(page, true);
  assert.doesNotMatch(closed, /sponsorships\?tier_id=690013/);
  assert.match(closed, /ProTimer and PPTBridge SK installers are free to download/);
  for (const repo of ['protimer', 'pptbridge-sk-obs']) {
    assert.ok(closed.includes(`https://github.com/srdjankotarlic/${repo}/releases`));
  }
  for (const tag of ['v2.8.2', 'pptbridge-v0.5.13-mac-v0.5.10-win', 'kyron-v2.0.2']) {
    assert.ok(closed.includes(`https://github.com/protimer-downloads/installers/releases/tag/${tag}`));
  }
  assert.doesNotMatch(closed, /srdjankotarlic\/kajron-atomic-studio\/releases/);
  assert.match(closed, /href="..\/kyron-studio\/">Buy Kyron Studio/);
  const restoring = closeCheckout(page, false);
  assert.doesNotMatch(restoring, /sponsorships\?tier_id=690013|href="https:\/\/github.com\/srdjankotarlic\/[^"]+\/releases/);
  assert.match(restoring, /GitHub is restoring the free installers/);
  assert.throws(()=>closeCheckout('<main>Unexpected template</main>'), /exactly one/);
});

test('the free checkout waits for the Windows PPTBridge release as well as Mac', async () => {
  const published = () => Response.json({draft: false, assets: [{}]});
  assert.equal(await publicInstallersReady(async (url) =>
    url.endsWith('pptbridge-sk-obs/releases/tags/v0.5.10') ? new Response(null, {status: 404}) : published()), false);
  assert.equal(await publicInstallersReady(async () => published()), true);
});
