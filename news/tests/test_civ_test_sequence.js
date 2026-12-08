'use strict';
// The Proteção Civil test button now sends four made-up notices in a row, one every 8 s:
// yellow (info, discreet, no sound), orange (warn), red (alert) and a fire occurrence. Each one
// uses the civil-protection scene with the colour of its level (the fire occurrence uses the red
// palette, like a red warning) and its own replace key, so a later
// scene never replaces an earlier one. The existing button still answers {ok:true} and keeps
// working when the module is switched off.
var https = require('https'), http = require('http');
var sent = [];
function emitter() {
  var h = {};
  return { on: function (e, f) { (h[e] = h[e] || []).push(f); return this; }, emit: function (e, a) { (h[e] || []).forEach(function (f) { f(a); }); },
    setEncoding: function () {}, resume: function () {}, destroy: function () {}, statusCode: 200 };
}
https.get = http.get = function (opt, cb) {
  if (opt.host === '127.0.0.1' && /notification-center/.test(opt.path)) {
    var r = emitter(); r.statusCode = 200;
    cb(r);
    setImmediate(function () { r.emit('data', JSON.stringify({
      enums: { sound: ['chime', 'soft', 'reward', 'success', 'alert', 'rotation', 'open', 'poweron'], mode: ['banner', 'full', 'overlay', 'glass', 'panel', 'both'] },
      features: ['scene', 'dismiss']
    })); r.emit('end'); });
    return emitter();
  }
  if (/api\.ipma\.pt/.test(opt.host)) {
    var r2 = emitter(); r2.statusCode = 200;
    cb(r2);
    setImmediate(function () { r2.emit('data', '[]'); r2.emit('end'); });
    return emitter();
  }
  var r3 = emitter(); r3.statusCode = 500;
  cb(r3);
  setImmediate(function () { r3.emit('end'); });
  return emitter();
};
http.request = function (opt, cb) {
  var rq = emitter(), text = '';
  rq.write = function (t) { text += t; };
  rq.end = function () {
    sent.push(JSON.parse(text));
    var r = emitter(); r.statusCode = 200;
    cb(r);
    setImmediate(function () { r.emit('data', JSON.stringify({ ok: true, status: 'queued' })); r.emit('end'); });
  };
  return rq;
};

// Fake clock + fake setTimeout so the 8 s gaps are advanced by hand instead of waited out.
var realNow = Date.now, realSetTimeout = global.setTimeout, realClearTimeout = global.clearTimeout;
var now = 1000000, timers = [], seq = 0;
Date.now = function () { return now; };
global.setTimeout = function (f, ms) { var t = { f: f, at: now + (ms || 0), off: false, id: seq++ }; timers.push(t); return t; };
global.clearTimeout = function (t) { if (t && t.f) { t.off = true; return; } realClearTimeout(t); };
function advance(ms) {
  now += ms;
  var guard = 0;
  while (guard++ < 100) {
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

var factory = require('../index.js');
var configStore = { modules: { sport: false, weather: false, news: false }, lang: 'pt',
  civ: { enabled: true, district: 'LRA', levels: { yellow: false, orange: true, red: true },
    anepc: false, fires: false, alertapt: false, interval: 10, seconds: 0, sound: 'soft', mode: '', volume: 80 } };
function make() { return factory({ config: { get: function () { return configStore; }, set: function (s) { configStore = s; } } }); }
function route(shard, sub, method, body) {
  return new Promise(function (resolve) {
    var res = { writeHead: function () {}, end: function (p) { resolve(p ? JSON.parse(p) : null); } };
    var req = { method: method || 'GET', on: function (e, f) {
      if (e === 'data') { this._d = f; }
      if (e === 'end') { var self = this; setImmediate(function () { self._d(JSON.stringify(body || {})); f(); }); }
    }, destroy: function () {} };
    shard.route(req, res, sub);
  });
}
function test(shard) { return route(shard, 'test', 'POST', { kind: 'civ' }); }
function assert(ok, msg) { if (!ok) { throw new Error('FAILED: ' + msg); } console.log('ok - ' + msg); }

// The plate colour of each scene, as drawn by civscene.js (first box element).
var COL = { yellow: '7d6200', orange: '9a4608', red: '8f1a22', warn: '1f3f9a', fire: '8f1a22' };

(async function () {
  var s1 = make(); s1.start(); await pause();

  var res = await test(s1); await pause();
  assert(res && res.ok, 'o botão de teste responde {ok:true}');
  assert(sent.length === 1, 'a primeira notificação (amarela) sai logo (' + sent.length + ')');
  assert(sent[0].level === 'info', 'amarelo usa nível info');
  assert(!('sound' in sent[0]), 'amarelo não leva som');
  assert(sent[0].scene && sent[0].scene.els[0].c === COL.yellow, 'amarelo usa a cena amarela');
  assert(sent[0].replace === 'civ-test-yellow', 'chave do amarelo é própria');

  advance(8000); await pause();
  assert(sent.length === 2, 'laranja chega 8 s depois (' + sent.length + ')');
  assert(sent[1].level === 'warn', 'laranja usa nível warn');
  assert(sent[1].sound === 'soft', 'laranja leva o som configurado');
  assert(sent[1].scene && sent[1].scene.els[0].c === COL.orange, 'laranja usa a cena laranja');
  assert(sent[1].replace === 'civ-test-orange', 'chave do laranja é própria');

  advance(8000); await pause();
  assert(sent.length === 3, 'vermelho chega 16 s depois (' + sent.length + ')');
  assert(sent[2].level === 'alert', 'vermelho usa nível alert');
  assert(sent[2].scene && sent[2].scene.els[0].c === COL.red, 'vermelho usa a cena vermelha');
  assert(sent[2].replace === 'civ-test-red', 'chave do vermelho é própria');

  advance(8000); await pause();
  assert(sent.length === 4, 'a ocorrência chega 24 s depois (' + sent.length + ')');
  assert(sent[3].scene && sent[3].scene.els[0].c === COL.fire, 'a ocorrência usa a paleta vermelha');
  assert(sent[3].scene.area.h === 330 && !sent[3].scene.els.some(function (e) { return e.anim && e.anim.t === 'bounce'; }), 'a ocorrência não tem chamas nem área maior');
  assert(sent[3].replace === 'civ-test-fire', 'chave da ocorrência é própria');
  assert(/Fogos\.pt/.test(sent[3].title), 'a ocorrência vem do Fogos.pt');
  assert(/Inc\u00EAndio/.test(sent[3].message), 'a ocorrência é um incêndio');

  var keys = sent.map(function (x) { return x.replace; });
  assert(keys.filter(function (v, i, a) { return a.indexOf(v) === i; }).length === 4, 'as quatro chaves são todas diferentes');
  assert(sent.every(function (x) { return x.category === 'civil'; }), 'as quatro levam categoria civil');
  assert(sent.every(function (x) { return x.scene && x.lane === 'corner'; }), 'as quatro vão como cena no canto');

  s1.stop();

  // The button keeps working with the module switched off (the old behaviour).
  configStore.civ.enabled = false;
  sent = []; timers = [];
  var s2 = make(); s2.start(); await pause();
  var res2 = await test(s2); await pause();
  assert(res2 && res2.ok, 'com o módulo desligado o botão continua a responder {ok:true}');
  assert(sent.length === 1, 'com o módulo desligado a sequência começa na mesma (' + sent.length + ')');
  advance(24000); await pause();
  assert(sent.length === 4, 'com o módulo desligado saem as quatro na mesma (' + sent.length + ')');
  s2.stop();

  console.log('\nALL GOOD');
  Date.now = realNow; global.setTimeout = realSetTimeout; global.clearTimeout = realClearTimeout;
  process.exit(0);
})().catch(function (e) { console.log(e.message); Date.now = realNow; global.setTimeout = realSetTimeout; global.clearTimeout = realClearTimeout; process.exit(1); });
