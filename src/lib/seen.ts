/** Runs fn once the visitor is looking at the page: now, or, when the browser prepared the page ahead of a click, at that click. */
export const whenSeen = (fn: () => void) => {
  if ((document as Document & { prerendering?: boolean }).prerendering) document.addEventListener('prerenderingchange', fn, { once: true });
  else fn();
};
