// This checkout belongs to the existing time-limited bundle.
const bundleOffer = document.querySelector('#bundle-offer');
const inquire = document.querySelector('#inquire');
function updateCheckout() {
  const offerOpen = Date.now() < Date.parse('2026-12-08T11:28:30.689Z');
  bundleOffer.hidden = !offerOpen;
  inquire.hidden = offerOpen;
}
updateCheckout();
window.addEventListener('pageshow', updateCheckout);
