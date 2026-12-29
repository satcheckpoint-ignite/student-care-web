// Optional Zoom Meeting SDK integration point. Do not put credentials on GitHub Pages.
// When configured, obtain a role-0 signature for the current meeting via an authenticated
// server endpoint that validates the slot and booking, then return {leave()}.
// No SDK loaded or student identity forwarded until the company has enabled its app.
export async function tryEmbeddedZoom({slot,db,media,onLeave}) {
  return null;
}
