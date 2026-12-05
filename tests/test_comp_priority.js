'use strict';
// Regression: a club in two competitions. The first competition lists only a LATER match; the
// second has the match that is live right now. The live match must be the one followed.
var https = require('https'), http = require('http');
function emitter() {
  var h = {};
  return {
    on: function (e, f) { (h[e] = h[e] || []).push(f); return this; },
    emit: function (e, a) { (h[e] || []).forEach(function (f) { f(a); }); },
    setEncoding: function () {}, resume: function () {}, destroy: function () {}, statusCode: 200
  };
}
function respond(cb, code, text) {
  var r = emitter();
  r.statusCode = code;
  setImmediate(function () { r.emit('data', text); r.emit('end'); });
  cb(r);
  return r;
}
function ev(id, state, desc, awayId, awayName, date) {
  return { events: [{ id: id, date: date, status: { displayClock: "30'", type: { state: state, description: desc } }, competitions: [{ competitors: [
    { homeAway: 'home', team: { id: 1929, displayName: 'Benfica', shortDisplayName: 'Benfica' }, score: '0' },
    { homeAway: 'away', team: { id: awayId, displayName: awayName, shortDisplayName: awayName }, score: '0' }
  ], details: [] }] }] };
}
var later = new Date(Date.now() + 5 * 86400000).toISOString(), now = new Date().toISOString();
https.get = function (opt, cb) {
  setImmediate(function () {
    if (/espn/.test(opt.host)) {
      if (/summary/.test(opt.path)) { return void respond(cb, 200, JSON.stringify({ keyEvents: [] })); }
      if (/uefa\.europa\/scoreboard$/.test(opt.path)) { return void respond(cb, 200, JSON.stringify(ev('later', 'pre', 'Scheduled', 9999, 'OFI Crete', later))); }
      if (/por\.1\/scoreboard$/.test(opt.path)) { return void respond(cb, 200, JSON.stringify(ev('live', 'in', 'First Half', 4321, 'Nacional', now))); }
      return void respond(cb, 200, JSON.stringify({ events: [] }));
    }
    respond(cb, 500, '');
  });
  return emitter();
};
http.get = function (opt, cb) { return respond(cb, 500, ''); };
http.request = function (opt, cb) { var rq = emitter(); rq.write = function () {}; rq.end = function () { if (cb) { cb(emitter()); } }; return rq; };

var factory = require('../index.js');
var store = {};
var shard = factory({ config: { get: function () { return store; }, set: function (s) { store = s; } } });
function post(sub, body) {
  return new Promise(function (resolve) {
    var res = { writeHead: function () {}, end: function () { resolve(); } };
    var req = { method: 'POST', on: function (e, f) {
      if (e === 'data') { this._d = f; }
      if (e === 'end') { var self = this; setImmediate(function () { self._d(JSON.stringify(body)); f(); }); }
    }, destroy: function () {} };
    shard.route(req, res, sub);
  });
}
function getState() {
  return new Promise(function (resolve) {
    var res = { writeHead: function () {}, end: function (b) { resolve(JSON.parse(b)); } };
    shard.route({ method: 'GET', url: '/plugins/match-alerts/api/state', on: function () {} }, res, 'state');
  });
}
var afterReplies = require('./after_replies');
function assert(ok, msg) { if (!ok) { throw new Error('FAILED: ' + msg); } console.log('ok - ' + msg); }

(async function () {
  store = {
    modules: { sport: true, weather: false, news: false }, lang: 'pt',
    football: { provider: 'espn', clubs: [{ id: '1929', name: 'Benfica', league: 'por.1', comps: ['uefa.europa', 'por.1'] }],
      nextGame: { enabled: false, minutes: 30 } },
    civ: { enabled: false }
  };
  shard.start();
  await afterReplies(80);
  await post('poll', { module: 'sport' });
  await afterReplies(3500);
  var st = await getState(), line = (st.status.sport.line || '') + ' / ' + JSON.stringify(st.watches);
  assert(/Nacional/.test(line) && !/OFI/.test(line), 'the live match is followed, not the later one: ' + line);
  shard.stop();
  console.log('\nALL GOOD');
})().catch(function (e) { console.error('FAIL', e.stack || e); process.exit(1); });
