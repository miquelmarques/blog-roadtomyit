/* Encaminador per hash. isCurrent() evita que una resposta lenta trepitgi una pantalla més nova. */

let current = 0;
let render = () => {};

function segments() {
  try {
    return location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  } catch {
    return []; // hash mal codificat
  }
}

export function route() {
  const mine = ++current;
  window.scrollTo(0, 0);
  render(segments(), () => mine === current);
}

export function go(hash) {
  if (location.hash === hash) route();
  else location.hash = hash;
}

export function startRouter(handler) {
  render = handler;
  window.addEventListener('hashchange', route);
  route();
}
