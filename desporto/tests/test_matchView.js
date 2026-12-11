'use strict';
// matchView: pure, nothing is sent; the label and colour are the Shard's, the Notification Center knows nothing of them.
var assert = require('assert');
var matchView = require('../index.js').matchView;
var m = { home: { id: '2250', name: 'Sporting', score: 2 }, away: { id: '437', name: 'Porto', short: 'POR', score: 0, color: '#0055CC' }, competition: 'Liga Portugal', league: 'por.1', clock: '90:00' };
function logo(id) { return id ? 'https://a.espncdn.com/i/teamlogos/soccer/500/' + id + '.png' : ''; }
var g = matchView(m, 'goal', { minute: '47:12', side: 'home' }, logo);
assert.strictEqual(g.label, 'GOLO!'); assert.strictEqual(g.labelColor, '16a34a');
assert.strictEqual(g.center, '47:12', 'the minute of the event, not the match clock and not the time of day');
assert.strictEqual(g.left.short, 'SPO'); assert.strictEqual(g.right.short, 'POR');
assert.strictEqual(g.left.value, '2'); assert.strictEqual(g.right.color, '0055cc'); assert.strictEqual(g.left.color, '');
assert.strictEqual(g.highlight, 'left');
assert.strictEqual(g.left.logo, 'https://a.espncdn.com/i/teamlogos/soccer/500/2250.png');
assert.strictEqual(g.competition.logo, 'https://a.espncdn.com/i/leaguelogos/soccer/500/14.png');
assert.strictEqual(matchView(m, 'varNo', { side: 'away' }, logo).label, 'GOLO ANULADO', 'a disallowed goal is not a goal against');
assert.strictEqual(matchView(m, 'against', {}, logo).label, 'GOLO SOFRIDO');
assert.strictEqual(matchView(m, 'cardY', {}, logo).labelColor, 'f5c400');
assert.strictEqual(matchView(m, 'half', {}, logo).center, '90:00', 'without a minute it falls back to the match clock');
assert.strictEqual(matchView({ home: { name: 'A' }, away: { name: 'B' } }, 'nope').label, 'RESULTADO');
assert.strictEqual(matchView(m, 'goal', { league: 'xx.9' }, logo).competition.logo, '', 'unknown league: no emblem, nothing invented');
assert.strictEqual(matchView(m, 'goal', {}).left.logo, '', 'no emblem function: no address');

// Stats are passed through when available in m.stats
var m2 = { home: { id: '2250', name: 'Sporting', score: 2, shots: 8, fouls: 12, possession: '62%' }, away: { id: '437', name: 'Porto', short: 'POR', score: 0, color: '#0055CC', shots: 3, fouls: 15, possession: '38%' }, competition: 'Liga Portugal', league: 'por.1', clock: '90:00', stats: { home: { shots: 8, fouls: 12, possession: '62%' }, away: { shots: 3, fouls: 15, possession: '38%' } } };
var g2 = matchView(m2, 'goal', { minute: '47:12', side: 'home' }, logo);
assert.strictEqual(g2.left.shots, 8, 'home shots passed through');
assert.strictEqual(g2.left.fouls, 12, 'home fouls passed through');
assert.strictEqual(g2.left.possession, '62%', 'home possession passed through');
assert.strictEqual(g2.right.shots, 3, 'away shots passed through');
assert.strictEqual(g2.right.fouls, 15, 'away fouls passed through');
assert.strictEqual(g2.right.possession, '38%', 'away possession passed through');

// Without stats in match object, view stats are undefined
var g3 = matchView(m, 'goal', { minute: '47:12', side: 'home' }, logo);
assert.strictEqual(g3.left.shots, undefined, 'no stats in match -> undefined in view');
assert.strictEqual(g3.right.shots, undefined, 'no stats in match -> undefined in view');

assert.ok(!/padStart|=>|`/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'index.js'), 'utf8').split('function matchView')[1].split('module.exports')[0]), 'ES5 only');
console.log('ALL GOOD');
