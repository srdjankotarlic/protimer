// The shared bundle and the standalone tier use different GitHub checkout pages.
const bundleOffer = document.querySelector('#bundle-offer');
const kyronOffer = document.querySelector('#kyron-offer');
const inquire = document.querySelector('#inquire');
function updateCheckout() {
  const bundleOpen = Date.now() < Date.parse('2026-12-08T11:28:30.689Z');
  bundleOffer.hidden = !bundleOpen;
  kyronOffer.hidden = bundleOpen;
  inquire.hidden = true;
}
updateCheckout();
window.addEventListener('pageshow', updateCheckout);
