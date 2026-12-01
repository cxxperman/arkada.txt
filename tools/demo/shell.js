// The invented Steam window around a scene: title bar, the game list, the bottom bar (demo.css).
// The scene's page goes in .demo-page, written in the scene's HTML.
//   <div class="demo-window SteamUIPopupWindow" data-shell="<game id selected or 'home'>">…</div>
'use strict';
(() => {
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const ctl = (d) => `<span class="demo-ctl"><svg viewBox="0 0 10 10"><path d="${d}"/></svg></span>`;

  function build(win) {
    const on = win.dataset.shell;
    const games = window.DEMO_GAMES;
    const row = (g) =>
      `<div class="demo-row" data-app="${g.id}"${g.id === on ? ' data-on' : ''}${g.recent ? ' data-run' : ''}><img src="${window.demoArt.cover(g)}" alt="">${esc(g.name)}</div>`;
    const title =
      '<div class="demo-title"><span class="demo-logo"><i></i><i></i><i></i><i></i></span><span class="demo-word">Arkada</span>' +
      ['Магазин', 'Библиотека', 'Сообщество', 'Профиль'].map((t, i) => `<span class="demo-tab"${i === 1 ? ' data-on' : ''}>${t}</span>`).join('') +
      '<span class="demo-spacer"></span>' +
      ctl('M0 5.5h10') + ctl('M.5 .5h9v9h-9z') + ctl('M0 0l10 10M10 0L0 10') +
      '</div>';
    const pane =
      '<div class="demo-pane">' +
      `<div class="demo-home demo-row"${on === 'home' ? ' data-on' : ''}>Главная</div>` +
      '<div class="demo-search">Поиск</div>' +
      '<div class="demo-group">Избранное (3)</div>' +
      games.slice(0, 3).map(row).join('') +
      `<div class="demo-group">Все игры (${games.length})</div>` +
      games.slice(3).map(row).join('') +
      '</div>';
    const page = win.querySelector('.demo-page');
    const body = document.createElement('div');
    body.className = 'demo-body';
    body.innerHTML = pane;
    body.append(page);
    win.innerHTML = title;
    win.append(body);
    win.insertAdjacentHTML('beforeend', '<div class="demo-foot"><span>Загрузки: <b>всё скачано</b></span><span>Друзья и чат</span></div>');
  }

  document.querySelectorAll('[data-shell]').forEach(build);

  // The pointer: demo.cursor(x, y) moves it there (a transition the clock drives)
  const cur = document.createElement('div');
  cur.className = 'demo-cursor';
  cur.innerHTML = '<svg viewBox="0 0 18 24" width="18" height="24"><path d="M1 1v19l5-5 3.5 7.5 3-1.4L9 13.6h7z" fill="white" stroke="black" stroke-width="1.2" stroke-linejoin="round"/></svg>';
  cur.hidden = true;
  document.body.append(cur);
  window.demoCursor = (x, y, show = true) => {
    cur.hidden = !show;
    cur.style.translate = `${x}px ${y}px`;
  };
  window.demoCursorJump = (x, y) => {
    cur.style.transition = 'none';
    window.demoCursor(x, y);
    void cur.offsetWidth;
    cur.style.transition = '';
  };
})();
