'use strict';
// News (Shard B) panel, checked against news/ui.html only.
//  - The panel has five tabs (Settings / News / Weather / Emergency / System) and opens on Settings.
//  - News, Weather and Emergency are kept; Football (clubs, picker) is gone.
//  - No block has its own scrollbar; the Fila/Emitido line stays aligned with the icons.
var fs = require('fs'), path = require('path'), assert = require('assert');
var html = fs.readFileSync(path.join(__dirname, '..', 'ui.html'), 'utf8');
function absent(s, msg) { assert.ok(html.indexOf(s) < 0, msg + ' (still present: ' + s + ')'); }
function present(s, msg) { assert.ok(html.indexOf(s) >= 0, msg + ' (missing: ' + s + ')'); }

// (A) The five News tabs remain; the Football tab is gone.
present('id="tabbtn-setup"', 'Settings tab button present');
present('id="tabbtn-news"', 'News tab button present');
present('id="tabbtn-weather"', 'Weather tab button present');
present('id="tabbtn-civ"', 'Emergency tab button present');
present('id="tabbtn-tech"', 'System tab button present');
['id="tabbtn-sport"', 'data-t="tabFootball"', 'data-t="tabSport"', 'id="tab-sport"'
].forEach(function (s) { absent(s, 'football tab removed'); });
present('data-t="tabNews"', 'News tab label kept');
present('data-t="tabWeather"', 'Weather tab label kept');
present('data-t="tabCiv"', 'Emergency tab label kept');

// (B) News / Weather / Emergency content is kept.
present('data-t="sources"', 'News sources card present');
present('id="feeds"', 'feeds container present');
present('renderFeeds', 'feeds renderer present');
present('data-t="forecastCard"', 'Forecast card present');
present('id="w-slots"', 'weather place slots present');
present('renderPlaces', 'places renderer present');
present('data-t="civSources"', 'civil protection sources present');
present('id="civ-list"', 'active warnings list present');
present('data-t="newsTextSize"', 'news headline text-size selector present');

// (C) Football is gone (markup + renderers + routes).
['id="clubs"', 'id="club-pop"', 'id="sport-pop"', 'id="f-provider"', 'id="apikey"',
 'id="savekey"', 'id="checkkey"', 'data-t="clubs"', 'data-t="goalLayout"', 'data-t="provider"',
 'renderClubs', 'compsFor', 'chooseTeam', 'openClubPop', 'api("teams"', 'api("keycheck"'
].forEach(function (s) { absent(s, 'football removed from News'); });

// (D) No block has its own scrollbar: no overflow auto/scroll anywhere in the stylesheet.
var overflowBad = html.match(/overflow[^;{}]*(?:auto|scroll)/g) || [];
assert.deepStrictEqual(overflowBad, [], 'no overflow auto/scroll remains (found: ' + overflowBad.join(' | ') + ')');
present('.tabs { display:flex; flex-wrap:wrap;', 'tabs wrap lines instead of scrolling');
present('html, body { scrollbar-width:none', 'html/body scrollbar hidden (Firefox)');
present('::-webkit-scrollbar { width:0; height:0; display:none; }', 'scrollbar hidden (WebKit)');
assert.ok(!/html[^{]*\{[^}]*overflow\s*:\s*hidden/.test(html), 'html keeps scrolling (no overflow:hidden)');

// (E) Default tab is Settings.
var setupBtn = html.match(/<button[^>]*id="tabbtn-setup"[^>]*>/);
assert.ok(setupBtn, 'Settings tab button present');
assert.ok(/class="on"/.test(setupBtn[0]), 'Settings is the default tab');
assert.ok(/aria-selected="true"/.test(setupBtn[0]), 'Settings announced as selected by default');
assert.ok(!/tabindex="-1"/.test(setupBtn[0]), 'Settings is in the tab order by default');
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

// (G) Meteo: two fixed place slots, searched per slot, side by side.
present('data-act="wslot-find"', 'per-slot search button present');
present('data-act="wslot-add"', 'per-slot add button present');
present('#w-slots { display:grid; grid-template-columns:repeat(2,minmax(0,1fr))', 'two place slots side by side');
['id="w-place"', 'id="w-when"', 'id="place-search"', 'id="place-find"', 'id="place-add"',
 'data-t="addPlaceTitle"', 'renderCustomPlaces'
].forEach(function (s) { absent(s, 'old single place / add-a-place UI removed'); });

console.log('ALL GOOD');
