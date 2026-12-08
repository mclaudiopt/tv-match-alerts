'use strict';
// Desporto (Shard A) panel, checked against desporto/ui.html only.
//  - The panel has three tabs (Settings / Football / System) and opens on Settings.
//  - Football (clubs, club picker, goal settings) is kept; Weather/News/Emergency are gone.
//  - No block has its own scrollbar; the Fila/Emitido line stays aligned with the icons.
var fs = require('fs'), path = require('path'), assert = require('assert');
var html = fs.readFileSync(path.join(__dirname, '..', 'ui.html'), 'utf8');
function absent(s, msg) { assert.ok(html.indexOf(s) < 0, msg + ' (still present: ' + s + ')'); }
function present(s, msg) { assert.ok(html.indexOf(s) >= 0, msg + ' (missing: ' + s + ')'); }

// (A) Only the three Desporto tabs remain.
present('id="tabbtn-setup"', 'Settings tab button present');
present('id="tabbtn-sport"', 'Football tab button present');
present('id="tabbtn-tech"', 'System tab button present');
['id="tabbtn-news"', 'id="tabbtn-weather"', 'id="tabbtn-civ"',
 'data-t="tabNews"', 'data-t="tabWeather"', 'data-t="tabCiv"'
].forEach(function (s) { absent(s, 'other-module tab removed'); });
present('data-t="tabFootball"', 'Football tab label kept');

// (B) Football content is kept.
present('data-t="clubs"', 'Clubs card present');
present('id="clubs"', 'clubs container present');
present('renderClubs', 'clubs renderer present');
present('id="club-pop"', 'club picker popup present');
present('id="sport-pop"', 'football settings popup present');
present('data-t="goalLayout"', 'goal layout selector present');

// (C) Weather / News / Emergency are gone (markup + renderers + routes).
['id="tab-news"', 'id="tab-weather"', 'id="tab-civ"',
 'id="w-slots"', 'id="feeds"', 'id="civ-list"',
 'id="news-pop"', 'id="weather-pop"', 'id="civ-pop"',
 'renderFeeds', 'renderPlaces', 'wslotFind', 'data-t="forecastCard"', 'data-t="sources"',
 'data-t="civSources"', 'data-t="weatherProvider"', 'data-t="district"', 'api("geocode"'
].forEach(function (s) { absent(s, 'news/weather/civ removed from Desporto'); });

// (D) No block has its own scrollbar: no overflow auto/scroll anywhere in the stylesheet.
var overflowBad = html.match(/overflow[^;{}]*(?:auto|scroll)/g) || [];
assert.deepStrictEqual(overflowBad, [], 'no overflow auto/scroll remains (found: ' + overflowBad.join(' | ') + ')');
present('.tabs { display:flex; flex-wrap:wrap;', 'tabs wrap lines instead of scrolling');
present('html, body { scrollbar-width:none', 'html/body scrollbar hidden (Firefox)');
present('::-webkit-scrollbar { width:0; height:0; display:none; }', 'scrollbar hidden (WebKit)');
assert.ok(!/html[^{]*\{[^}]*overflow\s*:\s*hidden/.test(html), 'html keeps scrolling (no overflow:hidden)');

// (E) Default tab is Settings, not Football.
var setupBtn = html.match(/<button[^>]*id="tabbtn-setup"[^>]*>/);
assert.ok(setupBtn, 'Settings tab button present');
assert.ok(/class="on"/.test(setupBtn[0]), 'Settings is the default tab');
assert.ok(/aria-selected="true"/.test(setupBtn[0]), 'Settings announced as selected by default');
assert.ok(!/tabindex="-1"/.test(setupBtn[0]), 'Settings is in the tab order by default');
var sportBtn = html.match(/<button[^>]*id="tabbtn-sport"[^>]*>/);
assert.ok(sportBtn, 'Football tab button present');
assert.ok(!/class="on"/.test(sportBtn[0]), 'Football is not the default tab');
assert.ok(/aria-selected="false"/.test(sportBtn[0]), 'Football announced as unselected by default');
assert.ok(!/localStorage|sessionStorage/.test(html), 'no last-tab memory restored on entry');

// (F) The Fila/Emitido title and text share one centred line, with ":" glued to the word.
var pairpart = html.match(/\.paircard \.pairpart \{[^}]*\}/);
assert.ok(pairpart && /align-items:center/.test(pairpart[0]), '.pairpart centres the title and text on one line');
var pafter = html.match(/\.paircard \.pairtitle::after \{[^}]*\}/);
assert.ok(pafter, '.pairtitle ":" rule present');
var colon = (pafter[0].match(/content:"([^"]*)"/) || [])[1];
assert.strictEqual(colon, ':', 'the CSS ":" carries no leading/trailing space');
['checkCard:"Fila"', 'lastMsg:"Emitido"', 'checkCard:"Queue"', 'lastMsg:"Casted"'
].forEach(function (s) { present(s, 'label without a trailing space'); });

console.log('ALL GOOD');
