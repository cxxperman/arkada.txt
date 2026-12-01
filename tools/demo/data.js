// The demo library: invented games only. No real titles, no logos, no account, no friends.
// Each game keeps one look everywhere (its art: tools/demo/art.js draws it from `hue`, `kind` and `seed`),
// the way every invented app in dock.txt keeps one tile colour (DemoLook.Tint).
'use strict';
window.DEMO_GAMES = [
  { id: 'lumen', name: 'Lumen Drift', by: 'Northlight Works', year: 2025, hue: 205, kind: 'peaks', seed: 7, hours: 128.4, recent: 6.2, last: 'Сегодня', ach: [41, 52], reviews: 94, now: '12,4 тыс.', size: '38,6 ГБ', hltb: [24, 41, 73], desc: 'Парусник на солнечном ветре, острова из света и пятнадцать маяков, которые нужно зажечь до рассвета.' },
  { id: 'paper', name: 'Paper Moons', by: 'Folded Sky', year: 2024, hue: 32, kind: 'dunes', seed: 3, hours: 46.1, recent: 0, last: 'Вчера', ach: [18, 30], reviews: 88, now: '3,1 тыс.', size: '9,2 ГБ', hltb: [11, 17, 29], desc: 'Бумажный город, где каждая луна — головоломка: сложите её правильно, и наступит ночь.' },
  { id: 'tide', name: 'Tidecaller', by: 'Harbor Nine', year: 2026, hue: 172, kind: 'waves', seed: 11, hours: 12.7, recent: 3.5, last: '2 дня назад', ach: [9, 40], reviews: 81, now: '860', size: '54,1 ГБ', hltb: [30, 48, 90], desc: 'Морская стратегия о приливах: ведите флот через шторма и договаривайтесь с китами.' },
  { id: 'signal', name: 'Signal Garden', by: 'Quiet Static', year: 2023, hue: 128, kind: 'orbit', seed: 5, hours: 63.0, recent: 0, last: 'На прошлой неделе', ach: [33, 33], reviews: 97, now: '1,7 тыс.', size: '4,8 ГБ', hltb: [8, 12, 20], desc: 'Выращивайте радиосады на орбите и слушайте, что отвечает космос.' },
  { id: 'iron', name: 'Ironvale', by: 'Anvil Hollow', year: 2025, hue: 12, kind: 'city', seed: 9, hours: 210.5, recent: 0, last: 'В прошлом месяце', ach: [60, 75], reviews: 76, now: '22 тыс.', size: '71,3 ГБ', hltb: [52, 90, 160], desc: 'Город на рельсах пересекает ржавую равнину. Стройте, торгуйте, не останавливайтесь.' },
  { id: 'kite', name: 'Kettle & Kite', by: 'Small Breeze', year: 2026, hue: 330, kind: 'hills', seed: 2, hours: 5.3, recent: 5.3, last: 'Сегодня', ach: [4, 24], reviews: 91, now: '540', size: '2,1 ГБ', hltb: [5, 8, 12], desc: 'Уютная история о чайной лавке на холме и воздушных змеях.' },
  { id: 'glass', name: 'Glasswing', by: 'Prism Hall', year: 2024, hue: 265, kind: 'peaks', seed: 13, hours: 31.9, recent: 0, last: '3 недели назад', ach: [12, 45], reviews: 85, now: '2,3 тыс.', size: '27,0 ГБ', hltb: [16, 25, 44], desc: 'Стеклянная бабочка в мире зеркал. Каждое отражение — путь.' },
  { id: 'bakery', name: 'Orbital Bakery', by: 'Crumb Station', year: 2025, hue: 48, kind: 'orbit', seed: 17, hours: 19.4, recent: 0, last: 'Месяц назад', ach: [21, 50], reviews: 89, now: '1,1 тыс.', size: '6,4 ГБ', hltb: [9, 15, 26], desc: 'Пекарня на космической станции: тесто в невесомости ведёт себя странно.' },
];
window.DEMO_COLLECTIONS = [
  { name: 'Вечером', count: 14, covers: ['kite', 'paper', 'signal'] },
  { name: 'Стратегии', count: 9, covers: ['iron', 'tide', 'bakery'] },
  { name: 'Пройти', count: 6, covers: ['glass', 'lumen', 'tide'] },
];
window.demoGame = (id) => window.DEMO_GAMES.find((g) => g.id === id);
