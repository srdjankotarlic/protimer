'use strict';
const {readFile,writeFile}=require('node:fs/promises');
const {execFileSync}=require('node:child_process');

const repository='srdjankotarlic/protimer';
function publicOffer(html){
  if(typeof html!=='string'||html.length>4*1024*1024||!html.includes('srdjankotarlic')||
    !html.includes('Select a tier')||!html.includes('Choose a custom amount'))
    throw new Error('Cannot confirm public sponsorship status');
  // The anonymous official tier card links to login with this exact checkout destination.
  // A repository GITHUB_TOKEN cannot query personal Sponsors data through GraphQL.
  const link=/(?:tier_id=690013(?:[&"']|&amp;)|tier_id%3[Dd]690013(?:%26|["']))/.test(html);
  const description=html.includes('ProTimer desktop download');
  if(link!==description)throw new Error('Public sponsorship page format changed');
  return link;
}
async function readPublicOffer(fetchImpl=fetch){
  const response=await fetchImpl('https://github.com/sponsors/srdjankotarlic?frequency=one-time',{
    redirect:'error',signal:AbortSignal.timeout(30000),headers:{'User-Agent':'ProTimer-Installer-Access'}
  });
  if(!response.ok)throw new Error(`Public sponsorship check failed (${response.status})`);
  return publicOffer(await response.text());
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
  const active=await readPublicOffer(fetchImpl);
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
module.exports={publicOffer,readPublicOffer};
