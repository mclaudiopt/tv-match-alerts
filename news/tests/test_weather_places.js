'use strict';
// (C) Weather: two fixed place slots (Lugar 1 / Lugar 2, max 2). An old config with a single
// `place` and a `custom` list migrates: the selected place and the first custom become slots 1 and
// 2, the rest is dropped; the old global `when` applies to both. Each slot keeps its own `when`
// (when to notify).
var https = require('https'), http = require('http');
var sent = [];
var realNow = Date.now, offset = 0;
Date.now = function () { return realNow() + offset; };
function setHour(h) { var d = new Date(); d.setHours(h, 0, 0, 0); offset = d.getTime() - realNow(); }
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
  if (/api\.open-meteo\.com/.test(opt.host)) {
    return respond(cb, 200, JSON.stringify({
      current: { temperature_2m: '12', weather_code: 3 },
      daily: { temperature_2m_max: ['18', '21'], temperature_2m_min: ['10', '12'], precipitation_probability_max: ['20', '70'], weather_code: [3, 63] }
    }));
  }
  if (opt.host === '127.0.0.1') { return respond(cb, 200, JSON.stringify({ enums: { sound: ['soft'] } })); }
  respond(cb, 500, '');
}
https.get = function (opt, cb) { setImmediate(function () { serve(opt, cb); }); return emitter(); };
http.get = https.get;
http.request = function (opt, cb) {
  var rq = emitter(), body = '';
  rq.write = function (d) { body += d; };
  rq.end = function () { sent.push(JSON.parse(body)); if (cb) { cb(emitter()); } };
  return rq;
};
var factory = require('../index.js');
function shardWith(store) { return factory({ config: { get: function () { return store; }, set: function (s) { store = s; } } }); }
function state(shard) {
  return new Promise(function (resolve) {
    var res = { writeHead: function () {}, end: function (p) { resolve(JSON.parse(p)); } };
    shard.route({ method: 'GET' }, res, 'state');
  });
}
function post(shard, sub, body) {
  return new Promise(function (resolve) {
    var res = { writeHead: function () {}, end: function (p) { resolve(p ? JSON.parse(p) : null); } };
    var req = { method: 'POST', on: function (e, f) {
      if (e === 'data') { this._d = f; }
      if (e === 'end') { var self = this; setImmediate(function () { self._d(JSON.stringify(body)); f(); }); }
    }, destroy: function () {} };
    shard.route(req, res, sub);
  });
}
var afterReplies = require('./after_replies');
function wait(ms) { return afterReplies(ms || 150); }
function assert(ok, msg) { if (!ok) { throw new Error('FAILED: ' + msg); } console.log('ok - ' + msg); }
var customPlaces = [
  { id: 'c1001', name: 'Caldas da Rainha', lat: 39.40326, lon: -9.13839 },
  { id: 'c1002', name: 'Leiria', lat: 39.7436, lon: -8.807 },
  { id: 'c1003', name: 'Tomar', lat: 39.603, lon: -8.409 }
];

(async function () {
  // 1. Migration: selected place + first custom become slots 1 and 2, the rest is dropped.
  var store = { modules: { sport: false, weather: true, news: false }, lang: 'pt',
    weather: { place: 'lisbon', custom: customPlaces, when: 'morning', provider: 'openmeteo', interval: 60 } };
  var s = await state(shardWith(store));
  assert(s.config.weather.places.length === 2, 'two fixed place slots after migration (' + s.config.weather.places.length + ')');
  assert(s.config.weather.places[0].id === 'lisbon' && s.config.weather.places[0].when === 'morning',
    'slot 1 keeps the selected place and the old schedule');
  assert(s.config.weather.places[1].id === 'c1001' && s.config.weather.places[1].when === 'morning',
    'slot 2 takes the first custom place and the old schedule');
  assert(s.config.weather.place === 'lisbon' && s.config.weather.custom.length === 1,
    'backward-compatible place/custom views stay in sync');
  assert(s.config.maxWeather === 2, 'the panel knows the cap of two places');

  // 2. A new config carries `places` directly, with a per-place `when`.
  var store2 = { modules: { sport: false, weather: true, news: false }, lang: 'pt' };
  var shard2 = shardWith(store2);
  var r = await post(shard2, 'config', { weather: { places: [
    { id: 'lisbon', when: 'always' },
    { id: 'c1001', name: 'Caldas da Rainha', lat: 39.40326, lon: -9.13839, when: 'night' }
  ] } });
  assert(r && !r.error, 'saving two place slots is accepted');
  assert(r.config.weather.places[1].when === 'night', 'per-place when is saved');

  // 3. More than two places is rejected.
  var too = await post(shard2, 'config', { weather: { places: customPlaces } });
  assert(too && too.error, 'a third place is rejected');

  console.log('ALL GOOD');
  process.exit(0);
})().catch(function (e) { console.error(e.stack); process.exit(1); });
