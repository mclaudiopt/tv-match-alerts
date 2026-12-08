'use strict';
// Desporto (Shard A): the News/Weather/Emergency side is removed, with no orphaned JS or
// translations left behind (only football strings and the common set remain).
var fs = require('fs'), path = require('path'), assert = require('assert');
var html = fs.readFileSync(path.join(__dirname, '..', 'ui.html'), 'utf8');
function absent(s, msg) { assert.ok(html.indexOf(s) < 0, msg + ' (still present: ' + s + ')'); }
function present(s, msg) { assert.ok(html.indexOf(s) >= 0, msg + ' (missing: ' + s + ')'); }

// 1. No orphaned JS referencing the removed modules.
['$("m-weather")', '$("m-news")', '$("m-civ")', '$("civ-enabled")', '$("civ-list")',
 '$("civ-status")', '$("feeds")', '$("w-slots")', '$("w-provider")', '$("w-layout")',
 '$("news-pop")', '$("weather-pop")', '$("civ-pop")', '$("n-interval")', '$("w-interval")',
 'renderFeeds', 'renderPlaces', 'wslotFind', 'wslotAdd', 'placeObject', 'setSlotPlace',
 'newsAuto', 'closeNewsPop'
].forEach(function (s) { absent(s, 'orphaned news/weather/civ JS removed'); });

// 2. Orphaned EN translations removed (news/weather/civ strings).
['tabNews:"News"', 'tabWeather:"Weather"', 'weatherCard:"Weather"',
 'sources:"News sources"', 'sourcesNote:"Pick as many', 'forecastCard:"Forecast"',
 'civNow:"Active warnings"', 'civSources:"Sources and filters"', 'district:"District',
 'weatherProvider:"Provider"', 'wpTitle:"Advance warnings"', 'find:"Find"',
 'wxLayout:"Weather on the TV"', 'place1:"Place 1"', 'newsTextSize:"Headline text"'
].forEach(function (s) { absent(s, 'orphaned EN translation removed'); });

// 3. Orphaned PT translations removed (stored escaped in the ASCII source).
['tabNews:"Not\\u00EDcias"', 'tabWeather:"Meteo"', 'weatherCard:"Tempo"',
 'sources:"Fontes de not\\u00EDcias"', 'forecastCard:"Previs\\u00E3o"',
 'civNow:"Avisos ativos"', 'civSources:"Fontes e filtros"', 'district:"Distrito',
 'weatherProvider:"Fornecedor"', 'wpTitle:"Avisos antecipados"', 'find:"Procurar"',
 'wxLayout:"Meteo na TV"', 'newsTextSize:"Tamanho da manchete"'
].forEach(function (s) { absent(s, 'orphaned PT translation removed'); });

// 4. Football strings still present.
['clubs:"Clubs"', 'a_goal:"Goal"', 'league:"League"', 'tabFootball:"Football"',
 'sportSettings:"Football settings"', 'apikey:"API-Football key'
].forEach(function (s) { present(s, 'football translation kept'); });

// 5. The System tab still documents /api/poll and /api/clearlog.
present('data-t="techApi"', 'API and examples kept');
present('id="api-help"', 'API help block kept');
present('POST /api/poll', '/api/poll route documented');
present('POST /api/clearlog', '/api/clearlog route documented');

console.log('ALL GOOD');
