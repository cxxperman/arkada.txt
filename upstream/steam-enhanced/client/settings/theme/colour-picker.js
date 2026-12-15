/*
 * Custom colours' picker, a part of the theme's settings (theme-settings.js, whose swatches open
 * it): a square of saturation and brightness over a hue slider, and an opacity slider for a
 * see-through colour. Placed by its swatch (SE.placePop), drawn in the swatch's window; Esc or a
 * press outside closes it. The look is colour-picker.css.
 *   window.__seThemeSettingsParts.colourPicker
 *     .open(anchor, { label, value, alpha, onChange(value) })  value as the palette keeps it: #rrggbb,
 *         or rgba() when `alpha` (the opacity slider shows) and it's below 1
 *     .close()
 */
((SE) => {
  const parts = (window.__seThemeSettingsParts ||= {});
  parts.colourPicker?.close();
  const { t } = SE;

  // Each change is written to storage and restyles every window, so a drag applies this often
  const APPLY_MS = 80;

  const clamp = (n, max = 1) => Math.min(max, Math.max(0, n));

  // '#rrggbb' or 'rgba(r, g, b, a)' → { h: 0-360, s, v, a: 0-1 }
  const parse = (value) => {
    const hex = /^#([0-9a-f]{6})$/i.exec(value);
    const n = hex && parseInt(hex[1], 16);
    const [r, g, b, a = 1] = hex ? [n >> 16, (n >> 8) & 255, n & 255] : value.match(/\d*\.?\d+/g).map(Number);
    const max = Math.max(r, g, b);
    const span = max - Math.min(r, g, b);
    let h = 0;
    if (span) h = max === r ? ((g - b) / span + 6) % 6 : max === g ? (b - r) / span + 2 : (r - g) / span + 4;
    return { h: h * 60, s: max ? span / max : 0, v: max / 255, a };
  };

  const format = ({ h, s, v, a }) => {
    const rgb = [5, 3, 1].map((n) => {
      const k = (n + h / 60) % 6;
      return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))));
    });
    return a < 1
      ? `rgba(${rgb.join(', ')}, ${Number(a.toFixed(2))})`
      : `#${rgb.map((n) => n.toString(16).padStart(2, '0')).join('')}`;
  };

  let close = null; // the open picker's

  function open(anchor, { label, value, alpha, onChange }) {
    const again = close?.anchor === anchor;
    close?.();
    if (again) return;

    const doc = anchor.ownerDocument;
    const win = doc.defaultView;
    const colour = parse(value);
    const pop = doc.createElement('div');
    pop.className = 'se-placed se-ts-cp';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', label);

    const square = doc.createElement('div');
    square.className = 'se-ts-cp-square';
    square.tabIndex = 0;
    square.setAttribute('role', 'slider');
    square.setAttribute('aria-label', t('Saturation and brightness'));
    square.append(doc.createElement('span'));
    const slider = (className, name, max, now) => {
      const node = doc.createElement('input');
      node.type = 'range';
      node.className = `se-ts-cp-slider ${className}`;
      node.max = max;
      node.value = now;
      node.setAttribute('aria-label', name);
      return node;
    };
    const hue = slider('se-ts-cp-hue', t('Hue'), 359, Math.round(colour.h));
    const opacity = alpha ? slider('se-ts-cp-alpha', t('Opacity'), 100, Math.round(colour.a * 100)) : null;
    pop.append(square, hue, ...(opacity ? [opacity] : []));

    const paint = () => {
      const percent = (n) => `${Math.round(n * 100)}%`;
      pop.style.setProperty('--se-cp-hue', `hsl(${colour.h} 100% 50%)`);
      pop.style.setProperty('--se-cp-solid', format({ ...colour, a: 1 }));
      pop.style.setProperty('--se-cp-x', `${colour.s * 100}%`);
      pop.style.setProperty('--se-cp-y', `${(1 - colour.v) * 100}%`);
      square.setAttribute('aria-valuenow', Math.round(colour.s * 100));
      square.setAttribute('aria-valuetext', `${percent(colour.s)}, ${percent(colour.v)}`);
    };

    let timer = 0;
    const apply = () => {
      if (!timer) return;
      win.clearTimeout(timer);
      timer = 0;
      onChange(format(colour));
    };
    const change = () => {
      paint();
      timer ||= win.setTimeout(apply, APPLY_MS);
    };

    let box = null; // the square's place, read once a drag
    const drag = (event) => {
      if (!box) return;
      colour.s = clamp((event.clientX - box.left) / box.width);
      colour.v = 1 - clamp((event.clientY - box.top) / box.height);
      change();
    };
    const drop = () => {
      box = null;
    };
    square.addEventListener('pointerdown', (event) => {
      if (event.button) return;
      square.setPointerCapture(event.pointerId);
      box = square.getBoundingClientRect();
      drag(event);
    });
    square.addEventListener('pointermove', drag);
    square.addEventListener('lostpointercapture', drop);
    square.addEventListener('keydown', (event) => {
      const step = event.shiftKey ? 0.1 : 0.01;
      const [x, y] = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[event.key] || [];
      if (x === undefined) return;
      event.preventDefault();
      colour.s = clamp(colour.s + x * step);
      colour.v = clamp(colour.v + y * step);
      change();
    });
    hue.addEventListener('input', () => {
      colour.h = Number(hue.value);
      change();
    });
    opacity?.addEventListener('input', () => {
      colour.a = Number(opacity.value) / 100;
      change();
    });

    const place = () => SE.placePop(pop, anchor, null, { align: 'start' });
    const onOutside = (event) => {
      if (!pop.contains(event.target) && !anchor.contains(event.target)) close?.();
    };
    const onKey = (event) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation(); // the settings stay open
      close?.();
      anchor.focus();
    };
    const shut = () => {
      close = null;
      apply();
      pop.remove();
      doc.removeEventListener('pointerdown', onOutside, true);
      doc.removeEventListener('keydown', onKey, true);
      win.removeEventListener('resize', place);
      anchor.setAttribute('aria-expanded', 'false');
    };
    close = Object.assign(shut, { anchor });

    paint();
    doc.body.append(pop);
    place();
    doc.addEventListener('pointerdown', onOutside, true);
    doc.addEventListener('keydown', onKey, true);
    win.addEventListener('resize', place);
    anchor.setAttribute('aria-expanded', 'true');
    square.focus({ focusVisible: false });
  }

  parts.colourPicker = { open, close: () => close?.() };
})(window.__se);
