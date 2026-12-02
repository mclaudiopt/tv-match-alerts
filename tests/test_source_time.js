'use strict';
// `sourceTime`: only to a hub that lists the feature, only with a time the source gave, never in a test.
var https = require('https'), http = require('http');
var sent = [], features = ['sourceTime'], withTimes = true;
var realNow = Date.now, offset = 0;
Date.now = function () { return realNow() + offset; };
var STARTED = realNow();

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
function two(n) { return (n < 10 ? '0' : '') + n; }
var today = new Date(), PT_DAY = two(today.getDate()) + '.' + two(today.getMonth() + 1) + '.' + today.getFullYear();
var ISO_DAY = today.getFullYear() + '-' + two(today.getMonth() + 1) + '-' + two(today.getDate());
var PUB = new Date(Math.floor(STARTED / 1000) * 1000 - 600000);
var KICK = new Date(Math.floor(STARTED / 60000) * 60000 - 120000).toISOString().replace(':00.000Z', 'Z');
var GOAL = new Date(Math.floor(STARTED / 1000) * 1000 - 30000).toISOString().replace('.000Z', 'Z');

var newsRound = 0, civRound = 0, sportStep = 0, ipmaUpdate = '2026-11-29T10:31:04';
function rss(title) {
  return '<rss><channel><item><title>' + title + '</title><link>http://n/' + encodeURIComponent(title) + '</link>' +
    '<pubDate>' + PUB.toUTCString() + '</pubDate></item></channel></rss>';
}
function board(state) {
  return { events: [{ id: 'e1', date: KICK, status: { displayClock: '', type: { state: state, description: state === 'in' ? 'First Half' : 'Scheduled' } },
    competitions: [{ competitors: [
      { homeAway: 'home', team: { id: 2250, displayName: 'Sporting CP', shortDisplayName: 'Sporting' }, score: '0' },
      { homeAway: 'away', team: { id: 3624, displayName: 'Manchester United', shortDisplayName: 'Man Utd' }, score: '0' }
    ], details: [] }] }] };
}
function serve(opt, cb) {
  var path = String(opt.path || '');
  if (opt.host === '127.0.0.1') { return respond(cb, 200, JSON.stringify({ enums: { sound: ['soft'] }, features: features })); }
  if (/espn/.test(opt.host)) {
    if (/summary/.test(path)) {
      var goal = { type: { text: 'Goal' }, team: { id: 2250 }, clock: { displayValue: "2'" }, participants: [{ athlete: { displayName: 'Rui' } }] };
      if (withTimes) { goal.wallclock = GOAL; }
      return respond(cb, 200, JSON.stringify({ keyEvents: sportStep > 1 ? [goal] : [] }));
    }
    if (!/soccer\/por\.1\/scoreboard$/.test(path)) { return respond(cb, 200, JSON.stringify({ events: [] })); }
    return respond(cb, 200, JSON.stringify(board(sportStep++ ? 'in' : 'pre')));
  }
  if (/open-meteo/.test(opt.host)) {
    var cur = { temperature_2m: 12, weather_code: 3 };
    if (withTimes) { cur.time = '2026-11-29T15:30'; }
    return respond(cb, 200, JSON.stringify({ utc_offset_seconds: 3600, current: cur,
      daily: { temperature_2m_max: [18, 19], temperature_2m_min: [11, 10], precipitation_probability_max: [10, 20], weather_code: [3, 3] } }));
  }
  if (/api\.ipma\.pt/.test(opt.host)) {
    if (/warnings/.test(path)) { return respond(cb, 200, '[]'); }
    if (/distrits/.test(path)) { return respond(cb, 200, JSON.stringify({ data: [{ local: 'Leiria', globalIdLocal: 1, latitude: '39.7', longitude: '-8.8' }] })); }
    if (/weather-type/.test(path)) { return respond(cb, 200, JSON.stringify({ data: [] })); }
    return respond(cb, 200, JSON.stringify({ dataUpdate: ipmaUpdate, data: [{ tMax: '18', tMin: '10', precipitaProb: '10' }] }));
  }
  if (/prociv/.test(opt.host)) {
    return respond(cb, 200, civRound ? '<div class="box-avisos">Ativo<div class="fs-14">' + PT_DAY +
      "</div><p class=h3-style>Aviso de hoje</p>window.location.href='/a/'</div>" : '');
  }
  if (/noticiasaominuto/.test(opt.host)) { return respond(cb, 200, civRound ? rss('INEM reforça meios') : '<rss></rss>'); }
  var title = 'Notícia ' + newsRound;
  respond(cb, 200, withTimes ? rss(title) : '<rss><channel><item><title>' + title + '</title></item></channel></rss>');
}
https.get = function (opt, cb) { setImmediate(function () { serve(opt, cb); }); return emitter(); };
http.get = function (opt, cb) { setImmediate(function () { serve(opt, cb); }); return emitter(); };
http.request = function (opt, cb) {
  var rq = emitter(), body = '';
  rq.write = function (d) { body += d; };
  rq.end = function () { sent.push(JSON.parse(body)); if (cb) { cb(emitter()); } };
  return rq;
};

var factory = require('../index.js');
function copy(o) { return JSON.parse(JSON.stringify(o)); }
function make(over) {
  var store = { lang: 'pt', modules: { sport: false, weather: false, news: false }, civ: { enabled: false } };
  Object.keys(over).forEach(function (k) { store[k] = copy(over[k]); });
  return factory({ config: { get: function () { return copy(store); }, set: function (s) { store = copy(s); } } });
}
function call(shard, sub, body) {
  return new Promise(function (resolve) {
    var res = { writeHead: function () {}, end: function () { resolve(); } };
    var req = { method: 'POST', on: function (e, f) {
      if (e === 'data') { this._d = f; }
      if (e === 'end') { var self = this; setImmediate(function () { if (self._d) { self._d(JSON.stringify(body)); } f(); }); }
    }, destroy: function () {} };
    shard.route(req, res, sub);
  });
}
var afterReplies = require('./after_replies');
function wait(ms) { return afterReplies(ms || 150); }
function assert(ok, msg) { if (!ok) { throw new Error('FAILED: ' + msg + ' :: ' + JSON.stringify(sent)); } console.log('ok - ' + msg); }
async function poll(shard, name, ms) { offset += 70000; await call(shard, 'poll', { module: name }); await wait(ms); }
async function test(shard, kind) { sent = []; await call(shard, 'test', { kind: kind }); await wait(1500); }   // the Shard spaces banners by 1 s
function none() { return sent.length > 0 && sent.every(function (n) { return !('sourceTime' in n); }); }

var NEWS = { modules: { sport: false, weather: false, news: true }, news: { feeds: ['rtp'], interval: 30, count: 1 } };
function weather(provider) {
  return { modules: { sport: false, weather: true, news: false }, weather: { provider: provider, when: 'always', place: 'leiria', interval: 60 } };
}
var SPORT = { modules: { sport: true, weather: false, news: false },
  football: { provider: 'espn', clubs: [{ id: '2250', name: 'Sporting CP', league: 'por.1' }], nextGame: { enabled: false, minutes: 30 } } };
var CIV = { civ: { enabled: true, district: 'LRA', levels: { yellow: false, orange: true, red: true }, anepc: true, news: true, keywords: 'INEM', interval: 10 } };

async function news() {
  var shard = make(NEWS); shard.start(); await wait();
  newsRound++; await poll(shard, 'news');             // baseline
  sent = []; newsRound++; await poll(shard, 'news');
  var got = sent.slice(0);
  await test(shard, 'news');
  var tested = none();
  shard.stop();
  return { got: got, tested: tested };
}
async function one(over, name) {
  var shard = make(over); shard.start(); await wait(); sent = [];
  await poll(shard, name);
  var got = sent.slice(0);
  await test(shard, name);
  var tested = none();
  shard.stop();
  return { got: got, tested: tested };
}
async function sport() {
  sportStep = 0;
  var shard = make(SPORT); shard.start(); await wait();
  await poll(shard, 'sport', 400); sent = [];
  await poll(shard, 'sport', 2500);
  var got = sent.slice(0);
  await test(shard, 'start');
  var tested = none();
  shard.stop();
  return { got: got, tested: tested };
}
// A civil headline now lives in the message (the title is only the source), so look at both.
function find(list, re) { return list.filter(function (n) { return re.test(n.title + ' | ' + n.message); })[0] || {}; }

(async function () {
  var r = await news();
  assert(r.got.length === 1 && r.got[0].sourceTime === PUB.getTime(), 'a headline carries its publication date in milliseconds');
  assert(r.tested, 'the news test sends no sourceTime');

  r = await one(weather('open-meteo'), 'weather');
  assert(r.got.length === 1 && r.got[0].sourceTime === Date.UTC(2026, 10, 29, 14, 30), 'the weather carries the reading time');
  assert(r.tested, 'the weather test sends no sourceTime');

  r = await one(weather('ipma'), 'weather');
  assert(r.got.length === 1 && r.got[0].sourceTime === '2026-11-29', 'an IPMA issue time without a zone goes as a date');
  ipmaUpdate = '2026-11-29T10:31:04Z';
  r = await one(weather('ipma'), 'weather');
  assert(r.got.length === 1 && r.got[0].sourceTime === Date.UTC(2026, 10, 29, 10, 31, 4), 'an issue time with a zone goes in milliseconds');

  r = await sport();
  assert(find(r.got, /Começou/).sourceTime === Date.parse(KICK), 'the kick-off alert carries the kick-off');
  assert(find(r.got, /GOLO/i).sourceTime === Date.parse(GOAL), 'a goal carries the time of the event');
  assert(r.tested, 'the sport test sends no sourceTime');

  var shard = make(CIV); shard.start(); await wait();
  await poll(shard, 'civ', 400);                      // baseline
  civRound = 1; sent = [];
  await poll(shard, 'civ', 2500);
  assert(find(sent, /Aviso de hoje/).sourceTime === ISO_DAY, 'an ANEPC notice carries its date');
  assert(find(sent, /INEM/).sourceTime === PUB.getTime(), 'a civil headline carries its publication date');
  await test(shard, 'civ');
  assert(none(), 'the civil protection test sends no sourceTime');
  shard.stop();

  withTimes = false;
  r = await sport();
  assert(find(r.got, /GOLO/i).title && !('sourceTime' in find(r.got, /GOLO/i)), 'a goal without an event time has no field');
  r = await one(weather('open-meteo'), 'weather');
  assert(r.got.length === 1 && !('sourceTime' in r.got[0]), 'a reading without a time has no field');
  ipmaUpdate = '';
  r = await one(weather('ipma'), 'weather');
  assert(r.got.length === 1 && !('sourceTime' in r.got[0]), 'a forecast without an issue time has no field');

  withTimes = true; features = ['image2'];
  r = await news();
  assert(r.got.length === 1 && !('sourceTime' in r.got[0]), 'a hub without the feature gets no sourceTime (news)');
  r = await sport();
  assert(r.got.length === 2 && r.got.every(function (n) { return !('sourceTime' in n); }), 'a hub without the feature gets no sourceTime (match)');
  console.log('\nALL GOOD');
  process.exit(0);
})().catch(function (e) { console.error('FAIL', e.stack || e); process.exit(1); });
