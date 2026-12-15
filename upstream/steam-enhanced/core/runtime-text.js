/*
 * The runtime, part 3 of 4 (core/runtime.js names the parts), listed after runtime-steam.js: theme
 * elements and text (el, setText, the inline icons, esc; t from core/i18n.js) and the labels for
 * dates, sizes, amounts and initials, added to window.__se before any feature runs (runtime-art.js
 * uses esc).
 */
(() => {
  const SE = window.__se;
  if (!SE || SE.esc) return;
  const { t, locale } = window.__seI18n;

  // A theme element: tag, optional class, optional text.
  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  };

  // Writes text only when it differs: a rewrite swaps the text node out from under the pointer.
  const setText = (node, value) => {
    if (node && node.textContent !== value) node.textContent = value;
  };

  /*
   * Inline SVG icons from a name -> markup map (24-unit viewBox):
   *   const { icon, setIcon } = SE.icons(ICONS);
   * icon(name, className?) makes one (empty for an unknown name); setIcon(svg, name) swaps an icon
   * in place.
   */
  const icons = (map) => {
    const markup = (name) => map[name] ?? '';
    return {
      icon(name, className) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('aria-hidden', 'true');
        if (className) svg.setAttribute('class', className);
        svg.dataset.icon = name;
        svg.innerHTML = markup(name);
        return svg;
      },
      setIcon(svg, name) {
        if (svg.dataset.icon === name) return;
        svg.dataset.icon = name;
        svg.innerHTML = markup(name);
      },
    };
  };

  const HTML_ENTITIES = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  };

  // How long ago a Unix time (seconds) was: "just now", "5 min ago", "3 h ago", "yesterday",
  // "12 days ago", then weeks, months and years; `bare`: without "ago" ("5 min", "12 days")
  const ago = (time, { bare = false } = {}) => {
    if (!time) return '';
    const s = Date.now() / 1000 - time;
    if (s < 45) return t('just now');
    if (s < 3600) {
      const n = Math.max(1, Math.round(s / 60));
      return bare ? t('{n} min', { n }) : t('{n} min ago', { n });
    }
    if (s < 86400) {
      const n = Math.round(s / 3600);
      return bare ? t('{n} h', { n }) : t('{n} h ago', { n });
    }
    if (s < 172800) return t('yesterday');
    const day = Math.round(s / 86400);
    if (day < 14) return bare ? t.n(day, '{n} day', '{n} days') : t.n(day, '{n} day ago', '{n} days ago');
    if (day < 60) {
      const n = Math.round(day / 7);
      return bare ? t('{n} wk', { n }) : t('{n} wk ago', { n });
    }
    if (day < 365) {
      const n = Math.round(day / 30);
      return bare ? t('{n} mo', { n }) : t('{n} mo ago', { n });
    }
    const n = Math.round(day / 365);
    return bare ? t('{n} yr', { n }) : t('{n} yr ago', { n });
  };

  // One formatter each: toLocaleDateString with options builds a new one per call (a list's
  // thousand dates)
  const DAY = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' });
  const DAY_YEAR = new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', year: 'numeric' });

  // A Unix time's day: "Today", "Yesterday", then the date (with its year when not this one's);
  // `recent` says "3 days ago" within the week
  const dayLabel = (time, { recent = false } = {}) => {
    if (!time) return '';
    const d = new Date(time * 1000);
    const now = new Date();
    const midnight = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const days = Math.round((midnight(now) - midnight(d)) / 864e5);
    if (days <= 0) return t('Today');
    if (days === 1) return t('Yesterday');
    if (recent && days < 7) return t.n(days, '{n} day ago', '{n} days ago');
    return (d.getFullYear() === now.getFullYear() ? DAY : DAY_YEAR).format(d);
  };

  // A size in binary units. Steam's dialogs: a decimal from KB, two from GB (localised); `short`:
  // one decimal under 100, none for bytes. '' for no size.
  const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  const bytes = (value, { short = false } = {}) => {
    let n = Number(value);
    if (!Number.isFinite(n) || n < 0) return '';
    let unit = 0;
    for (; n >= 1024 && unit < BYTE_UNITS.length - 1; unit++) n /= 1024;
    if (short) return `${!unit || n >= 100 ? Math.round(n) : n.toFixed(1)} ${BYTE_UNITS[unit]}`;
    const digits = unit >= 3 ? 2 : unit ? 1 : 0;
    return `${n.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits })} ${BYTE_UNITS[unit]}`;
  };

  // A size or count Steam reports: a number 0 or more, else null
  const amount = (value) => {
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };

  // part of whole as a CSS width, kept within 0–100%
  const percent = (part, whole) => `${Math.min(100, Math.max(0, (part / whole) * 100)).toFixed(3)}%`;

  // A name's initials, as Steam draws a group or friend without a picture: each word's first
  // letter or digit, so a symbol ("● Squad") never stands for a name
  const initials = (name) =>
    String(name || '')
      .trim()
      .split(/\s+/)
      .map((word) => [...word].find((ch) => /[\p{L}\p{N}]/u.test(ch)))
      .filter(Boolean)
      .slice(0, 2)
      .join('')
      .toUpperCase() || '#';

  const esc = (value) => String(value == null ? '' : value).replace(/[&<>\x22\x27]/g, (ch) => HTML_ENTITIES[ch]);

  // A DLC's name without its game's ("Assassin's Creed Mirage - Jinn Pack" → "Jinn Pack"), for a
  // place that shows the game already; the name whole when it doesn't start with the game's
  const MARK_OR = '[™®©]?';
  const dlcName = (title, game) => {
    const words = String(game || '').replace(/[™®©]/g, '').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return title;
    const char = (c) => (/[\x27’]/.test(c) ? "['’]" : c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) + MARK_OR;
    const lead = new RegExp(`^\\s*${words.map((w) => [...w].map(char).join('')).join('\\s+')}(?=[\\s\\-–—:]|$)\\s*[-–—:]*\\s*`, 'i');
    const rest = title.replace(lead, '');
    return rest && rest !== title ? rest : title;
  };

  // Motion held still: the system's reduced motion or the theme's Motion setting
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => reducedMotion.matches || SE.settings?.get('motion') === 'reduced';

  Object.assign(SE, { el, setText, icons, ago, day: dayLabel, bytes, amount, percent, initials, esc, still, dlcName, t });
})();
