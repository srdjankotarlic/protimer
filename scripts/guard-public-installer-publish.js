'use strict';
const {readPublicOffer}=require('./sync-installer-access');
(async()=>{
  if(await readPublicOffer())
    throw new Error('Official installers use the private download repository while the paid offer is active. Do not publish public assets.');
})().catch(error=>{console.error(error.message);process.exitCode=1;});
