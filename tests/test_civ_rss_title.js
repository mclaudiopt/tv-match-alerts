'use strict';
// The bug reported on 2026-12-02: a breaking-news headline went out as
// "Notícias ao Minuto · Roubo acaba em P" in the 40-character title, so the headline was cut in
// the middle and the message only carried the type ("Ultima hora").
// Now the title is only the source, the whole headline is the message followed by the type, and a
// headline that does not fit is cut at a word boundary with an ellipsis.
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
function xml(items) {
  var s = '<?xml version="1.0"?><rss><channel>', i;
  for (i = 0; i < items.length; i++) {
    s += '<item><title>' + items[i] + '</title><link>http://nm/' + i + '</link><pubDate>' +
      new Date().toUTCString() + '</pubDate></item>';
  }
  return s + '</channel></rss>';
}
var SHORT = 'Roubo acaba em P depois de perseguição na A1 e homem é detido em Leiria';
var LONG = 'Roubo acaba em P depois de perseguição na A1 e o homem é detido em Leiria com os objetos roubados devolvidos aos proprietários que aguardavam na esquadra esta manhã e a investigação continua para apurar a identidade de um segundo suspeito';
var civCalls = 0;
function serve(opt, cb) {
  if (opt.host === '127.0.0.1') { return respond(cb, 200, JSON.stringify({ enums: { sound: ['soft'] } })); }
  if (/api\.ipma\.pt/.test(opt.host)) { return respond(cb, 200, '[]'); }                 // no IPMA warnings
  if (/prociv\.gov\.pt/.test(opt.host)) { return respond(cb, 200, ''); }                  // no ANEPC notice
  if (/noticiasaominuto/.test(opt.host)) {
    var items = civCalls === 0 ? [] : (civCalls === 1 ? [SHORT] : [LONG]);
    civCalls++;
    return respond(cb, 200, xml(items));
  }
  return respond(cb, 500, '');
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
    anepc: true, news: true, keywords: 'roubo', interval: 10, seconds: 8, sound: false, mode: 'banner', volume: 50 }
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
var afterReplies = require('./after_replies');
// The Shard spaces banners one second apart, so each poll waits for the previous one to go out.
function wait(ms) { return afterReplies(ms || 1300); }
function assert(ok, msg) { if (!ok) { throw new Error('FAILED: ' + msg); } console.log('ok - ' + msg); }
(async function () {
  shard.start(); await wait(120);
  await post('poll', { module: 'civ' }); await wait(400);
  assert(sent.length === 0, 'a primeira leitura é apenas linha de base');

  // The reported headline: title is only the source, the headline is the message + the type
  sent = [];
  await post('poll', { module: 'civ' });
  await wait();
  console.log('sent: ' + JSON.stringify(sent));
  assert(sent.length === 1, 'a manchete nova é anunciada uma vez');
  var n1 = sent[0];
  assert(n1.title === 'Notícias ao Minuto', 'o título é só o nome da fonte: ' + n1.title);
  assert(n1.message.indexOf(SHORT) === 0, 'a manchete inteira vai na mensagem: ' + n1.message);
  assert(n1.message.slice(-14) === ' · Ultima hora', 'a mensagem continua com o tipo');
  assert(n1.message.length <= 200, 'a mensagem não excede 200 caracteres');

  // A headline over the limit is cut at a word boundary, the type always stays at the end
  sent = [];
  await post('poll', { module: 'civ' });
  await wait();
  assert(sent.length === 1, 'a manchete longa também é anunciada');
  var n2 = sent[0];
  assert(n2.title === 'Notícias ao Minuto', 'o título é só o nome da fonte');
  assert(n2.message.slice(-14) === ' · Ultima hora', 'o tipo fica no fim da mensagem');
  assert(n2.message.indexOf('\u2026') > 0, 'manchete longa cortada com reticências');
  var cutPart = n2.message.slice(0, -14);                 // the headline, cut
  assert(cutPart.slice(-1) === '\u2026', 'a manchete cortada termina em reticências');
  assert(/[\w\u00C0-\u017F]/.test(cutPart.slice(-2, -1)), 'corta em palavra inteira antes do tipo');
  assert(n2.message.length <= 200, 'a mensagem não excede 200 caracteres');

  shard.stop();
  console.log('\nALL GOOD');
})().catch(function (e) { console.error(e.stack); process.exit(1); });
