'use strict';
// 0.5.57, point 2: history/state is written to ctx.config only when its content changed.
// The baseline's own `at` is refreshed on every poll by analyse(); an unchanged match must not
// count as a change, and neither must a mere key-order difference.
var https = require('https'), http = require('http');
var realNow = Date.now, offset = 0, stage = 0, sets = [], sent = [];
Date.now = function () { return realNow() + offset; };
function emitter() {
  var h = {};
  return { on: function (e, f) { (h[e] = h[e] || []).push(f); return this; }, emit: function (e, a) { (h[e] || []).forEach(function (f) { f(a); }); },
    setEncoding: function () {}, resume: function () {}, destroy: function () {}, statusCode: 200 };
}
function respond(cb, code, text) {
  var r = emitter(); r.statusCode = code;
  setImmediate(function () { r.emit('data', text); r.emit('end'); });
  cb(r); return r;
}
function serve(opt, cb) {
  if (/site\.api\.espn\.com/.test(opt.host)) {
    // Answer the summary synchronously so analyse() runs before pollSport's persistHistory().
    if (/summary/.test(opt.path)) {
      var r = emitter(); r.statusCode = 200; cb(r);
      r.emit('data', JSON.stringify({ keyEvents: [] })); r.emit('end');
      return r;
    }
    return respond(cb, 200, JSON.stringify({ events: [{
      id: 'e1', date: new Date().toISOString(),
      status: { displayClock: "55'", type: { state: 'in', description: 'Second Half' } },
      competitions: [{ competitors: [
        { homeAway: 'home', team: { id: '2250', displayName: 'Sporting CP', shortDisplayName: 'Sporting' }, score: String(stage ? 1 : 0) },
        { homeAway: 'away', team: { id: '2251', displayName: 'Porto', shortDisplayName: 'Porto' }, score: '0' }
      ], details: [] }]
    }] }));
  }
  if (/notification-center/.test(opt.path)) {
    return respond(cb, 200, JSON.stringify({ enums: { sound: ['chime', 'soft', 'reward', 'alert'], mode: ['banner', 'full'] } }));
  }
  return respond(cb, 500, '');
}
// Synchronous mock: analyse() finishes before pollSport's persistHistory(), so each poll has one write.
https.get = http.get = function (opt, cb) { return serve(opt, cb); };
http.request = function (opt, cb) {
  var rq = emitter(), body = '';
  rq.write = function (d) { body += d; };
  rq.end = function () { sent.push(JSON.parse(body)); if (cb) { cb(emitter()); } };
  return rq;
};

var factory = require('../index.js');
var configStore = {
  modules: { sport: true, weather: false, news: false }, lang: 'en',
  football: { provider: 'espn', clubs: [{ id: '2250', name: 'Sporting CP', league: 'por.1', comps: ['por.1'] }],
    alerts: { goal: true, against: true, card: true, sub: true, varNo: true, start: true, half: true, end: true },
    goalSeconds: 30, otherSeconds: 10, nextGame: { enabled: false, minutes: 30 } },
  others: { picks: [] }
};
function make() {
  return factory({ config: { get: function () { return configStore; },
    set: function (s) { sets.push(JSON.parse(JSON.stringify(s))); configStore = s; } } });
}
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
var afterReplies = require('./after_replies');
function wait(ms) { return afterReplies(ms || 200); }
function assert(ok, msg) { if (!ok) { throw new Error('FAILED: ' + msg); } console.log('ok - ' + msg); }

(async function () {
  var shard = make(); shard.start(); await wait(150);
  await post(shard, 'poll', { module: 'sport' }); await wait(700);
  assert(sets.length === 1 && configStore.history && configStore.history.last, 'the first poll writes the baseline once');
  var firstAt = configStore.history.at;
  assert(firstAt > 0, 'history has a timestamp');

  // Same match, one minute later: analyse() refreshed the baseline's `at`, but nothing changed.
  offset += 61000;
  await post(shard, 'poll', { module: 'sport' }); await wait(700);
  assert(sets.length === 1, 'an unchanged poll does not write ctx.config again');
  assert(configStore.history.at === firstAt, 'the history timestamp is unchanged too');

  // A new score really is new content: it must be saved.
  stage = 1; offset += 61000;
  await post(shard, 'poll', { module: 'sport' }); await wait(700);
  assert(sets.length === 2, 'a changed baseline is written');
  assert(configStore.history.at > firstAt, 'the history timestamp is refreshed only on a change');

  // Stopping with no new content must not write a third time.
  shard.stop(); await wait(100);
  assert(sets.length === 2, 'stop() does not rewrite identical history');

  Date.now = realNow;
  console.log('ALL GOOD');
  process.exit(0);
})().catch(function (e) { console.log(e.stack); Date.now = realNow; process.exit(1); });
