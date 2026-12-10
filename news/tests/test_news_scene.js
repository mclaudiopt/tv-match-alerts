'use strict';
// News scene wiring: with the hub offering scenes, a news headline goes out as a corner scene when
// the mode is empty / glass / overlay, and as the plain text banner otherwise. The text banner is
// always the fallback (an old hub without `scene` keeps today's behaviour).
var https = require('https'), http = require('http');
var scenes = require('../../shared/scenes');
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
var feedCalls = 0;
https.get = function (opt, cb) {
  if (opt.host === 'feeds.feedburner.com') {
    feedCalls++;
    return respond(cb, 200, xml('Uma manchete de teste para a cena das noticias', feedCalls));
  }
  return respond(cb, 500, '');
};
http.get = function (opt, cb) {
  if (opt.host === '127.0.0.1' && /notification-center/.test(opt.path)) {
    return respond(cb, 200, JSON.stringify({
      enums: { sound: ['chime', 'soft', 'reward', 'success', 'alert', 'rotation', 'open', 'poweron'], mode: ['banner', 'full', 'overlay', 'glass', 'panel', 'both', 'ticker'] },
      features: ['scene', 'dismiss', 'image2', 'highlight', 'sourceTime']
    }));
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
  news: { feeds: ['publico'], interval: 60, count: 3, seconds: 8, sound: false, mode: '', volume: 50 },
  football: { clubs: [] },
  civ: { enabled: false }
};
function makeShard(st) {
  return factory({ config: { get: function () { return st; }, set: function (s) { st = s; } } });
}
var shard = makeShard(store);
function post(sub, body, sh) {
  return new Promise(function (resolve) {
    var res = { writeHead: function () {}, end: function (p) { resolve(p ? JSON.parse(p) : null); } };
    var req = { method: 'POST', on: function (e, f) {
      if (e === 'data') { this._d = f; }
      if (e === 'end') { var self = this; setImmediate(function () { self._d(JSON.stringify(body)); f(); }); }
    }, destroy: function () {} };
    (sh || shard).route(req, res, sub);
  });
}
var afterReplies = require('./after_replies');
function wait(ms) { return afterReplies(ms || 1100); }
function assert(ok, msg) { if (!ok) { throw new Error('FAILED: ' + msg); } console.log('ok - ' + msg); }
async function poll() {
  sent = [];
  await post('poll', { module: 'news', manual: true }); await wait();
  return sent;
}
async function pollReal(sh) {
  sent = [];
  await post('poll', { module: 'news' }, sh); await wait();
  return sent;
}
(async function () {
  shard.start(); await wait(120);

  // Default (empty) mode = the Notification Center decides: the scene is used.
  var got = await poll();
  assert(got.length === 1, 'envia exatamente uma notificação (modo vazio)');
  assert(got[0].scene && scenes.validate(got[0].scene).ok, 'modo vazio envia a cena, válida');
  assert(got[0].lane === 'corner', 'a cena vai para o canto');
  assert(got[0].replace === 'news-publico', 'a chave da cena usa a fonte');
  assert(!('mode' in got[0]), 'o campo mode é retirado quando há cena');
  assert(got[0].title === 'Publico (PT)', 'o título continua a ser só a fonte');
  assert(got[0].message.indexOf('Uma manchete de teste') === 0, 'a manchete continua na mensagem (fallback)');

  // glass: the scene is used too (overlay shares this exact branch).
  store.news.mode = 'glass'; got = await poll();
  assert(got[0].scene && scenes.validate(got[0].scene).ok, 'modo glass envia a cena');

  // The Samsung banner and the full screen keep the plain text banner (no scene).
  store.news.mode = 'banner'; got = await poll();
  assert(!got[0].scene, 'modo banner não envia cena');
  assert(got[0].mode === 'banner', 'modo banner mantém o modo');
  store.news.mode = 'ticker'; got = await poll();
  assert(got.length > 0 && got[0].mode === 'ticker' && !got[0].scene, 'modo ticker: aviso em ticker, sem cena');
  shard.stop(); shard.start(); await wait(120);   // a fresh rate-limit window
  store.news.mode = 'full'; got = await poll();
  assert(!got[0].scene, 'modo full não envia cena');
  assert(got[0].mode === 'full', 'modo full mantém o modo');

  // sourceTime: a real headline (non-manual poll) carries its publication time only on the text
  // banner. The scene already draws the age ("há X"), so the hub's clock must not be drawn with it.
  // A fresh Shard keeps its own rate-limit window, so these two sends are not held back.
  shard.stop();
  var store2 = { modules: { sport: false, weather: false, news: true }, lang: 'pt',
    news: { feeds: ['publico'], interval: 60, count: 3, seconds: 8, sound: false, mode: '', volume: 50 },
    football: { clubs: [] }, civ: { enabled: false } };
  var shard2 = makeShard(store2);
  shard2.start(); await wait(120);
  await pollReal(shard2);                              // baseline: seeds the feed, sends nothing
  store2.news.mode = ''; got = await pollReal(shard2);
  assert(got.length === 1 && got[0].scene, 'poll real com cena');
  assert(!('sourceTime' in got[0]), 'a cena não envia sourceTime (a idade já está na cena)');
  store2.news.mode = 'banner'; got = await pollReal(shard2);
  assert(got.length === 1 && !got[0].scene, 'poll real sem cena (banner)');
  assert(typeof got[0].sourceTime === 'number' && got[0].sourceTime > 0, 'o banner de texto mantém o sourceTime');
  shard2.stop();

  console.log('\nALL GOOD');
})().catch(function (e) { console.error(e.stack); process.exit(1); });
