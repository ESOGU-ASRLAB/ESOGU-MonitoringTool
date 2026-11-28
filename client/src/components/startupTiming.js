export function markStartup(name) {
  if (typeof performance === 'undefined' || !performance.mark || performance.getEntriesByName('matisse:' + name).length) return;
  performance.mark('matisse:' + name);
}
