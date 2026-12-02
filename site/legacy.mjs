// Older addresses and where each lands now. A fragment (#e02) does not reach a web server, so the front door
// reads it in the browser and moves to the new place with location.replace, which leaves Back working.
// The same table is printed in the migration manifest and walked by test/site/legacy.mjs.
//
// Query parameters carried across: only those in KEEP. Anything else is dropped at the move.

export const KEEP = ['lang'];

const EX = Array.from({ length: 21 }, (_, i) => 'e' + String(i + 1).padStart(2, '0'));
const LAB_PAGES = ['lab', 'tour', 'desk', 'trust', 'sources', 'compare', 'ideas', 'status'];

// old fragment on /arun/ → new path under /arun/
export const HASH_MOVES = {
  ...Object.fromEntries(EX.map((e) => [e, `laboratory/#${e}`])),
  ...Object.fromEntries(LAB_PAGES.map((p) => [p, `laboratory/#${p}`])),
};
// fragments the front door answers itself
export const HASH_HERE = ['', 'home', 'top', 'stories', 'how', 'more', 'main', 'p-worlds', 'p-discovery', 'p-planet', 'x-worlds', 'r-region'];

// Runs first thing in the front door's <head>. Kept tiny and free of imports: it is inlined as text.
export function legacyScript() {
  const moves = JSON.stringify(HASH_MOVES), here = JSON.stringify(HASH_HERE), keep = JSON.stringify(KEEP);
  // runs when the page opens and again whenever the fragment changes while the page is open
  return `(function(){var M=${moves},H=${here},K=${keep},R=document.documentElement;function go(){try{var h=decodeURIComponent(location.hash.slice(1)).toLowerCase();` +
    `if(H.indexOf(h)>=0){R.removeAttribute('data-unknown');return}var q=new URLSearchParams(location.search),o=new URLSearchParams();K.forEach(function(k){if(q.has(k))o.set(k,q.get(k))});var s=o.toString();` +
    `if(M[h]){var p=M[h].split('#');location.replace(p[0]+(s?'?'+s:'')+'#'+p[1]);return}` +
    `R.setAttribute('data-unknown',h.slice(0,40));var n=document.querySelectorAll('[data-unknown-name]');for(var i=0;i<n.length;i++)n[i].textContent=h.slice(0,40)}catch(e){}}` +
    `go();addEventListener('hashchange',go)})();`;
}
