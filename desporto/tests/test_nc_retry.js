'use strict';
// 0.5.57, point 1: a 429 / network error / 5xx puts the notification back into the internal banner
// queue (the one that limits 4/min and 1 s gap), not into a private retry timer. At most 3 attempts,
// Retry-After is honoured, a ttl is never outlived, and stop() cancels what is waiting.
// Point 5: the test's config object is called `configStore`, not `store`, and retries never write it.
var https = require('https'), http = require('http');
var sent = [], answers = [];
function emitter() {
  var h = {};
  return { on: function (e, f) { (h[e] = h[e] || []).push(f); return this; }, emit: function (e, a) { (h[e] || []).forEach(function (f) { f(a); }); },
    setEncoding: function () {}, resume: function () {}, destroy: function () {}, statusCode: 200 };
}
https.get = http.get = function (opt, cb) { var r = emitter(); r.statusCode = 500; cb(r); setImmediate(function () { r.emit('end'); }); return emitter(); };
http.request = function (opt, cb) {
  var rq = emitter(), text = '';
  rq.write = function (t) { text += t; };
  rq.end = function () {
    sent.push(JSON.parse(text));
    var a = answers.shift() || { code: 200, body: { ok: true, status: 'queued' } }, r = emitter();
    r.statusCode = a.code; cb(r);
    setImmediate(function () { r.emit('data', JSON.stringify(a.body)); r.emit('end'); });
  };
  return rq;
};

// Only the queue's timers are advanced by hand; setImmediate stays real so the mocked replies run.
var realNow = Date.now, realClear = clearTimeout, now = 1000000, timers = [], seq = 0;
Date.now = function () { return now; };
global.setTimeout = function (f, ms) { var t = { f: f, at: now + (ms || 0), off: false, id: seq++ }; timers.push(t); return t; };
global.clearTimeout = function (t) { if (t && t.f) { t.off = true; return; } realClear(t); };
function advance(ms) {
  now += ms;
  var guard = 0;
  while (guard++ < 100) {
    var due = [], left = [], i;
    for (i = 0; i < timers.length; i++) {
      if (!timers[i].off && timers[i].at <= now) { due.push(timers[i]); } else { left.push(timers[i]); }
    }
    timers = left;
    if (!due.length) { break; }
    due.sort(function (a, b) { return a.at - b.at || a.id - b.id; });
    for (i = 0; i < due.length; i++) { if (!due[i].off) { due[i].off = true; due[i].f(); } }
  }
}
function pause() {
  advance(50);
  return new Promise(function (resolve) {
    var left = 60;
    (function turn() { if (left-- > 0) { setImmediate(turn); } else { resolve(); } })();
  });
}

var factory = require('../index.js');
var configStore = { modules: { sport: false, weather: false, news: false }, civ: { enabled: false }, lang: 'en' };
function make() { return factory({ config: { get: function () { return configStore; }, set: function (s) { configStore = s; } } }); }
function route(shard, sub, method, body) {
  return new Promise(function (resolve) {
    var res = { writeHead: function () {}, end: function (p) { resolve(p ? JSON.parse(p) : null); } };
    var req = { method: method || 'GET', on: function (e, f) {
      if (e === 'data') { this._d = f; }
      if (e === 'end') { var self = this; setImmediate(function () { self._d(JSON.stringify(body || {})); f(); }); }
    }, destroy: function () {} };
    shard.route(req, res, sub);
  });
}
function test(shard) { return route(shard, 'test', 'POST', { kind: 'goal' }); }
function assert(ok, msg) { if (!ok) { throw new Error('FAILED: ' + msg); } console.log('ok - ' + msg); }

(async function () {
  // A 429 goes into the queue with the hub's Retry-After, not into a private timer.
  var s1 = make(); s1.start();
  answers = [{ code: 429, body: { error: 'queue full', retryAfter: 28 } }];
  await test(s1); await pause();
  var st = await route(s1, 'state');
  assert(sent.length === 1 && sent[0].category === 'goal', 'a 429 sends once and every notice keeps a category');
  assert(st.notify && st.notify.queued === 1, 'a refused notice is back in the internal banner queue');
  advance(27000); await pause();
  assert(sent.length === 1, 'the retry waits for Retry-After');
  advance(2000); await pause();
  assert(sent.length === 2 && JSON.stringify(sent[1]) === JSON.stringify(sent[0]),
    'the queued retry is the same notice, sent after Retry-After');
  s1.stop();
  // The first stop writes an empty history once; after that the config store must stay untouched.
  var cfgBefore = JSON.stringify(configStore);

  // A 5xx waits the usual 30 s, again through the queue.
  var s2 = make(); s2.start(); sent = [];
  answers = [{ code: 500, body: {} }];
  await test(s2); await pause();
  advance(29000); await pause();
  assert(sent.length === 1, 'a 5xx does not retry early');
  advance(2000); await pause();
  assert(sent.length === 2, 'a 5xx is retried from the queue');
  s2.stop();

  // A 400 is final.
  var s3 = make(); s3.start(); sent = [];
  answers = [{ code: 400, body: { error: 'message is required' } }];
  await test(s3); await pause();
  advance(31000); await pause();
  assert(sent.length === 1, 'a 400 is never retried');
  s3.stop();

  // At most three attempts (the first one plus two retries).
  var s4 = make(); s4.start(); sent = [];
  answers = [{ code: 500, body: {} }, { code: 500, body: {} }, { code: 500, body: {} }];
  await test(s4); await pause();
  advance(31000); await pause();
  assert(sent.length === 2, 'second attempt after the first 5xx');
  advance(31000); await pause();
  assert(sent.length === 3, 'third attempt after the second 5xx');
  advance(31000); await pause();
  assert(sent.length === 3, 'there is no fourth attempt');
  s4.stop();

  // A retry is never sent after the ttl of the original notification.
  var s5 = make(); s5.start(); sent = [];
  answers = [{ code: 500, body: {} }];
  await test(s5); await pause();
  advance(3600001); await pause();
  assert(sent.length === 1, 'an expired ttl is never retried');
  s5.stop();

  // stop() empties the queue, so nothing is delivered afterwards.
  var s6 = make(); s6.start(); sent = [];
  answers = [{ code: 429, body: { retryAfter: 28 } }];
  await test(s6); await pause();
  s6.stop();
  advance(40000); await pause();
  assert(sent.length === 1, 'stop() cancels a queued retry');

  assert(JSON.stringify(configStore) === cfgBefore, 'notify retries never write the clean config store (no `store` constant)');
  console.log('ALL GOOD');
  Date.now = realNow;
  process.exit(0);
})().catch(function (e) { console.log(e.message); Date.now = realNow; process.exit(1); });
