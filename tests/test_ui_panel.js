'use strict';
// 2026-12-06: three panel requests verified against the shipped ui.html only.
//  (A) Emergency tab: "Breaking news (RSS)" and "Keywords" are gone (ids, data-t, JS, EN/PT).
//  (B) No block has its own scrollbar: no overflow auto/scroll anywhere in the stylesheet.
//  (C) Meteo: two fixed place slots with a per-slot search and Place/When in one row.
//  (D) Meteo: the two place slots sit side by side in a two-column grid (stack on narrow).
//  (E) Fifth adjustment: hide the Shard's own scrollbar (Vetro iframe) but keep scrolling, align
//      the two weather place columns (always-rendered Clear button) and Provider/Interval labels.
var fs = require('fs'), path = require('path'), assert = require('assert');
var html = fs.readFileSync(path.join(__dirname, '..', 'ui.html'), 'utf8');
function absent(s, msg) { assert.ok(html.indexOf(s) < 0, msg + ' (still present: ' + s + ')'); }
function present(s, msg) { assert.ok(html.indexOf(s) >= 0, msg + ' (missing: ' + s + ')'); }

// (A) Emergency: RSS + keywords removed.
['id="civ-news"', 'id="civ-keywords"', 'data-t="civNews"', 'data-t="keywords"',
 'civNews:"', 'keywords:"', '$("civ-news")', '$("civ-keywords")'
].forEach(function (s) { absent(s, 'Emergency RSS/keywords removed'); });

// (B) No block has its own scrollbar: no overflow auto/scroll anywhere in the stylesheet.
var overflowBad = html.match(/overflow[^;{}]*(?:auto|scroll)/g) || [];
assert.deepStrictEqual(overflowBad, [], 'no overflow auto/scroll remains (found: ' + overflowBad.join(' | ') + ')');
// The tabs wrap instead of scrolling.
present('.tabs { display:flex; flex-wrap:wrap;', 'tabs wrap lines instead of scrolling');
absent('overflow:auto hidden', 'tabs overflow removed');
// The API and club tables wrap instead of scrolling sideways.
absent('.table-wrap { overflow-x:auto', 'API table horizontal scroll removed');
absent('.clubtblwrap { overflow-x:auto', 'club table horizontal scroll removed');
// The popups open inside the page (absolute, growing with content) instead of a fixed
// overlay with its own scrollbar; the darkened backdrop and close button are kept.
present('.popup { position:absolute;', 'popups open inside the page');
absent('overflow-y:auto', 'no vertical scroll on the popup overlay');

// (C) Meteo: two fixed place slots.
present('id="w-slots"', 'weather slots container present');
present('place1:"Place 1"', 'EN place 1 label');
present('place2:"Lugar 2"', 'PT place 2 label');
present('renderPlaces', 'places renderer present');
present('data-act="wslot-find"', 'per-slot search button present');
present('data-act="wslot-add"', 'per-slot add button present');
['id="w-place"', 'id="w-when"', 'id="place-search"', 'id="place-find"', 'id="place-add"',
 'data-t="addPlaceTitle"', 'data-t="addPlaceNote"', 'data-t="findPlace"', 'renderCustomPlaces'
].forEach(function (s) { absent(s, 'old single place / add-a-place UI removed'); });

// The "When not to notify" quiet window was removed: no selector, no translation, no handler.
['weatherQuiet:"', 'quiet_none:"', 'quiet_night:"', 'id="wp-quiet-',
 'wp-(place|when|quiet)-'
].forEach(function (s) { absent(s, 'per-place quiet window removed'); });

// (D) Meteo: the two place slots sit side by side in a two-column grid and stack on narrow.
present('#w-slots { display:grid; grid-template-columns:repeat(2,minmax(0,1fr))', 'two place slots side by side');
present('@media (max-width:620px) { #w-slots, .wslot-row { grid-template-columns:1fr; }', 'place slots stack on narrow screens');

// (E) Fifth adjustment (2026-12-06): hide the Shard's own scrollbar (Vetro fixed-height iframe)
//     but keep wheel/touch/keyboard scrolling; align the two weather place columns and the
//     Provider / Interval labels.
// 1. Scrollbar hidden visually on html, body and every container, without blocking scrolling.
present('html, body { scrollbar-width:none', 'html/body scrollbar hidden (Firefox)');
present('-ms-overflow-style:none', 'scrollbar hidden (old Edge/IE)');
present('::-webkit-scrollbar { width:0; height:0; display:none; }', 'scrollbar hidden (WebKit)');
assert.ok(!/html[^{]*\{[^}]*overflow\s*:\s*hidden/.test(html), 'html keeps scrolling (no overflow:hidden)');
assert.ok(!/body\s*\{[^}]*overflow\s*:\s*hidden/.test(html), 'body keeps scrolling (no overflow:hidden)');
// 2. The Clear button is always rendered in each place slot, disabled when the slot is empty, so
//    both headers have the same height and the two columns align line by line.
present("(slot ? '' : ' disabled')", 'clear button disabled when the slot is empty');
absent("(slot ? '<button", 'conditional clear button removed (always rendered now)');
// 3. Provider and Interval labels sit on the same line: both are a top label above the control.
present('<label class="f" for="w-interval" data-t="interval">', 'interval label on top, aligned with provider');
absent('<div class="dur"><label for="w-interval"', 'interval no longer inline label + range');

// (F) The default tab when the panel is opened is Settings (General), not Football.
// 1. The Settings tab button is the one marked active, in the tab order and announced as selected.
var setupBtn = html.match(/<button[^>]*id="tabbtn-setup"[^>]*>/);
assert.ok(setupBtn, 'Settings tab button present');
assert.ok(/class="on"/.test(setupBtn[0]), 'Settings is the default tab');
assert.ok(/aria-selected="true"/.test(setupBtn[0]), 'Settings announced as selected by default');
assert.ok(!/tabindex="-1"/.test(setupBtn[0]), 'Settings is in the tab order by default');
// 2. The Football button is no longer the active tab.
var sportBtn = html.match(/<button[^>]*id="tabbtn-sport"[^>]*>/);
assert.ok(sportBtn, 'Football tab button present');
assert.ok(!/class="on"/.test(sportBtn[0]), 'Football is not the default tab');
assert.ok(/aria-selected="false"/.test(sportBtn[0]), 'Football announced as unselected by default');
assert.ok(/tabindex="-1"/.test(sportBtn[0]), 'Football is out of the tab order by default');
// 3. The Settings pane is the visible one (class "tab on", no hidden attribute).
var setupPane = html.match(/<div[^>]*id="tab-setup"[^>]*>/);
assert.ok(setupPane, 'Settings pane present');
assert.ok(/class="tab on"/.test(setupPane[0]), 'Settings pane shown by default');
assert.ok(!/\shidden/.test(setupPane[0]), 'Settings pane not hidden by default');
// 4. The Football pane starts hidden.
var sportPane = html.match(/<div[^>]*id="tab-sport"[^>]*>/);
assert.ok(sportPane, 'Football pane present');
assert.ok(!/class="tab on"/.test(sportPane[0]), 'Football pane not shown by default');
assert.ok(/\shidden/.test(sportPane[0]), 'Football pane hidden by default');
// 5. No stored last tab: the panel keeps no localStorage/sessionStorage memory to restore on entry.
assert.ok(!/localStorage|sessionStorage/.test(html), 'no last-tab memory restored on entry');

// (G) Status line (2026-12-07): the title (icon + word + ":") and the text beside it sit on the
//     same centre line, and the ":" is glued to the word (the flex gap used to push it away).
// 1. The pair row (title + message) centres its items vertically instead of aligning on the
//    baseline: the inline-flex title took its baseline from the SVG's bottom edge and rode higher.
var pairpart = html.match(/\.paircard \.pairpart \{[^}]*\}/);
assert.ok(pairpart, '.pairpart rule present');
assert.ok(/align-items:center/.test(pairpart[0]), '.pairpart centres the title and the text on one line');
assert.ok(!/align-items:baseline/.test(pairpart[0]), '.pairpart no longer aligns on the baseline');
// 2. The title itself has no flex gap (a gap is also inserted before the CSS ":").
var ptitle = html.match(/\.paircard \.pairtitle \{[^}]*text-transform:uppercase[^}]*\}/);
assert.ok(ptitle, '.pairtitle rule present');
assert.ok(!/(?:^|[\s;])gap:/.test(ptitle[0]), '.pairtitle has no flex gap');
assert.ok(/display:inline-flex/.test(ptitle[0]) && /align-items:center/.test(ptitle[0]),
  '.pairtitle keeps the icon and the word centred');
// 3. The icon keeps its own spacing before the word, so ":" is glued to the word.
var ptic = html.match(/\.paircard \.pairtitle \.ptic \{[^}]*\}/);
assert.ok(ptic && /margin-right:5px/.test(ptic[0]), 'icon keeps its 5px spacing before the word');
// 4. The ":" is a CSS ::after with no surrounding space.
var pafter = html.match(/\.paircard \.pairtitle::after \{[^}]*\}/);
assert.ok(pafter, '.pairtitle ":" rule present');
var colon = (pafter[0].match(/content:"([^"]*)"/) || [])[1];
assert.strictEqual(colon, ':', 'the CSS ":" carries no leading/trailing space');
// 5. The labels carry no trailing space either (the space would show before the CSS ":").
['checkCard:"Fila"', 'lastMsg:"Emitido"', 'checkCard:"Queue"', 'lastMsg:"Casted"'
].forEach(function (s) { present(s, 'label without a trailing space'); });
['checkCard:"Fila "', 'lastMsg:"Emitido "', 'checkCard:"Queue "', 'lastMsg:"Casted "'
].forEach(function (s) { absent(s, 'no space before the ":"'); });

console.log('ALL GOOD');
