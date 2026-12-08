'use strict';
// Regression for the one-time migration route POST /api/migrate. It seeds the new News Shard from
// the object the old combined Shard's GET /api/state returns ({config:{...}}) or from just that
// config. Rules under test:
//   - only news, weather, civ and lang are copied; football, sim, keys, history and the seen state
//     are ignored (no secret, no baseline is moved);
//   - a second run without force is refused with 409, accepted again with force:true;
//   - an invalid body answers 400;
//   - the call is idempotent (the same body leaves the same config).
var https = require('https'), http = require('http');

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
https.get = http.get = function (opt, cb) {
  if (opt.host === '127.0.0.1' && /notification-center/.test(opt.path)) {
    return respond(cb, 200, JSON.stringify({ enums: { sound: ['chime', 'soft', 'reward', 'success', 'alert', 'golo'], mode: ['banner', 'full', 'overlay', 'glass', 'panel'] } }));
  }
  return respond(cb, 200, '[]');
};
http.request = function (opt, cb) {
  var rq = emitter(), body = '';
  rq.write = function (d) { body += d; };
  rq.end = function () { if (cb) { cb(emitter()); } };
  return rq;
};

var factory = require('../index.js');
var configStore = {};
var shard = factory({ config: { get: function () { return configStore; }, set: function (s) { configStore = s; } } });

// What the old Shard's GET /api/state would return: the four choices plus everything the News Shard
// must ignore (football, sim, keys, history baselines, the civil/weather "seen" memory).
var state = {
  config: {
    version: '1.0.0',
    lang: 'pt',
    modules: { sport: true, weather: true, news: true },
    football: { provider: 'espn', clubs: [{ id: '2250', name: 'Sporting CP' }], goalLayout: 'bar' },
    keys: { apifootball: 'SECRET-KEY-MUST-NOT-MIGRATE' },
    sim: { clubs: [{ id: '2250', name: 'Sporting CP' }] },
    news: { feeds: ['rtp', 'observador'], interval: 10, seconds: 12, count: 3, sound: '', mode: '', volume: 100, textSize: 'large' },
    weather: {
      places: [
        { id: 'c2270437', name: 'Caldas da Rainha (Distrito de Leiria, Portugal)', lat: 39.40326, lon: -9.13839, when: 'always' },
        { id: 'porto', name: 'Porto', lat: 41.1579, lon: -8.6291, when: 'night' }
      ],
      provider: 'openmeteo', interval: 160, seconds: 9, sound: '', mode: 'glass', volume: 100,
      layout: 'square', show: { now: true, tomorrow: true, hours: true, days: true },
      proactive: { enabled: true, minutes: 120, rain: true, wind: true, heat: true, storm: false, rainPct: 60, windKmh: 50, heatC: 35, stormCode: 95 }
    },
    civ: { enabled: true, district: 'LRA', concelho: 'caldas da rainha', fires: true, alertapt: true, levels: { yellow: true, orange: true, red: true }, anepc: true, interval: 10, seconds: 3, sound: '', mode: '', volume: 100 },
    history: { newsSeen: { rtp: { seen: ['old headline'] } }, at: 1 },
    civMemory: { seen: { x: 1 }, base: { IPMA: true } },
    weatherNotified: { 'lisbon|rain|2026-12-01T10': true }
  }
};

function post(sub, payload) {
  return new Promise(function (resolve) {
    var bodyText = typeof payload === 'string' ? payload : JSON.stringify(payload);
    var res = { status: 0, writeHead: function (code) { this.status = code; }, end: function (p) { resolve({ status: this.status, body: p ? JSON.parse(p) : null }); } };
    var req = { method: 'POST', url: '/api/' + sub, on: function (e, f) {
      if (e === 'data') { this._d = f; }
      if (e === 'end') { var self = this; setImmediate(function () { self._d(bodyText); f(); }); }
    }, destroy: function () {} };
    shard.route(req, res, sub);
  });
}
function assert(ok, msg) { if (!ok) { throw new Error('FAILED: ' + msg); } console.log('ok - ' + msg); }
function has(list, v) { return list && list.indexOf(v) >= 0; }
function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

(async function () {
  // 1. The first migration copies the four keys and nothing else.
  var r = await post('migrate', state);
  assert(r.status === 200 && r.body && r.body.ok === true, 'first migrate answers 200 ok');
  assert(has(r.body.migrated, 'lang') && has(r.body.migrated, 'news') && has(r.body.migrated, 'weather') && has(r.body.migrated, 'civ'), 'migrated lists the the main keys');
  assert(r.body.migrated.length === 5 && has(r.body.migrated, 'modules'), 'migrated lists the five keys (with the news/weather switches)');
  assert(configStore.modules.news === true && configStore.modules.weather === true && configStore.modules.sport === undefined, 'news and weather switches migrated, sport ignored');
  assert(configStore.lang === 'pt', 'lang migrated');
  assert(same(configStore.news.feeds, ['rtp', 'observador']), 'news feeds migrated');
  assert(configStore.news.textSize === 'large' && configStore.news.interval === 10, 'news settings migrated');
  assert(configStore.weather.places.length === 2, 'both weather slots migrated');
  assert(configStore.weather.places[0].id === 'c2270437' && configStore.weather.places[0].lat === 39.40326, 'custom place migrated');
  assert(configStore.weather.places[1].id === 'porto' && configStore.weather.places[1].when === 'night', 'second slot and its schedule migrated');
  assert(configStore.weather.provider === 'openmeteo' && configStore.weather.layout === 'square', 'weather provider and layout migrated');
  assert(configStore.civ.district === 'LRA' && configStore.civ.enabled === true, 'civil-protection district and switch migrated');
  assert(configStore.migrated === true, 'the config is flagged as migrated');
  assert(configStore.football === undefined && configStore.sim === undefined, 'football and sim ignored');
  assert(configStore.keys === undefined && !JSON.stringify(configStore).match(/SECRET-KEY/), 'keys and secrets ignored');
  assert(configStore.history === undefined && configStore.civMemory === undefined && configStore.weatherNotified === undefined, 'seen state is not migrated');

  // 2. A second migration without force is refused.
  r = await post('migrate', state);
  assert(r.status === 409, 'second migrate without force answers 409');

  // 3. With force it is accepted and idempotent (the config does not change).
  var before = JSON.stringify({ lang: configStore.lang, news: configStore.news, weather: configStore.weather, civ: configStore.civ });
  var forced = JSON.parse(JSON.stringify(state));
  forced.force = true;
  r = await post('migrate', forced);
  assert(r.status === 200 && r.body.ok === true, 'migrate with force answers 200');
  assert(JSON.stringify({ lang: configStore.lang, news: configStore.news, weather: configStore.weather, civ: configStore.civ }) === before, 'migrate is idempotent (same config after force)');

  // 4. Invalid bodies answer 400.
  r = await post('migrate', '{not json');
  assert(r.status === 400, 'invalid JSON answers 400');
  r = await post('migrate', { force: true, news: { feeds: 'not-a-list' } });
  assert(r.status === 400, 'a bad news.feeds answers 400');
  r = await post('migrate', { force: true, config: 5 });
  assert(r.status === 400, 'a non-object config answers 400');
  r = await post('migrate', { force: true, civ: { district: 'NOPE' } });
  assert(r.status === 400, 'an unknown district answers 400');

  // 5. The plain-config form (no "config" wrapper) is accepted too.
  r = await post('migrate', { force: true, lang: 'en' });
  assert(r.status === 200 && same(r.body.migrated, ['lang']), 'plain config form migrates only the keys present');
  assert(configStore.lang === 'en', 'plain config form applied');

  console.log('ALL GOOD');
  process.exit(0);
})().catch(function (e) {
  console.error(e.stack || e.message);
  process.exit(1);
});
