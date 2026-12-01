'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {publishedTier}=require('../scripts/sync-installer-access');
const state=nodes=>({data:{user:{sponsorsListing:{tiers:{nodes}}}}});
test('only the exact published one-time installer tier keeps paid access active',()=>{
  const tier={id:'ST_kwDOCGY93s4ACodd',isOneTime:true,monthlyPriceInDollars:1};
  assert.equal(publishedTier(state([tier])),true);
  assert.equal(publishedTier(state([])),false);
  for(const change of [{id:'different'},{isOneTime:false},{monthlyPriceInDollars:5}])
    assert.equal(publishedTier(state([{...tier,...change}])),false);
});
test('unknown sponsorship state cannot trigger restoration',()=>{
  for(const value of [{},null,{errors:[{message:'offline'}]},state(null)])
    assert.throws(()=>publishedTier(value),/Cannot confirm/);
});
