'use strict';
const {readFile,writeFile}=require('node:fs/promises');
const {execFileSync}=require('node:child_process');

const repository='srdjankotarlic/protimer';
const tierId='ST_kwDOCGY93s4ACodd';
function publishedTier(data){
  if(data?.errors?.length||!Array.isArray(data?.data?.user?.sponsorsListing?.tiers?.nodes))
    throw new Error('Cannot confirm public sponsorship status');
  return data.data.user.sponsorsListing.tiers.nodes.some(t=>
    t?.id===tierId&&t.isOneTime===true&&t.monthlyPriceInDollars===1);
}
async function run({apply=false,pagesOnly=false,fetchImpl=fetch}={}){
  if(!process.env.GH_TOKEN)throw new Error('Missing workflow token');
  async function api(route,{method='GET',body}={}){
    const response=await fetchImpl(`https://api.github.com/${route}`,{
      method,redirect:'error',signal:AbortSignal.timeout(30000),
      headers:{Authorization:`Bearer ${process.env.GH_TOKEN}`,Accept:'application/vnd.github+json',
        'Content-Type':'application/json','X-GitHub-Api-Version':'2022-11-28'},
      body:body?JSON.stringify(body):undefined
    });
    if(!response.ok)throw new Error(`GitHub access sync failed (${response.status})`);
    return response.status===204?null:response.json();
  }
  const state=await api('graphql',{method:'POST',body:{query:`{
    user(login:"srdjankotarlic"){sponsorsListing{tiers(first:100){nodes{id isOneTime monthlyPriceInDollars}}}}
  }`}});
  const active=publishedTier(state);
  if(process.env.GITHUB_OUTPUT)await writeFile(process.env.GITHUB_OUTPUT,`offer_active=${active}\n`,{flag:'a'});
  if(active){console.log('Official installer offer is active. No changes.');return;}
  if(!apply){console.log('Offer is closed. Dry run only; public files and releases unchanged.');return;}
  if(process.env.GITHUB_REPOSITORY!==repository||process.env.GITHUB_REF!=='refs/heads/main')
    throw new Error('Access restoration is restricted to the official main branch');
  // Check the inverse patch before touching any public release. Do not overwrite later edits.
  execFileSync('git',['apply','--reverse','--check','.github/installer-access/pricing.patch']);
  const releases=JSON.parse(await readFile('.github/installer-access/releases.json','utf8'));
  for(const release of pagesOnly?[]:releases){
    const current=await api(`repos/${repository}/releases/${release.id}`);
    if(current.tag_name!==release.tag)throw new Error('Release visibility snapshot no longer matches');
    if(current.draft)await api(`repos/${repository}/releases/${release.id}`,{method:'PATCH',
      body:{draft:false,prerelease:release.prerelease,make_latest:release.tag==='v2.8.2'?'true':'false'}});
  }
  execFileSync('git',['apply','--reverse','.github/installer-access/pricing.patch']);
  await writeFile('docs/download/index.html',`<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>Download ProTimer</title>
    <meta http-equiv="refresh" content="0;url=../#download"></head><body>
    <p><a href="../#download">Download ProTimer for Windows, Mac and Stream Deck</a>.</p>
    <p>Previous supporters can also keep using the private downloads they already received.</p></body></html>`);
  execFileSync('node',['scripts/check-public-docs.js'],{stdio:'inherit'});
  if(process.env.GITHUB_OUTPUT)await writeFile(process.env.GITHUB_OUTPUT,'restored=true\n',{flag:'a'});
  console.log('Original public installer access and download instructions restored.');
}
if(require.main===module)run({apply:process.argv.includes('--apply'),pagesOnly:process.argv.includes('--pages-only')}).catch(error=>{
  console.error(error.message);process.exitCode=1;
});
module.exports={publishedTier};
