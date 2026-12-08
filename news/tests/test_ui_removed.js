'use strict';
// News (Shard B): the Football side is removed, with no orphaned JS or translations left
// behind (only news/weather/civ strings and the common set remain).
var fs = require('fs'), path = require('path'), assert = require('assert');
var html = fs.readFileSync(path.join(__dirname, '..', 'ui.html'), 'utf8');
function absent(s, msg) { assert.ok(html.indexOf(s) < 0, msg + ' (still present: ' + s + ')'); }
function present(s, msg) { assert.ok(html.indexOf(s) >= 0, msg + ' (missing: ' + s + ')'); }

// 1. No orphaned JS referencing the removed football module.
['$("m-sport")', '$("clubs")', '$("f-provider")', '$("f-mode")', '$("f-sound")',
 '$("f-goalsec")', '$("f-goal-layout")', '$("apikey")', '$("club-leagues")', '$("club-teams")',
 '$("club-search")', '$("club-pop")', '$("sport-pop")', '$("savekey")', '$("checkkey")',
 'renderClubs', 'compsFor', 'chooseTeam', 'openClubPop', 'closeClubPop', 'closeSportPop',
 'renderPickLeagues', 'loadPickTeams', 'CLUB_ALERTS'
].forEach(function (s) { absent(s, 'orphaned football JS removed'); });

// 2. Orphaned EN translations removed (football strings).
['clubs:"Clubs"', 'league:"League"', 'team:"Team"', 'addClub:"Add club"', 'a_goal:"Goal"',
 'a_card:"Cards', 'a_start:"Kick-off"', 'goalLayout:"Goal layout"', 'goalBar:"Bar"',
 'apikey:"API-Football key', 'nextWarn:"Warn before kick-off"', 'provider:"Provider"',
 'compsTitle:"Competitions"', 'tabFootball:"Football"', 'sportSettings:"Football settings"',
 'sport:"Sport"', 'savekey:"Save key"', 'checkkey:"Check key"'
].forEach(function (s) { absent(s, 'orphaned EN football translation removed'); });

// 3. Orphaned PT translations removed (stored escaped in the ASCII source).
['clubs:"Clubes"', 'league:"Liga"', 'team:"Equipa"', 'addClub:"Adicionar clube"', 'a_goal:"Golo"',
 'a_start:"In\\u00EDcio do jogo"', 'goalLayout:"Layout de golo"', 'apikey:"Chave API-Football',
 'nextWarn:"Avisar antes do jogo"', 'compsTitle:"Competi\\u00E7\\u00F5es"',
 'tabFootball:"Futebol"', 'sportSettings:"Defini\\u00E7\\u00F5es do futebol"'
].forEach(function (s) { absent(s, 'orphaned PT football translation removed'); });

// 4. News / Weather / Emergency strings still present.
['sources:"News sources"', 'forecastCard:"Forecast"', 'civNow:"Active warnings"',
 'weatherProvider:"Provider"', 'newsTextSize:"Headline text"', 'tabCiv:"Emergency"'
].forEach(function (s) { present(s, 'news/weather/civ translation kept'); });

// 5. The System tab still documents /api/poll and /api/clearlog.
present('data-t="techApi"', 'API and examples kept');
present('id="api-help"', 'API help block kept');
present('POST /api/poll', '/api/poll route documented');
present('POST /api/clearlog', '/api/clearlog route documented');

console.log('ALL GOOD');
