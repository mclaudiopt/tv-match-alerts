'use strict';
// 0.5.57, point 3: the match provider polls only the competitions saved for the followed clubs
// and the chosen other sports. It must never walk the whole COMPS list, the other competitions of
// a club's country, or a competition the user unticked.
var https = require('https'), http = require('http');
var paths = [], sent = [];
function emitter() {
  var h = {};
  return { on: function (e, f) { (h[e] = h[e] || []).push(f); return this; }, emit: function (e, a) { (h[e] || []).forEach(function (f) { f(a); }); },
    setEncoding: function () {}, resume: function () {}, destroy: function () {}, statusCode: 200 };
}
function respond(cb, code, text) {
  var r = emitter(); r.statusCode = code;
  cb(r); r.emit('data', text); r.emit('end');
  return r;
}
function serve(opt, cb) {
  if (/site\.api\.espn\.com/.test(opt.host)) {
    paths.push(String(opt.path || ''));
    return respond(cb, 200, JSON.stringify({ events: [] }));
  }
  if (/notification-center/.test(opt.path)) {
    return respond(cb, 200, JSON.stringify({ enums: { sound: ['chime', 'soft', 'reward', 'alert'], mode: ['banner', 'full'] } }));
  }
  return respond(cb, 500, '');
}
https.get = http.get = function (opt, cb) { return serve(opt, cb); };
http.request = function (opt, cb) {
  var rq = emitter(), body = '';
  rq.write = function (d) { body += d; };
  rq.end = function () { sent.push(JSON.parse(body)); if (cb) { cb(emitter()); } };
  return rq;
};

var factory = require('../index.js');
function base(clubs, picks) {
  return {
    modules: { sport: true, weather: false, news: false }, lang: 'en',
    football: { provider: 'espn', clubs: clubs,
      alerts: { goal: true, against: true, card: true, sub: true, varNo: true, penalty: true, penMiss: true, start: true, half: true, end: true },
      goalSeconds: 30, otherSeconds: 10, nextGame: { enabled: false, minutes: 30 } },
    others: { picks: picks || [] }
  };
}
var configStore = base([
  { id: '2250', name: 'Sporting CP', league: 'por.1', comps: ['por.1'] },
  { id: '1929', name: 'Benfica', league: 'eng.1', comps: [] }   // every competition unticked
], [{ sport: 'basketball', teamId: '13', name: 'Boston Celtics', league: 'basketball' }]);
function make() { return factory({ config: { get: function () { return configStore; }, set: function (s) { configStore = s; } } }); }
function post(shard, sub, body) {
  return new Promise(function (resolve) {
    var res = { writeHead: function () {}, end: function (p) { resolve(p ? JSON.parse(p) : null); } };
    var req = { method: 'POST', on: function (e, f) {
      if (e === 'data') { this._d = f; }
      if (e === 'end') { var self = this; setImmediate(function () { self._d(JSON.stringify(body || {})); f(); }); }
    }, destroy: function () {} };
    shard.route(req, res, sub);
  });
}
function scoreboards() {
  return paths.filter(function (p) { return /\/scoreboard/.test(p); })
    .map(function (p) { return p.replace(/^\/apis\/site\/v2\/sports\//, '').replace(/\/scoreboard.*$/, ''); });
}
var afterReplies = require('./after_replies');
function wait(ms) { return afterReplies(ms || 200); }
function assert(ok, msg) { if (!ok) { throw new Error('FAILED: ' + msg); } console.log('ok - ' + msg); }

(async function () {
  var s1 = make(); s1.start(); await wait(150);
  await post(s1, 'poll', { module: 'sport' }); await wait(500);
  var got = scoreboards();
  console.log('polled: ' + got.join(', '));
  assert(got.indexOf('soccer/por.1') >= 0, 'the competition ticked for the first club is polled');
  assert(got.indexOf('basketball/nba') >= 0, 'the chosen other sport is polled');
  assert(got.length === 2, 'exactly the two selected competitions are polled (' + got.length + ')');
  assert(got.indexOf('soccer/eng.1') < 0, 'the club with all competitions unticked adds no request');
  assert(got.indexOf('soccer/por.taca.portugal') < 0 && got.indexOf('soccer/uefa.champions') < 0,
    'the country and European competitions of a followed club are not added');
  assert(sent.length === 0, 'an empty scoreboard sends no banner');
  s1.stop();

  // An old config without `comps` keeps the previous behaviour: league, country cups and European competitions.
  configStore = base([{ id: '2250', name: 'Sporting CP', league: 'por.1' }], []);
  paths = [];
  var s2 = make(); s2.start(); await wait(150);
  await post(s2, 'poll', { module: 'sport' }); await wait(500);
  got = scoreboards();
  console.log('legacy polled: ' + got.join(', '));
  assert(got.indexOf('soccer/por.1') >= 0 && got.length > 1,
    'a legacy club without comps still polls its league plus the cups and European competitions');
  s2.stop();

  console.log('ALL GOOD');
  process.exit(0);
})().catch(function (e) { console.log(e.stack); process.exit(1); });
