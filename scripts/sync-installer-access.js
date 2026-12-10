'use strict';
const {readFile,writeFile}=require('node:fs/promises');
// GitHub Sponsors one-time tier "ProTimer — $1 once" that sells the official installers.
const OFFER_TIER='692198';

function publicOffer(html){
  if(typeof html!=='string'||html.length>4*1024*1024||!html.includes('srdjankotarlic')||
    !html.includes('Select a tier')||!html.includes('Choose a custom amount'))
    throw new Error('Cannot confirm public sponsorship status');
  // The anonymous official tier card links to login with this exact checkout destination.
  // A repository GITHUB_TOKEN cannot query personal Sponsors data through GraphQL.
  const link=new RegExp(`(?:tier_id=${OFFER_TIER}(?:[&"']|&amp;)|tier_id%3[Dd]${OFFER_TIER}(?:%26|["']))`).test(html);
  const description=/<p>ProTimer — [^<]*Official downloads\./.test(html);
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
async function publicInstallersReady(fetchImpl=fetch) {
  const releases = [
    ['protimer', 'v2.8.2'],
    ['pptbridge-sk-obs', 'v0.5.13'],
    ['pptbridge-sk-obs', 'v0.5.10'],
  ];
  const results = await Promise.all(releases.map(async ([repo, tag]) => {
    const response = await fetchImpl(`https://api.github.com/repos/srdjankotarlic/${repo}/releases/tags/${tag}`, {
      redirect:'error', signal:AbortSignal.timeout(30000), headers:{'User-Agent':'ProTimer-Installer-Access'}
    });
    if (response.status === 404) return false;
    if (!response.ok) throw new Error(`Public installer check failed for ${repo} ${tag} (${response.status})`);
    const release = await response.json();
    return !release.draft && release.assets.length > 0;
  }));
  return results.every(Boolean);
}

function closeCheckout(html, available) {
  const activeCheckout = /<div id="bundle-checkout">[\s\S]*?<\/div>/g;
  if ([...html.matchAll(activeCheckout)].length !== 1) {
    throw new Error('Expected exactly one installer checkout section');
  }
  const status = available ? `<p><strong>The shared installer bundle has ended. ProTimer and PPTBridge SK installers are free to download.</strong></p>
    <ul>
      <li><a href="https://github.com/srdjankotarlic/protimer/releases/latest">Download ProTimer</a></li>
      <li><a href="https://github.com/srdjankotarlic/pptbridge-sk-obs/releases">Download PPTBridge SK for Windows or Mac</a></li>
    </ul>
    <p lang="sr">Plaćena ponuda je završena. Instaleri za ProTimer i PPTBridge SK su opet besplatni.</p>` :
    '<p><strong>The shared installer bundle has ended.</strong> GitHub is restoring the ProTimer and PPTBridge SK installers.</p>' +
    '<p lang="sr">Ponuda je završena. GitHub ponovo objavljuje instalere za ProTimer i PPTBridge SK.</p>';
  return html.replace(activeCheckout, `<div id="bundle-checkout">${status}</div>`)
    .replace('<h2>Also in the bundle</h2>', '<h2>Related tools</h2>')
    .replace('— $1 once</title>', '— official installers</title>')
    .replace('One $1 GitHub sponsorship gives you access to ProTimer, PPTBridge SK and Kyron Studio installers for Windows and Apple Silicon Mac.', 'Find ProTimer and PPTBridge SK installers and buy Kyron Studio for Windows or Mac.')
    .replace(' <strong>$1 once.</strong>', '')
    .replace('The $1 is for the prepared official installers and support for development.', available ? 'Official installers are available through the release links above.' : 'The public release links will appear once the official installers are restored.')
    .replace('<strong>$1 jednokratno</strong> za ProTimer, PPTBridge SK i Kyron Studio.', available ? 'Instaleri za ProTimer i PPTBridge SK su dostupni u javnim izdanjima iznad.' : 'Instaleri za ProTimer i PPTBridge SK će ponovo biti dostupni čim ih GitHub objavi.')
    .replace('Posle uplate prihvati GitHub pozivnicu sa naloga kojim si platio, pa izaberi instalere iz odeljka Already paid?. Obrada može potrajati.', 'Ako si već platio, privatni instaleri su i dalje dostupni u odeljku Already paid?.');
}

function closeLandingOffer(html, available) {
  return html
    .replace(/<(span|small) data-active-offer>[^<]*<\/\1>/g, '')
    .replace(/,\s*"offers": \{[^}]+\}/, offer =>
      available ? offer.replace('"price": "1"', '"price": "0"') : '');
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
  const checkout = await readFile(path, 'utf8');
  if (!checkout.includes(`sponsorships?tier_id=${OFFER_TIER}`)) {
    console.log('This page uses a different checkout. No changes.');
    return;
  }
  const available = await publicInstallersReady(fetchImpl);
  await writeFile(path, closeCheckout(checkout, available));
  const landingPath = 'docs/index.html';
  await writeFile(landingPath, closeLandingOffer(await readFile(landingPath, 'utf8'), available));
  if (process.env.GITHUB_OUTPUT) {
    await writeFile(process.env.GITHUB_OUTPUT, `checkout_updated=true\npublic_installers=${available}\n`, {flag:'a'});
  }
  console.log(available ? 'Public installer links are visible.' : 'Waiting for the public installer releases.');
}

if (require.main === module) {
  run({apply:process.argv.includes('--apply')}).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
module.exports = {publicOffer, readPublicOffer, closeCheckout, closeLandingOffer, publicInstallersReady};
