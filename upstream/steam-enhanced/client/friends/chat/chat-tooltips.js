/*
 * Replace native browser title attributes in Friends & Chat windows with Steam React tooltips.
 * A row's title is moved aside as it appears; its tooltip mounts on the first hover (a React root
 * per titled row of the Friends list cost ~60 ms in one pass at startup).
 */
((SE) => {
  window.__seChatTooltips?.destroy();

  const mounts = new Map();
  const savedTitles = new WeakMap();
  const labels = new WeakMap();
  /* Every target lives in Friends & Chat; outside it no mutation (or title change) matters */
  const SCOPE = '.friendsui-container, .friendlist, .multiChatDialog';
  const MARK = 'data-se-native-tip';
  let gate;
  let observer;
  let sweep;

  const TARGET_SELECTOR =
    '.se-chat-tile[data-se-chat-tip], .friendlist [title], .multiChatDialog [title], .friendlist [data-se-native-tip], .multiChatDialog [data-se-native-tip]';

  const release = (node, entry) => {
    entry.root.unmount();
    entry.host.remove();
    node.style.position = entry.oldPosition;
    mounts.delete(node);
  };

  // A whole Friends & Chat tree can leave from outside the scope (the dock unmounting it).
  const prune = () => {
    for (const [node, entry] of mounts) {
      if (!node.isConnected || !entry.host.isConnected) release(node, entry);
    }
  };

  const render = (native, entry, label) => {
    if (entry.label === label) return;
    entry.label = label;
    entry.root.render(
      native.React.createElement(native.Tooltip, {
        toolTipContent: label,
        bTopmost: true,
        nDelayShowMS: 200,
        direction: 'bottom',
        bPortalToBody: true,
        children: native.React.createElement('span', { className: 'se-chat-tooltip-hitbox' }),
      })
    );
  };

  // The title moved aside and the node marked; a mounted tooltip follows a changed label
  const update = () => {
    prune();

    const nodes = document.querySelectorAll(TARGET_SELECTOR);
    if (!nodes.length) return;
    let native;
    for (const node of nodes) {
      if (node.closest('.GamepadMode') || node.matches('input, textarea, select, option, svg, [title=""]')) continue;
      const rawTitle = node.getAttribute('title');
      if (rawTitle) {
        savedTitles.set(node, rawTitle);
        node.removeAttribute('title');
      }
      const label = node.getAttribute('data-se-chat-tip') || rawTitle || savedTitles.get(node);
      if (!label) continue;
      labels.set(node, label);
      if (!node.hasAttribute(MARK)) node.setAttribute(MARK, '');
      const entry = mounts.get(node);
      if (entry && entry.label !== label && (native ??= window.__seNativeTooltips?.resolve())) render(native, entry, label);
    }
  };

  // First hover: the tooltips of the node under the pointer and its titled ancestors mount
  const onOver = (event) => {
    let node = event.target.closest?.(`[${MARK}]`);
    if (!node) return;
    const native = window.__seNativeTooltips?.resolve();
    if (!native) return;
    for (; node; node = node.parentElement?.closest(`[${MARK}]`)) {
      const label = labels.get(node);
      if (!label || mounts.has(node) || !node.isConnected) continue;
      const host = document.createElement('span');
      host.className = 'se-chat-tooltip-host';
      const oldPosition = node.style.position;
      if (getComputedStyle(node).position === 'static') node.style.position = 'relative';
      node.appendChild(host);
      const entry = { host, root: native.DOM.createRoot(host), label: null, oldPosition };
      mounts.set(node, entry);
      render(native, entry, label);
    }
  };

  const present = () => !!document.querySelector(SCOPE);

  // Settings, Properties and other windows never show Friends & Chat: wait for it to appear.
  const start = () => {
    if (!present()) {
      gate ||= SE.watch(() => present() && start());
      return;
    }
    gate?.disconnect();
    gate = null;
    observer ||= SE.watch(update, { scope: SCOPE, attributes: ['data-se-chat-tip', 'title'] });
    // Removed chat rows don't always pass through the scoped watcher; a 5 s sweep drops stale
    // tooltips, only while any are mounted.
    sweep ||= SE.poll(prune, 5000, { active: () => mounts.size > 0 });
    document.addEventListener('pointerover', onOver, true);
    update();
  };

  window.__seChatTooltips = {
    destroy() {
      gate?.disconnect();
      observer?.disconnect();
      sweep?.disconnect();
      document.removeEventListener('pointerover', onOver, true);
      for (const [node, entry] of mounts) release(node, entry);
      // Every node this window marked gets its title back
      for (const node of document.querySelectorAll(`[${MARK}]`)) {
        if (!labels.has(node)) continue;
        node.removeAttribute(MARK);
        if (savedTitles.has(node) && !node.hasAttribute('title')) node.setAttribute('title', savedTitles.get(node));
      }
      removeEventListener('DOMContentLoaded', start);
      delete window.__seChatTooltips;
    },
  };

  if (document.body) start();
  else addEventListener('DOMContentLoaded', start, { once: true });
})(window.__se);
