'use strict';
// Regression (0.6.1+): saving the SAME config body twice must not schedule a weather/news/civ
// poll. A test button in the panel always calls save(true) first; if saving the unchanged body
// re-kicked the weather/news/civ modules, the weather scene would launch on top of whatever test
// the user pressed. This test drives the config route twice with one identical body and checks
// that the second save schedules no kick for weather (2000 ms), news (3000 ms) or civ (4000 ms).
//
// The kick delays come only from the config route (start() kicks use 3000/5000/8000/13000, so
// clearing the recorder after start() leaves 2000/3000/4000 unique to the save path). A final
// sanity step changes the weather place, the news feeds and the civ district and asserts the same
// recorder DOES see the three kicks, so the detection is not vacuous.
var https = require('https'), http = require('http');

var kickDelays = [];           // every delay passed to setTimeout (kick detection)
var realSetTimeout = global.setTimeout;
var realClearTimeout = global.clearTimeout;
global.setTimeout = function (f, ms) { kickDelays.push(ms || 0); return { f: f }; };
global.clearTimeout = function () {};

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
    return respond(cb, 200, JSON.stringify({ enums: { sound: ['chime', 'soft', 'reward', 'success', 'alert', 'rotation', 'open', 'poweron', 'golo'], mode: ['banner', 'full', 'overlay', 'glass', 'panel', 'both'] } }));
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
// A realistic, already-saved config: one custom weather place, two news feeds, civ on.
var configStore = {
  lang: 'pt',
  modules: { sport: true, weather: true, news: true },
  football: { provider: 'espn', clubs: [{ id: '2250', name: 'Sporting CP', league: 'por.1', comps: ['por.1', 'por.taca.portugal', 'uefa.champions'], alerts: { goal: true, card: false, sub: false, varNo: true, penalty: true, penMiss: true, start: true, half: true, end: true } }], alerts: { goal: true, card: true, sub: true, varNo: true, penalty: true, penMiss: true, start: true, half: true, end: true }, goalSeconds: 0, alertDelay: 0, goalLayout: 'bar', sound: '', mode: '', volume: 100, nextGame: { enabled: true, minutes: 30 } },
  weather: {
    places: [{ id: 'c2270437', name: 'Caldas da Rainha (Distrito de Leiria, Portugal)', lat: 39.40326, lon: -9.13839, when: 'always' }],
    provider: 'openmeteo', interval: 160, seconds: 9, sound: '', mode: 'glass', volume: 100,
    layout: 'square', show: { now: true, tomorrow: true, hours: true, days: true },
    proactive: { enabled: true, minutes: 120, rain: true, wind: true, heat: true, storm: false, rainPct: 60, windKmh: 50, heatC: 35, stormCode: 95 }
  },
  news: { feeds: ['rtp', 'observador'], interval: 10, seconds: 12, count: 3, sound: '', mode: '', volume: 100, textSize: 'large' },
  civ: { enabled: true, district: 'LRA', concelho: 'caldas da rainha', fires: true, alertapt: true, levels: { yellow: true, orange: true, red: true }, anepc: true, interval: 10, seconds: 3, sound: '', mode: '', volume: 100 }
};
var shard = factory({ config: { get: function () { return configStore; }, set: function (s) { configStore = s; } } });

// The exact body the panel sends back for the config above (body() in ui.html).
var body = {
  modules: { sport: true, weather: true, news: true },
  civ: { enabled: true, district: 'LRA', concelho: 'caldas da rainha', fires: true, alertapt: true, levels: { yellow: true, orange: true, red: true }, anepc: true, interval: 10, seconds: 3, sound: '', mode: '', volume: 100 },
  weather: {
    places: [{ id: 'c2270437', name: 'Caldas da Rainha (Distrito de Leiria, Portugal)', lat: 39.40326, lon: -9.13839, when: 'always' }],
    provider: 'openmeteo', layout: 'square',
    show: { now: true, tomorrow: true, hours: true, days: true },
    interval: 160, seconds: 9, sound: '', mode: 'glass', volume: 100,
    proactive: { enabled: true, minutes: 120, rain: true, wind: true, heat: true, storm: false, rainPct: 60, windKmh: 50, heatC: 35, stormCode: 95 }
  },
  news: { feeds: ['rtp', 'observador'], interval: 10, seconds: 12, count: 3, sound: '', mode: '', volume: 100, textSize: 'large' },
  football: { provider: 'espn', clubs: [{ id: '2250', name: 'Sporting CP', league: 'por.1', comps: ['por.1', 'por.taca.portugal', 'uefa.champions'], alerts: { goal: true, card: false, sub: false, varNo: true, penalty: true, penMiss: true, start: true, half: true, end: true } }], alerts: { goal: true, card: true, sub: true, varNo: true, penalty: true, penMiss: true, start: true, half: true, end: true }, goalSeconds: 0, alertDelay: 0, goalLayout: 'bar', sound: '', mode: '', volume: 100, nextGame: { enabled: true, minutes: 30 } }
};

function post(sub, b) {
  return new Promise(function (resolve) {
    var res = { writeHead: function () {}, end: function (p) { resolve(p ? JSON.parse(p) : null); } };
    var req = { method: 'POST', on: function (e, f) {
      if (e === 'data') { this._d = f; }
      if (e === 'end') { var self = this; setImmediate(function () { self._d(JSON.stringify(b)); f(); }); }
    }, destroy: function () {} };
    shard.route(req, res, sub);
  });
}
function wait(ms) { return new Promise(function (r) { realSetTimeout(r, ms); }); }
function assert(ok, msg) { if (!ok) { throw new Error('FAILED: ' + msg); } console.log('ok - ' + msg); }
function count(d) { return kickDelays.filter(function (x) { return x === d; }).length; }

(async function () {
  shard.start();
  await wait(50);            // let refreshApi (localJson) settle
  kickDelays.length = 0;     // discard the start() kicks (sport 3000, civ 5000, weather 8000, news 13000)

  await post('config', JSON.parse(JSON.stringify(body)));
  kickDelays.length = 0;     // first save is not under test (the config already matches the body)

  await post('config', JSON.parse(JSON.stringify(body)));
  assert(count(2000) === 0, 'second identical save schedules no weather kick (' + count(2000) + ')');
  assert(count(3000) === 0, 'second identical save schedules no news kick (' + count(3000) + ')');
  assert(count(4000) === 0, 'second identical save schedules no civ kick (' + count(4000) + ')');

  // Sanity: the recorder really sees kicks when the config actually changes.
  kickDelays.length = 0;
  var changed = JSON.parse(JSON.stringify(body));
  changed.weather.places[0] = { id: 'porto', name: 'Porto', lat: 41.1579, lon: -8.6291, when: 'always' };
  changed.news.feeds = ['rtp'];
  changed.civ.district = 'LSB';
  await post('config', changed);
  assert(count(2000) >= 1, 'a real weather change (place) kicks weather (' + count(2000) + ')');
  assert(count(3000) >= 1, 'a real news change (feeds) kicks news (' + count(3000) + ')');
  assert(count(4000) >= 1, 'a real civ change (district) kicks civ (' + count(4000) + ')');

  shard.stop();
  global.setTimeout = realSetTimeout;
  global.clearTimeout = realClearTimeout;
  console.log('ALL GOOD');
  process.exit(0);
})().catch(function (e) {
  global.setTimeout = realSetTimeout;
  global.clearTimeout = realClearTimeout;
  console.error(e.stack || e.message);
  process.exit(1);
});
