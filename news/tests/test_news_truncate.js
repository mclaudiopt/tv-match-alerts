'use strict';
// News headline truncation: title = feed name only, message = full headline (max 200 chars,
// cut at a word boundary with an ellipsis). Accents and emoji are never split.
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
function xml(title, n) {
  return '<?xml version="1.0"?><rss><channel><item><title>' + title + '</title><link>https://publico.pt/' + n +
    '</link><pubDate>' + new Date().toISOString() + '</pubDate></item></channel></rss>';
}
// The three headlines: long but under the limit, over the limit, accents and emoji.
var HEADS = [
  'Esta e uma manchete muito longa que excede os sessenta caracteres para testar se fica inteira na mensagem',
  'Manchete extremamente longa que passa os duzentos caracteres e deve ser cortada numa palavra inteira com reticencias no final para que nao parta palavras nem acentos ou emojis como este 🚀 e continuar com mais texto ate ultrapassar o limite',
  'Notícia com acentuação 🇵🇹 e emoji 🚀 que não deve partir'
];
var feedCalls = 0;
// The feed is HTTPS: it must be answered through https.get, not http.get.
https.get = function (opt, cb) {
  if (opt.host === 'feeds.feedburner.com') {
    var i = feedCalls < HEADS.length ? feedCalls : HEADS.length - 1;
    feedCalls++;
    return respond(cb, 200, xml(HEADS[i], i + 1));
  }
  return respond(cb, 500, '');
};
http.get = function (opt, cb) {
  if (opt.host === '127.0.0.1' && /notification-center/.test(opt.path)) {
    return respond(cb, 200, JSON.stringify({ enums: { sound: ['chime','soft','reward','success','alert','rotation','open','poweron','golo'] } }));
  }
  return respond(cb, 500, '');
};
http.request = function (opt, cb) {
  var rq = emitter(), body = '';
  rq.write = function (d) { body += d; };
  rq.end = function () { sent.push(JSON.parse(body)); if (cb) { cb(emitter()); } };
  return rq;
};
var factory = require('../index.js');
var store = {
  modules: { sport: false, weather: false, news: true }, lang: 'pt',
  news: { feeds: ['publico'], interval: 60, count: 3, seconds: 8, sound: false, mode: 'banner', volume: 50 },
  football: { clubs: [] },
  civ: { enabled: false }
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
function wait(ms) { return afterReplies(ms || 1100); }
function assert(ok, msg) { if (!ok) { throw new Error('FAILED: ' + msg); } console.log('ok - ' + msg); }
(async function () {
  shard.start(); await wait(120);
  // Test 1: a headline longer than 60 chars is whole in the message, the title is only the source
  sent = [];
  await post('poll', { module: 'news', manual: true }); await wait();
  console.log('sent: ' + JSON.stringify(sent));
  assert(sent.length === 1, 'envia exatamente uma notificação');
  var n1 = sent[0];
  assert(n1.title === 'Publico (PT)', 'título é só o nome da fonte: ' + n1.title);
  assert(n1.message.indexOf(HEADS[0]) === 0, 'manchete inteira na mensagem (mais de 60 chars): ' + n1.message);
  assert(HEADS[0].length > 60 && HEADS[0].length <= 200, 'a manchete de teste tem mais de 60 e cabe nos 200');
  assert(n1.message.length <= 200, 'mensagem não excede 200 caracteres');
  assert(n1.category === 'news', 'categoria é news');

  // Test 2: a headline over 200 chars is cut at a word boundary with an ellipsis
  sent = [];
  await post('poll', { module: 'news', manual: true }); await wait();
  assert(sent.length === 1, 'envia exatamente uma notificação para manchete > 200');
  var n2 = sent[0];
  assert(n2.title === 'Publico (PT)', 'título é só o nome da fonte');
  assert(HEADS[1].length > 200, 'a manchete de teste passa dos 200 caracteres');
  assert(n2.message.slice(-1) === '\u2026', 'termina com reticências (ellipsis)');
  assert(n2.message.length <= 200, 'mensagem não excede 200 caracteres');
  // The character before the ellipsis must be alphanumeric: no word is split in half
  var lastChar = n2.message.slice(0, -1).slice(-1);
  assert(/[\w\u00C0-\u017F]/.test(lastChar), 'corta em palavra inteira (último char antes de … é alfanumérico)');

  // Test 3: accents and emoji are not split
  sent = [];
  await post('poll', { module: 'news', manual: true }); await wait();
  assert(sent.length === 1, 'envia exatamente uma notificação para acentos/emoji');
  var n3 = sent[0];
  assert(n3.title === 'Publico (PT)', 'título é só o nome da fonte');
  assert(n3.message === HEADS[2], 'acentos e emoji preservados, mensagem intacta: ' + n3.message);
  assert(n3.message.indexOf('Notícia') >= 0 && n3.message.indexOf('acentuação') >= 0, 'acentos preservados');
  assert(n3.message.indexOf('🇵🇹') >= 0 && n3.message.indexOf('🚀') >= 0, 'emoji preservado');
  assert(n3.message.indexOf('\u2026') < 0, 'como não passou 200, não tem reticências');

  shard.stop();
  console.log('\nALL GOOD');
})().catch(function (e) { console.error(e.stack); process.exit(1); });
