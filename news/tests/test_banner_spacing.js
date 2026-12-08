'use strict';
// Regression for the "three news in a row" burst: a banner that carries a scene says how long that
// scene stays on the screen (spacing, in ms) and the NEXT send only goes out after that time. Three
// headlines of one poll are therefore hold + 1 s apart instead of 1 s, the sport goals keep their
// plain 1 s gap, a high-priority civil-protection notice jumps ahead of the queued headlines (but
// still lets the scene on the screen finish) and the queue overflow drops routine banners, never a
// high-priority one. The last check drives news.js itself and reads the spacing it asks for.
var https = require('https'), http = require('http');
var sent = [];
function emitter() {
  var h = {};
  return { on: function (e, f) { (h[e] = h[e] || []).push(f); return this; }, emit: function (e, a) { (h[e] || []).forEach(function (f) { f(a); }); },
    setEncoding: function () {}, resume: function () {}, destroy: function () {}, statusCode: 200 };
}
https.get = http.get = function (opt, cb) {
  if (opt.host === '127.0.0.1' && /notification-center/.test(opt.path)) {
    var r = emitter(); r.statusCode = 200; cb(r);
    setImmediate(function () {
      r.emit('data', JSON.stringify({
        enums: { sound: ['chime', 'soft', 'alert', 'rotation'], mode: ['banner', 'full', 'overlay', 'glass'] },
        features: ['scene', 'dismiss', 'sourceTime']
      }));
      r.emit('end');
    });
    return emitter();
  }
  var r2 = emitter(); r2.statusCode = 200; cb(r2);
  setImmediate(function () { r2.emit('data', '{}'); r2.emit('end'); });
  return emitter();
};
http.request = function (opt, cb) {
  var rq = emitter(), text = '';
  rq.write = function (t) { text += t; };
  rq.end = function () {
    var body = {};
    try { body = JSON.parse(text) || {}; } catch (e) { body = {}; }
    sent.push({ title: body.title, at: Date.now(), priority: body.priority || '', category: body.category || '' });
    var r = emitter(); r.statusCode = 200; if (cb) { cb(r); }
    setImmediate(function () { r.emit('data', JSON.stringify({ ok: true, status: 'queued' })); r.emit('end'); });
  };
  return rq;
};

// Fake clock + fake setTimeout so the gaps are advanced by hand instead of waited out.
var realNow = Date.now, realSetTimeout = global.setTimeout, realClearTimeout = global.clearTimeout;
var now = 1000000, timers = [], seq = 0;
Date.now = function () { return now; };
global.setTimeout = function (f, ms) { var t = { f: f, at: now + (ms || 0), off: false, id: seq++ }; timers.push(t); return t; };
global.clearTimeout = function (t) { if (t && t.f) { t.off = true; return; } realClearTimeout(t); };
function advance(ms) {
  now += ms;
  var guard = 0;
  while (guard++ < 5000) {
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

var createCore = require('../../shared/core');
function make() {
  return createCore({ pollers: {}, all: [], isEnabled: function () { return true; }, status: {}, dir: __dirname, source: 'test-spacing' });
}
function fresh() { sent = []; now = 1000000; timers = []; seq = 0; }
function assert(ok, msg) { if (!ok) { throw new Error('FAILED: ' + msg); } console.log('ok - ' + msg); }
function gaps() {
  var out = [], i;
  for (i = 1; i < sent.length; i++) { out.push(sent[i].at - sent[i - 1].at); }
  return out;
}
function news(title, hold) { return { category: 'news', spacing: (hold + 1) * 1000 }; }

(async function () {
  // 1) Three headlines of one poll (news.count = 3, hold 12 s): sends must be hold + 1 s apart.
  var c1 = make(); fresh(); c1.start(); await pause();
  c1.banner('Observador', 'n1', 'info', '', 12, news('n1', 12));
  advance(1000);
  c1.banner('Observador', 'n2', 'info', '', 12, news('n2', 12));
  advance(1000);
  c1.banner('Observador', 'n3', 'info', '', 12, news('n3', 12));
  advance(11000);
  assert(sent.length === 2 && sent[1].at - sent[0].at === 13000,
    'the second headline only goes out when the first scene is over (' + sent.length + ')');
  advance(13000);
  assert(sent.length === 3, 'the three headlines are all delivered (' + sent.length + ')');
  var g1 = gaps();
  assert(g1.length === 2 && g1.every(function (g) { return g >= 13000; }),
    'news scenes are kept hold + 1 s apart (' + g1.join(', ') + ')');
  assert(g1[0] === 13000 && g1[1] === 13000,
    'both gaps are exactly hold + 1 s');
  c1.stop();

  // 2) Sport goals do not change: the plain 1 s gap, never the scene hold.
  var c2 = make(); fresh(); c2.start(); await pause();
  c2.banner('Golo', 'g1', 'ok', '', 8, { category: 'goal' });
  advance(1000);
  c2.banner('Golo', 'g2', 'ok', '', 8, { category: 'goal' });
  advance(1000);
  c2.banner('Golo', 'g3', 'ok', '', 8, { category: 'goal' });
  advance(40000); await pause();
  assert(sent.length === 3, 'the three goals are delivered (' + sent.length + ')');
  var g2 = gaps();
  assert(g2.length === 2 && g2.every(function (g) { return g >= 1000 && g < 13000; }),
    'goals keep only the 1 s gap (' + g2.join(', ') + ')');
  c2.stop();

  // 3) A high-priority civil-protection notice jumps ahead of the queued headlines, after the scene
  //    that is already on the screen has had its time.
  var c3 = make(); fresh(); c3.start(); await pause();
  c3.banner('Observador', 'n1', 'info', '', 12, news('n1', 12));
  advance(1000); c3.banner('Observador', 'n2', 'info', '', 12, news('n2', 12));
  advance(1000); c3.banner('Observador', 'n3', 'info', '', 12, news('n3', 12));
  advance(1000); c3.banner('Protecao Civil', 'ALERTA', 'alert', '', 30, { category: 'civil', priority: 'high', spacing: 9000 });
  advance(10000);
  assert(sent.length === 2 && sent[1].title === 'Protecao Civil' && sent[1].priority === 'high',
    'the high-priority warning goes before the queued headlines');
  assert(sent[1].at - sent[0].at >= 13000, 'the warning still waited for the first scene to finish (' + (sent[1].at - sent[0].at) + ' ms)');
  advance(9000);
  assert(sent.length === 3, 'the queued headlines follow after the warning');
  advance(13000);
  assert(sent.length === 4, 'all four notices go out (' + sent.length + ')');
  c3.stop();

  // 4) Two high-priority notices in a row do not wait for each other ("excepto se também for alta").
  var c4 = make(); fresh(); c4.start(); await pause();
  c4.banner('Observador', 'n1', 'info', '', 12, news('n1', 12));
  advance(13000);
  c4.banner('Civ1', 'H1', 'alert', '', 30, { category: 'civil', priority: 'high', spacing: 9000 });
  c4.banner('Civ2', 'H2', 'alert', '', 30, { category: 'civil', priority: 'high', spacing: 9000 });
  await pause();
  assert(sent.length === 3 && sent[1].title === 'Civ1' && sent[2].title === 'Civ2' && sent[2].at === sent[1].at,
    'a second emergency does not wait on the first');
  c4.stop();

  // 5) A full queue drops the oldest routine banner, never a new high-priority one.
  var c5 = make(); fresh(); c5.start(); await pause();
  c5.banner('N', 'base', 'info', '', 12, news('base', 12));
  for (var i = 0; i < 20; i++) { c5.banner('N', 'old' + i, 'info', '', 12, news('old' + i, 12)); }
  c5.banner('Civ', 'KEEP', 'alert', '', 30, { category: 'civil', priority: 'high', spacing: 9000 });
  advance(40000); await pause();
  assert(sent.some(function (x) { return x.title === 'Civ'; }), 'a high-priority notice survives an overflowed queue');
  assert(sent[1].title === 'Civ', 'and it is delivered right after the scene on the screen');
  c5.stop();

  // 6) news.js asks for exactly (hold + 1) * 1000 ms when it sends a scene; a plain banner asks 0.
  var recorded = [];
  var cfgObj = { lang: 'en', modules: { weather: false, news: true },
    news: { feeds: ['f1'], interval: 30, seconds: 12, count: 3, sound: '', mode: '', volume: 0, textSize: 'normal' } };
  var newsApi = require('../news')({
    getUrl: function (url, headers, parse, cb) { cb(null, rss); },
    clean: function (s, m) { return String(s == null ? '' : s).replace(/[\x00-\x1f]/g, ' ').slice(0, m || 180); },
    cutWord: function (s) { return String(s == null ? '' : s); },
    stripTags: function (s) { return String(s == null ? '' : s).replace(/<[^>]+>/g, ' '); },
    byId: function (list, id) { var k; for (k = 0; k < list.length; k++) { if (list[k].id === id) { return list[k]; } } return null; },
    FEEDS: [{ id: 'f1', name: 'Feed 1', url: 'x' }], MAX_FEEDS: 12,
    TXT: { en: { test: 'Test', news: 'News' }, pt: { test: 'Teste', news: 'Notícias' } }, E: { news: '' },
    banner: function (title, msg, level, icon, seconds, opts) { recorded.push(opts); },
    addLog: function () {}, cfg: function () { return cfgObj; }, status: { news: {} }, schedule: function () {},
    persistHistory: function () {}, isRunning: function () { return true; },
    hasScene: function () { return true; },
    newsscene: { build: function (item, o) { return { ok: true, body: { hold: o.hold } }; } }
  });
  var rss = '<?xml version="1.0"?><rss><channel>' +
    '<item><title>Manchete um</title><link>http://f/1</link><pubDate>' + new Date().toUTCString() + '</pubDate></item>' +
    '<item><title>Manchete dois</title><link>http://f/2</link><pubDate>' + new Date().toUTCString() + '</pubDate></item>' +
    '<item><title>Manchete tres</title><link>http://f/3</link><pubDate>' + new Date().toUTCString() + '</pubDate></item>' +
    '</channel></rss>';
  fresh();
  newsApi.load({ f1: ['http://f/old'] });
  newsApi.pollNews(false);
  advance(1000); advance(1000);
  assert(recorded.length === 3, 'news.js sends the three fresh headlines (' + recorded.length + ')');
  assert(recorded.every(function (o) { return o.spacing === 13000; }),
    'news.js asks for (hold 12 + 1) * 1000 ms of spacing (' + recorded.map(function (o) { return o.spacing; }).join(',') + ')');

  // 7) A headline is shown as the plain text banner (no scene) -> no spacing, so it never holds back
  //    a later plain banner (this is what keeps the existing banner-mode polls working).
  recorded = [];
  cfgObj.news.mode = 'banner';
  newsApi.load({ f1: ['http://f/a', 'http://f/b', 'http://f/c'] });
  newsApi.pollNews(false);
  advance(1000); advance(1000);
  assert(recorded.length === 3 && recorded.every(function (o) { return o.spacing === 0; }),
    'a plain text banner (no scene) asks for no spacing');

  console.log('\nALL GOOD');
  Date.now = realNow;
  global.setTimeout = realSetTimeout;
  global.clearTimeout = realClearTimeout;
  process.exit(0);
})().catch(function (e) {
  console.error(e.stack || e.message);
  Date.now = realNow;
  global.setTimeout = realSetTimeout;
  global.clearTimeout = realClearTimeout;
  process.exit(1);
});
