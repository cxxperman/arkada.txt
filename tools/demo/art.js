// Art for the invented games (tools/demo/data.js), drawn here as SVG: a sky, a light, layered shapes
// and, on capsules and covers, the game's name. No real game's art or logo.
//   demoArt.hero(g)     1920 × 620, the game page's banner and the Home stage's art
//   demoArt.wide(g)     460 × 215, Steam's wide capsule, with the name
//   demoArt.cover(g)    600 × 900, the portrait cover, with the name
//   demoArt.logo(g)     the name as a logo, on clear
// Each returns a data: URL for an <img>.
'use strict';
(() => {
  const rnd = (seed) => {
    let s = seed * 9301 + 49297;
    return () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  };
  const hsl = (h, s, l, a = 1) => `hsl(${((h % 360) + 360) % 360} ${s}% ${l}% / ${a})`;
  const url = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  const font = "'Segoe UI Variable Display','Segoe UI',sans-serif";

  // A ridge line across w: points from y0 ± amp, `n` steps
  const ridge = (r, w, h, y0, amp, n, smooth) => {
    let d = `M0 ${h} L0 ${y0}`;
    let y = y0;
    for (let i = 1; i <= n; i++) {
      const x = (w * i) / n;
      y = Math.max(h * 0.15, Math.min(h, y0 + (r() - 0.5) * 2 * amp));
      if (smooth) d += ` Q${x - w / n / 2} ${y - amp * 0.6} ${x} ${y}`;
      else d += ` L${x} ${y}`;
    }
    return d + ` L${w} ${h} Z`;
  };

  // The scene, w × h, from the game's hue, kind and seed
  function scene(g, w, h) {
    const r = rnd(g.seed);
    const H = g.hue;
    const sky = `<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${hsl(H + 20, 55, 14)}"/><stop offset=".55" stop-color="${hsl(H, 60, 34)}"/><stop offset="1" stop-color="${hsl(H - 25, 70, 62)}"/></linearGradient>`;
    const glow = `<radialGradient id="g" cx=".72" cy=".42" r=".5"><stop offset="0" stop-color="${hsl(H - 40, 95, 80, 0.9)}"/><stop offset=".35" stop-color="${hsl(H - 30, 90, 65, 0.35)}"/><stop offset="1" stop-color="${hsl(H, 80, 50, 0)}"/></radialGradient>`;
    let body = `<rect width="${w}" height="${h}" fill="url(#s)"/><rect width="${w}" height="${h}" fill="url(#g)"/>`;
    // Stars in the upper sky
    for (let i = 0; i < 70; i++) body += `<circle cx="${(r() * w).toFixed(1)}" cy="${(r() * h * 0.45).toFixed(1)}" r="${(r() * 1.6 + 0.4).toFixed(2)}" fill="white" opacity="${(r() * 0.6 + 0.2).toFixed(2)}"/>`;
    // The light: a sun, a moon or a planet
    const cx = w * 0.72, cy = h * (g.kind === 'orbit' ? 0.4 : 0.46), R = Math.min(w, h) * (g.kind === 'orbit' ? 0.24 : 0.13);
    body += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="${hsl(H - 40, 90, 82)}"/>`;
    if (g.kind === 'orbit') {
      body += `<circle cx="${cx}" cy="${cy}" r="${R}" fill="${hsl(H + 10, 60, 40, 0.55)}"/>`;
      body += `<ellipse cx="${cx}" cy="${cy}" rx="${R * 1.9}" ry="${R * 0.38}" fill="none" stroke="${hsl(H - 40, 90, 85, 0.8)}" stroke-width="${R * 0.07}" transform="rotate(-14 ${cx} ${cy})"/>`;
      for (let i = 0; i < 3; i++) body += `<circle cx="${w * (0.12 + r() * 0.4)}" cy="${h * (0.2 + r() * 0.5)}" r="${R * (0.12 + r() * 0.2)}" fill="${hsl(H + 60 * i, 50, 70, 0.85)}"/>`;
    }
    // Layers, far to near
    const layers = 4;
    for (let i = 0; i < layers; i++) {
      const k = i / (layers - 1);
      const y0 = h * (0.5 + k * 0.32);
      const fill = hsl(H + 10 + k * 15, 45 - k * 15, 38 - k * 30);
      let d;
      if (g.kind === 'peaks') d = ridge(r, w, h, y0, h * (0.16 - k * 0.06), 9 + i * 4, false);
      else if (g.kind === 'waves') d = ridge(r, w, h, y0, h * 0.05, 10 + i * 3, true);
      else if (g.kind === 'dunes' || g.kind === 'hills') d = ridge(r, w, h, y0, h * 0.1, 4 + i * 2, true);
      else if (g.kind === 'city') {
        d = `M0 ${h}`;
        let x = 0;
        while (x < w) {
          const bw = w * (0.03 + r() * 0.05);
          const bh = h * (0.12 + r() * (0.3 - k * 0.15));
          d += ` L${x} ${y0 - bh} L${x + bw} ${y0 - bh}`;
          x += bw;
        }
        d += ` L${w} ${h} Z`;
      } else d = ridge(r, w, h, y0, h * 0.04, 6, true);
      body += `<path d="${d}" fill="${fill}"/>`;
      if (g.kind === 'city' && i === 1) {
        for (let j = 0; j < 60; j++) body += `<rect x="${(r() * w).toFixed(1)}" y="${(y0 - r() * h * 0.25).toFixed(1)}" width="${w * 0.004}" height="${w * 0.006}" fill="${hsl(H + 30, 95, 75, 0.8)}"/>`;
      }
    }
    // Haze over the horizon
    body += `<rect width="${w}" height="${h}" fill="url(#g)" opacity=".25"/>`;
    return { defs: sky + glow, body };
  }

  function svg(w, h, inner, defs = '') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs}</defs>${inner}</svg>`;
  }

  const title = (g, x, y, size, anchor = 'middle') =>
    `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="${font}" font-weight="800" font-size="${size}" letter-spacing="${size * 0.02}" fill="white" stroke="${hsl(g.hue + 20, 60, 12, 0.55)}" stroke-width="${size * 0.06}" paint-order="stroke">${g.name.replace(/&/g, '&amp;')}</text>`;

  const cache = new Map();
  const memo = (key, fn) => {
    if (!cache.has(key)) cache.set(key, fn());
    return cache.get(key);
  };

  window.demoArt = {
    hero: (g) => memo('h' + g.id, () => {
      const s = scene(g, 1920, 620);
      return url(svg(1920, 620, s.body, s.defs));
    }),
    wide: (g) => memo('w' + g.id, () => {
      const s = scene(g, 460, 215);
      return url(svg(460, 215, s.body + title(g, 230, 122, g.name.length > 12 ? 40 : 48), s.defs));
    }),
    cover: (g) => memo('c' + g.id, () => {
      const s = scene(g, 600, 900);
      return url(svg(600, 900, s.body + title(g, 300, 210, g.name.length > 12 ? 64 : 80), s.defs));
    }),
    logo: (g) => memo('l' + g.id, () => {
      const size = 120;
      const w = Math.round(g.name.length * size * 0.62 + 40);
      return url(svg(w, 170, title(g, w / 2, 130, size)));
    }),
  };
})();
