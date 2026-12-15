/*
 * The theme's words in Steam's language, client and web: window.__seI18n, before any feature
 * runs (client/loader.js lists it first in its runtime; core/core.js on the web, whose site
 * loader starts once `ready` resolves). Steam's own words stay Steam's: only the theme's go
 * through here.
 *
 *   t('Play now'), t('{name} is online', { name }): the English text is the key; a word
 *   missing from the language's file stays English. One English word with two meanings takes a
 *   context, which English never shows: t('Free [placement]').
 *   t.n(count, '{n} game', '{n} games', vars): a plural, in the language's own forms ({n} is
 *   the count unless vars sets it).
 *   CSS: `content: var(--se-t-<slug>, "English")`, the language's text set on :root.
 *
 * The language is Steam's: on the web its Steam_Language cookie; in the client the browser's
 * language (Steam starts its web helper in its own), corrected once Steam answers
 * GetCurrentLanguage (kept in localStorage se-lang for the next start: Spanish and Latin
 * American Spanish share a browser language). Its words are in locales/<language>.js
 * (dev/i18n.py builds them), one call to add().
 */
(() => {
  if (window.__seI18n) return;

  // Steam's language names and their browser languages
  const LANGS = {
    arabic: 'ar', bulgarian: 'bg', schinese: 'zh-CN', tchinese: 'zh-TW', czech: 'cs', danish: 'da',
    dutch: 'nl', english: 'en', finnish: 'fi', french: 'fr', german: 'de', greek: 'el',
    hungarian: 'hu', indonesian: 'id', italian: 'it', japanese: 'ja', koreana: 'ko', norwegian: 'no',
    polish: 'pl', portuguese: 'pt-PT', brazilian: 'pt-BR', romanian: 'ro', russian: 'ru',
    spanish: 'es', latam: 'es-419', swedish: 'sv', thai: 'th', turkish: 'tr', ukrainian: 'uk',
    vietnamese: 'vi',
  };
  const fromBrowser = (tag) => {
    const [base, region = ''] = String(tag || 'en').split(/[-_]/);
    const lower = base.toLowerCase();
    const upper = region.toUpperCase();
    if (lower === 'zh') return ['TW', 'HK', 'MO'].includes(upper) ? 'tchinese' : 'schinese';
    if (lower === 'pt') return upper === 'PT' ? 'portuguese' : 'brazilian';
    if (lower === 'es') return !upper || upper === 'ES' ? 'spanish' : 'latam';
    if (lower === 'nb' || lower === 'nn') return 'norwegian';
    return Object.keys(LANGS).find((name) => LANGS[name] === lower) || 'english';
  };

  const STORE_KEY = 'se-lang';
  const kept = () => {
    try {
      return JSON.parse(localStorage.getItem(STORE_KEY));
    } catch {
      return null; // storage unreadable or never written: the browser's language stands
    }
  };
  const cookieLang = () => /(?:^|;\s*)Steam_Language=([a-z]+)/.exec(document.cookie)?.[1];
  const steamHost = /(?:^|\.)(?:steampowered|steamcommunity)\.com$/.test(location.hostname);
  const pick = () => {
    const web = steamHost && cookieLang();
    if (web && LANGS[web]) return web;
    const saved = kept();
    if (saved?.browser === navigator.language && LANGS[saved.lang]) return saved.lang;
    return fromBrowser(navigator.language);
  };
  const lang = pick();
  const locale = LANGS[lang];

  const words = Object.create(null);
  let rules = null;
  const fill = (text, vars) => (vars ? text.replace(/\{(\w+)\}/g, (all, key) => (key in vars ? String(vars[key]) : all)) : text);

  const bare = (text) => text.replace(/ \[[^\]]+\]$/, ''); // the English without its context
  const t = (text, vars) => {
    const said = words[text];
    // A key that is also a plural elsewhere holds its forms: take the general one
    return fill(typeof said === 'string' ? said : said?.other ?? bare(text), vars);
  };
  t.n = (count, one, other, vars) => {
    const forms = words[one];
    const all = { n: count, ...vars };
    if (forms && typeof forms === 'object') {
      rules ??= new Intl.PluralRules(locale);
      return fill(forms[rules.select(count)] ?? forms.other ?? bare(one), all);
    }
    return fill(bare(count === 1 ? one : other), all);
  };

  // CSS strings, quoted for a custom property's value
  const cssString = (text) => `"${String(text).replace(/[\\\x22]/g, '\\$&').replace(/\n/g, '\\a ')}"`;
  const add = (dictionary, css) => {
    Object.assign(words, dictionary);
    const lines = Object.entries(css || {}).map(([slug, text]) => `--se-t-${slug}:${cssString(text)};`);
    if (!lines.length) return;
    const style = document.createElement('style');
    style.id = 'se-i18n';
    style.textContent = `:root{${lines.join('')}}`;
    (document.head ?? document.documentElement).append(style);
  };

  // The language's file, from beside this script with its build tag; nothing for English
  const self = document.currentScript?.src;
  const ready =
    lang === 'english' || !self
      ? Promise.resolve()
      : new Promise((done) => {
          const script = document.createElement('script');
          const url = new URL(`../locales/${lang}.js`, self);
          url.search = new URL(self).search;
          script.src = url.href;
          script.async = false; // ahead of every feature script added after this one runs
          script.addEventListener('load', done, { once: true });
          script.addEventListener('error', done, { once: true });
          (document.head ?? document.documentElement).append(script);
        });

  // Steam's answer, kept for the next start when the browser's language guessed wrong
  if (!steamHost) {
    // Called inside the promise, so a call Steam refuses is caught, not thrown out of this script
    new Promise((ask) => ask(window.SteamClient?.Settings?.GetCurrentLanguage?.()))
      .then((steam) => {
        const saved = kept();
        if (!LANGS[steam] || (saved?.lang === steam && saved.browser === navigator.language)) return;
        localStorage.setItem(STORE_KEY, JSON.stringify({ browser: navigator.language, lang: steam }));
      })
      .catch(() => { /* no SteamClient here or storage refused: the browser's language stands */ });
  }

  window.__seI18n = { t, lang, locale, ready, add };
})();
