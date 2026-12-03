'use strict';
const {readFile,writeFile}=require('node:fs/promises');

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
function closeCheckout(html) {
  const activeCheckout = /<div id="bundle-checkout">[\s\S]*?<\/div>/g;
  if ([...html.matchAll(activeCheckout)].length !== 1) {
    throw new Error('Expected exactly one installer checkout section');
  }
  return html.replace(activeCheckout,
    '<div id="bundle-checkout"><p><strong>This installer offer is closed.</strong> ' +
    'Existing buyers can still open their private downloads below.</p>' +
    '<p lang="sr">Ponuda je završena. Kupci i dalje imaju pristup svojim instalacijama.</p></div>');
}

async function run({apply=false,fetchImpl=fetch}={}) {
  const active = await readPublicOffer(fetchImpl);
  if (process.env.GITHUB_OUTPUT) {
    await writeFile(process.env.GITHUB_OUTPUT, `offer_active=${active}\n`, {flag:'a'});
  }
  if (active || !apply) {
    console.log(`Official installer offer is ${active ? 'active' : 'closed'}. No changes.`);
    return;
  }
  const path = 'docs/download/index.html';
  await writeFile(path, closeCheckout(await readFile(path, 'utf8')));
  if (process.env.GITHUB_OUTPUT) {
    await writeFile(process.env.GITHUB_OUTPUT, 'checkout_closed=true\n', {flag:'a'});
  }
  console.log('Closed the checkout page. Existing downloads are still private.');
}

if (require.main === module) {
  run({apply:process.argv.includes('--apply')}).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
module.exports = {publicOffer, readPublicOffer, closeCheckout};
