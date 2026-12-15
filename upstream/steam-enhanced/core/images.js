/*
 * Broken-image guard. An image whose load failed is marked data-se-img-broken until one of its
 * sources loads, and core/images.css keeps it invisible meanwhile, so the browser's
 * broken-image icon never shows. Covers the theme's fallback chains (Library Home art tries a
 * local copy, then the CDN) and Steam's own images alike.
 *
 * Load and error are heard on the document, in the capture phase (they don't bubble). An image
 * built off-page (innerHTML into a detached box) that fails or loads before it's attached sends
 * its event nowhere the document hears, so each image is also judged by its state when seen
 * (a listener on each image instead cost ~0.6 ms an image, ~120 ms/s of a game page round):
 * - loading with nothing drawn yet: hidden until it loads. This is the case that showed the
 *   icon: a fallback chain swaps in the next source inside the failure handler, and while
 *   that source loads the browser keeps drawing the failed one's broken icon;
 * - finished with no pixels: decode() tells a failure from an image without an intrinsic size
 *   (an SVG), which must stay visible.
 */
((SE) => {
  window.__seImages?.destroy();
  if (!document.documentElement) return;

  const BROKEN = 'data-se-img-broken';

  const hide = (img) => {
    if (!img.hasAttribute(BROKEN)) img.setAttribute(BROKEN, '');
  };
  const onError = (event) => {
    if (event.target.tagName === 'IMG') hide(event.target);
  };
  const onLoad = (event) => {
    if (event.target.tagName === 'IMG') event.target.removeAttribute(BROKEN);
  };

  const settle = (img) => {
    if (!img.getAttribute('src') && !img.getAttribute('srcset')) return;
    if (img.naturalWidth) {
      if (img.complete) img.removeAttribute(BROKEN);
      return;
    }
    if (!img.complete) {
      hide(img);
      return;
    }
    const source = img.currentSrc || img.src;
    img.decode().then(
      () => img.removeAttribute(BROKEN),
      () => {
        if ((img.currentSrc || img.src) === source && img.complete && !img.naturalWidth) hide(img);
      }
    );
  };

  const scan = (node) => {
    if (node.nodeType !== 1) return;
    if (node.tagName === 'IMG') settle(node);
    else for (const img of node.getElementsByTagName('img')) settle(img);
  };

  /*
   * A new source on a broken image keeps it hidden until that source loads (settle waits).
   * Only images: iframes, scripts, <source> and media carry src/srcset too.
   */
  const watcher = SE.watch(
    records => {
      for (const record of records) {
        if (record.type === 'attributes') {
          if (record.target.tagName === 'IMG') settle(record.target);
        } else {
          for (const node of record.addedNodes) scan(node);
        }
      }
    },
    { records: true, attributes: ['src', 'srcset'] }
  );
  document.addEventListener('error', onError, true);
  document.addEventListener('load', onLoad, true);
  scan(document.documentElement);
  // The shared watcher attaches to <body> at DOMContentLoaded; catch what rendered before that.
  if (!document.body) addEventListener('DOMContentLoaded', () => scan(document.documentElement), { once: true });

  window.__seImages = {
    destroy() {
      watcher.disconnect();
      document.removeEventListener('error', onError, true);
      document.removeEventListener('load', onLoad, true);
      for (const img of document.images) img.removeAttribute(BROKEN);
      delete window.__seImages;
    },
  };
})(window.__se);
