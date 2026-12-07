'use strict';
// The panel's NEXT card shows when the next check runs and which provider/source it consults.
// The Shard exposes both in /api/state: `status.<module>.next` (already scheduled) and the new
// `status.<module>.source` (added here). Without this change the source is undefined.
var https = require('https'), http = require('http');
var sent = [];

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
function rss(items) {
  return '<?xml version="1.0"?><rss><channel>' + items.map(function (t) {
    return '<item><title>' + t + '</title><link>http://x/' + encodeURIComponent(t) + '</link><pubDate>' + new Date().toUTCString() + '</pubDate></item>';
  }).join('') + '</channel></rss>';
}
function serve(opt, cb) {
  if (/site\.api\.espn\.com/.test(opt.host)) {
    return respond(cb, 200, JSON.stringify({ events: [] }));
  }
  if (/api\.open-meteo\.com/.test(opt.host)) {
    return respond(cb, 200, JSON.stringify({
      current: { temperature_2m: '12', weather_code: 3 },
      daily: { temperature_2m_max: ['18', '21'], temperature_2m_min: ['10', '12'],
        precipitation_probability_max: ['20', '70'], weather_code: [3, 63] }
    }));
  }
  if (/api\.ipma\.pt/.test(opt.host)) {
    if (/distrits-islands/.test(opt.path)) {
      return respond(cb, 200, JSON.stringify({ data: [
        { idAreaAviso: 'LRA', globalIdLocal: 1100900, local: 'Leiria', latitude: '39.7473', longitude: '-8.8069' }
      ] }));
    }
    if (/weather-type-classe/.test(opt.path)) {
      return respond(cb, 200, JSON.stringify({ data: [
        { idWeatherType: 3, descWeatherTypePT: 'Nublado' }
      ] }));
    }
    if (/warnings_www/.test(opt.path)) {
      return respond(cb, 200, JSON.stringify([]));
    }
    if (/1100900/.test(opt.path)) {
      return respond(cb, 200, JSON.stringify({ data: [
        { forecastDate: '2026-11-24', tMax: '16', tMin: '10', precipitaProb: '30', idWeatherType: 3 }
      ] }));
    }
  }
  if (/prociv\.gov\.pt/.test(opt.host)) {
    return respond(cb, 200, '<html><body>sem avisos</body></html>');
  }
  if (/noticiasaominuto/.test(opt.host)) {
    return respond(cb, 200, rss([]));
  }
  if (/rtp\.pt/.test(opt.host)) {
    return respond(cb, 200, rss(['Uma noticia de teste']));
  }
  if (opt.host === '127.0.0.1' && /notification-center/.test(opt.path)) {
    return respond(cb, 200, JSON.stringify({ enums: { sound: ['chime', 'soft', 'reward', 'alert'] } }));
  }
  respond(cb, 500, '');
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
var store = {
  modules: { sport: true, weather: true, news: true }, lang: 'en',
  football: {
    provider: 'espn',
    clubs: [{ id: '2250', name: 'Sporting CP', league: 'por.1', comps: ['por.1'], news: false }],
    alerts: { goal: true, against: true, card: true, sub: true, varNo: true, start: true, half: true, end: true },
    goalSeconds: 10, otherSeconds: 10, sound: '', mode: '', volume: 0
  },
  civ: { enabled: true, district: 'LRA', levels: { yellow: false, orange: true, red: true },
    anepc: true, news: true, keywords: 'teste', interval: 10, seconds: 20, sound: '', mode: '', volume: 0 },
  weather: { place: 'lisbon', custom: [], provider: 'openmeteo', when: 'always', interval: 60, seconds: 12, sound: '', mode: '', volume: 0 },
  news: { feeds: ['rtp'], interval: 30, seconds: 12, count: 1, sound: '', mode: '', volume: 0 }
};
var shard = factory({ config: { get: function () { return store; }, set: function (s) { store = s; } } });
function post(sub, body) {
  return new Promise(function (resolve) {
    var res = { writeHead: function () {}, end: function (p) { resolve(p ? JSON.parse(p) : null); } };
    var req = { method: 'POST', on: function (e, f) {
      if (e === 'data') { this._d = f; }
      if (e === 'end') { var self = this; setImmediate(function () { self._d(JSON.stringify(body)); f(); }); }
    }, destroy: function () {} };
    shard.route(req, res, sub);
  });
}
function get(sub) {
  return new Promise(function (resolve) {
    shard.route({ method: 'GET', on: function () {} },
      { writeHead: function () {}, end: function (p) { resolve(JSON.parse(p)); } }, sub);
  });
}
var afterReplies = require('./after_replies');
function wait(ms) { return afterReplies(ms || 200); }
function assert(ok, msg) { if (!ok) { throw new Error('FAILED: ' + msg); } console.log('ok - ' + msg); }
function poll(m) { return post('poll', { module: m }).then(function () { return wait(300); }); }

(async function () {
  shard.start(); await wait();

  await poll('sport');
  await poll('weather');
  await poll('news');
  await poll('civ');
  var st = await get('state');
  var s = st.status;
  console.log('status: ' + JSON.stringify(s, null, 1).slice(0, 1200));

  // The source each module will consult on the next check.
  assert(s.sport.source === 'ESPN', 'sport source is ESPN (got "' + s.sport.source + '")');
  assert(s.weather.source === 'Open-Meteo', 'weather source is Open-Meteo (got "' + s.weather.source + '")');
  assert(s.news.source.indexOf('RTP Noticias (PT)') === 0, 'news source names the selected feed (got "' + s.news.source + '")');
  assert(s.civ.source === 'IPMA + ANEPC + Fogos.pt + Alerta Portugal', 'civ source lists the active sources (got "' + s.civ.source + '")');

  // The next check is a future time, after the last check of the same module.
  ['sport', 'weather', 'news', 'civ'].forEach(function (m) {
    var x = s[m];
    assert(typeof x.next === 'number' && x.next > 0, m + ' exposes a next-check timestamp (' + x.next + ')');
    assert(x.next > x.at, m + ' next check is scheduled after its last check');
  });

  // The weather provider switch changes the source on the next poll.
  await post('config', { weather: { provider: 'ipma' } });
  await poll('weather');
  st = await get('state');
  assert(st.status.weather.source === 'IPMA', 'weather source follows the provider (IPMA)');
  await post('config', { weather: { provider: 'openmeteo' } });

  shard.stop();
  console.log('\nALL GOOD');
})().catch(function (e) { console.error(e.stack); process.exit(1); });
