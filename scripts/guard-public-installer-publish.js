'use strict';
const {publishedTier}=require('./sync-installer-access');
(async()=>{
  const response=await fetch('https://api.github.com/graphql',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),
    headers:{Authorization:`Bearer ${process.env.GH_TOKEN}`,Accept:'application/vnd.github+json','Content-Type':'application/json'},
    body:JSON.stringify({query:'{user(login:"srdjankotarlic"){sponsorsListing{tiers(first:100){nodes{id isOneTime monthlyPriceInDollars}}}}}'})
  });
  if(!response.ok)throw new Error('Cannot verify official installer distribution status');
  if(publishedTier(await response.json()))
    throw new Error('Official installers use the private download repository while the paid offer is active. Do not publish public assets.');
})().catch(error=>{console.error(error.message);process.exitCode=1;});
