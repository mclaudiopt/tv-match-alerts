'use strict';
// 2026-12-06: the System tab was reduced to the "API and examples" block. Verified here against
// the shipped ui.html only: the "Right now" card (On the TV, next match, headline, "What changes
// on the TV" and the Details button), the "Recently sent" block (log + Refresh + Clear log), the
// "Check now" button and the Details drawer are gone, together with their ids, JS, CSS and EN/PT
// translations; "API and examples" stays and still documents /api/poll and /api/clearlog.
var fs = require('fs'), path = require('path'), assert = require('assert');
var html = fs.readFileSync(path.join(__dirname, '..', 'ui.html'), 'utf8');

function absent(s, msg) { assert.ok(html.indexOf(s) < 0, msg + ' (still present: ' + s + ')'); }
function present(s, msg) { assert.ok(html.indexOf(s) >= 0, msg + ' (missing: ' + s + ')'); }

// 1. "Right now" card is gone (ids and data-t attributes).
['id="sport-line"', 'id="sport-stat"', 'id="next-line"', 'id="news-line"',
 'data-t="now"', 'data-t="onTv"', 'data-t="previewHelp"', 'data-t="previewHelpTech"'
].forEach(function (s) { absent(s, 'Right now card element removed'); });

// 2. "Recently sent" block is gone.
['id="diag-log"', 'id="log-refresh"', 'id="clear-log"', 'data-t="logRecent"', 'data-t="refresh"'
].forEach(function (s) { absent(s, 'Recently sent block removed'); });

// 3. "Check now" button and "Details" drawer are gone.
['id="check"', 'id="drawer"', 'id="drawer-open"', 'id="drawer-close"', 'id="drawer-title"',
 'id="drawer-body"', 'data-t="drawerTitle"', 'data-t="check"'
].forEach(function (s) { absent(s, 'Check now / Details removed'); });

// 4. No orphaned JS that would throw on load (null element dereferences).
['$("sport-line")', '$("sport-stat")', '$("next-line")', '$("news-line")',
 '$("diag-log")', '$("log-refresh")', '$("clear-log")', '$("check")',
 '$("drawer")', '$("drawer-open")', '$("drawer-close")', '$("drawer-body")',
 'fillDrawer', 'openDrawer', 'closeDrawer', 'modeLabel', 'fmtWhen'
].forEach(function (s) { absent(s, 'orphaned JS reference removed'); });

// 5. Orphaned EN translations removed.
['now:"Right now"', 'onTv:"On the TV"', 'previewHelp:"What changes on the TV"',
 'previewHelpTech:"Status comes from the Shard', 'logRecent:"Recently sent"', 'refresh:"Refresh"',
 'clearLog:"Clear log"', 'confirmClear:"Click again: clear log"', 'diagLog:"Log"',
 'diagWatches:"Watched"', 'drawerTitle:"Details"', 'check:"Check now"',
 'nextMatch:"Next match"', 'noNext:"No upcoming match found."', 'queued:"queued"', 'none:"None"'
].forEach(function (s) { absent(s, 'orphaned EN translation removed'); });

// 6. Orphaned PT translations removed (stored escaped in the ASCII source).
['now:"Agora"', 'onTv:"Na TV"', 'previewHelp:"O que muda na TV"', 'logRecent:"Enviadas recentemente"',
 'refresh:"Atualizar"', 'clearLog:"Limpar registo"', 'confirmClear:"Clique outra vez: limpar registo"',
 'diagLog:"Registo"', 'diagWatches:"Acompanhados"', 'drawerTitle:"Detalhes"',
 'check:"Verificar agora"', 'nextMatch:"Pr\\u00F3ximo jogo"', 'noNext:"Sem jogo marcado."',
 'queued:"na fila"', 'none:"Nenhum"'
].forEach(function (s) { absent(s, 'orphaned PT translation removed'); });

// 7. Orphaned CSS removed.
['.preview-card', '.preview-kicker', '.drawer', '.systemcols', '.stage', 'details.help',
 '#diag-log div', '.live '
].forEach(function (s) { absent(s, 'orphaned CSS removed'); });

// 8. "API and examples" stays, and still documents /api/poll and /api/clearlog.
present('data-t="techApi"', 'API and examples kept');
present('id="api-help"', 'API help block kept');
present('POST /api/poll', '/api/poll route documented');
present('POST /api/clearlog', '/api/clearlog route documented');

console.log('ALL GOOD');
