'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {publicOffer,readPublicOffer}=require('../scripts/sync-installer-access');
const profile='srdjankotarlic Select a tier Choose a custom amount';
test('only the exact public installer checkout card keeps paid access active',()=>{
  assert.equal(publicOffer(profile+' ProTimer desktop download <a href="/login?return_to=%2Fsponsors%3Ftier_id%3D690013">Select</a>'),true);
  assert.equal(publicOffer(profile+' ProTimer desktop download <a href="/sponsorships?tier_id=690013&amp;preview=false">Select</a>'),true);
  assert.equal(publicOffer(profile),false);
  assert.equal(publicOffer(profile+' <a href="/sponsorships?tier_id=6900131">Another tier</a>'),false);
});
test('unknown sponsorship state cannot trigger restoration',()=>{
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
