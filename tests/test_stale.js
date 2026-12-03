'use strict';
// What is more than an hour old is not sent, not shown and not imported again.
var https = require('https'), http = require('http');
var sent = [], anepcDown = false, STARTED = Date.now();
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
function pt(daysAgo) {
  var d = new Date(Date.now() - daysAgo * 86400000);
  return ('0' + d.getDate()).slice(-2) + '.' + ('0' + (d.getMonth() + 1)).slice(-2) + '.' + d.getFullYear();
}
function card(day, title) {
  return '<div class="box-avisos"><div class="Tipo">Ativo</div><div class="fs-14">' + day + '</div><p class=h3-style>' + title +
    "</p>window.location.href='/pt/avisos-a-populacao/" + encodeURIComponent(title) + "/'</div>";
}
function item(title, hoursAgo) {
  return '<item><title>' + title + '</title><link>http://n/' + encodeURIComponent(title) + '</link><pubDate>' +
    new Date(STARTED - hoursAgo * 3600000).toUTCString() + '</pubDate></item>';   // a feed keeps its dates
}
function serve(opt, cb) {
  if (/api\.ipma\.pt/.test(opt.host)) {
    return respond(cb, 200, JSON.stringify([{ text: 'Chuva', awarenessTypeName: 'Chuva', idAreaAviso: 'LRA', awarenessLevelID: 'orange',
      startTime: new Date(Date.now() - 7200000).toISOString(), endTime: new Date(Date.now() - 60000).toISOString() }]));
  }
  if (/prociv\.gov\.pt/.test(opt.host)) {
    if (anepcDown) { return respond(cb, 500, ''); }
    return respond(cb, 200, card(pt(20), 'Aviso velho') + card(pt(0), 'Aviso de hoje'));
  }
  if (/noticiasaominuto/.test(opt.host)) {
    return respond(cb, 200, '<rss><channel>' + item('Filme chega aos cinemas', 0) + item('Incêndio de ontem', 11) +
      item('INEM reforça meios', 0) + '</channel></rss>');
  }
  if (opt.host === '127.0.0.1') { return respond(cb, 200, JSON.stringify({ enums: { sound: ['soft'] } })); }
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
  modules: { sport: false, weather: false, news: false }, lang: 'pt',
  civ: { enabled: true, district: 'LRA', levels: { yellow: false, orange: true, red: true },
    anepc: true, news: true, keywords: 'incêndio,INEM', interval: 10, seconds: 20, mode: 'overlay', volume: 80 }
};
function copy(o) { return JSON.parse(JSON.stringify(o)); }
function make() { return factory({ config: { get: function () { return copy(store); }, set: function (s) { store = copy(s); } } }); }
function call(shard, method, sub, body) {
  return new Promise(function (resolve) {
    var res = { writeHead: function () {}, end: function (p) { resolve(p ? JSON.parse(p) : null); } };
    var req = { method: method, on: function (e, f) {
      if (e === 'data') { this._d = f; }
      if (e === 'end') { var self = this; setImmediate(function () { if (self._d) { self._d(JSON.stringify(body || {})); } f(); }); }
    }, destroy: function () {} };
    shard.route(req, res, sub);
  });
}
var afterReplies = require('./after_replies');
function wait(ms) { return afterReplies(ms || 300); }
function assert(ok, msg) { if (!ok) { throw new Error('FAILED: ' + msg); } console.log('ok - ' + msg); }
async function poll(shard) { await call(shard, 'POST', 'poll', { module: 'civ' }); await wait(400); return call(shard, 'GET', 'state'); }

(async function () {
  // First read with ANEPC unreachable: nothing is taken as its baseline.
  anepcDown = true;
  var shard = make(); shard.start(); await wait();
  var st = await poll(shard);
  var titles = st.civ.map(function (a) { return a.title; });
  assert(titles.length === 1 && /INEM/.test(titles[0]), 'ended IPMA warning, old headline and "cinemas" are left out');
  anepcDown = false; sent = [];
  st = await poll(shard);
  assert(sent.length === 0, 'the first successful read of a source is only a baseline');
  assert(st.civ.some(function (a) { return a.title === 'Aviso de hoje'; }) && !st.civ.some(function (a) { return a.title === 'Aviso velho'; }),
    'only the ANEPC notice of today is listed');

  // One hour later (by moving the memory back) it leaves the list and a restart does not bring it back.
  shard.stop();
  Object.keys(store.civMemory.seen).forEach(function (k) { store.civMemory.seen[k] -= 3700000; });
  shard = make(); shard.start(); await wait(); sent = [];
  st = await poll(shard); st = await poll(shard);
  assert(!st.civ.some(function (a) { return a.source === 'ANEPC'; }), 'an ANEPC notice is gone one hour after it was first seen');
  assert(!sent.some(function (n) { return /Aviso de/.test(n.title); }), 'and it is never announced again');

  sent = [];
  await call(shard, 'POST', 'test', { kind: 'civ' }); await wait(500);
  assert(sent.length === 1 && /Teste/.test(sent[0].message), 'the test button sends only a made-up notice');
  assert(sent[0].title.length <= 40 && !/Teste/.test(sent[0].title), 'the title is only the source, so it is never cut');
  assert(sent[0].ttl === 3600, 'civil notices carry a ttl');
  shard.stop();
  console.log('\nALL GOOD');
})().catch(function (e) { console.error(e.stack); process.exit(1); });
