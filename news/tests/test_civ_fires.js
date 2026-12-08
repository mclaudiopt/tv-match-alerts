'use strict';
// Fires (fogos.pt) and Alerta Portugal: district + municipality filter, on/off switches, and
// the Test button, which must send its banner at once even when every source is silent.
var https = require('https'), http = require('http');
var sent = [], fires = [], hang = false;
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
function row(title, status, place) {
  return '<div class="flex"><span class="font-semibold leading-snug">' + title + '</span><span class="inline-flex x">' + status +
    '</span></span><span class="text-[14px] text-texto-ameno">' + place + '</span></div>';
}
function serve(opt, cb) {
  if (hang && /ipma|prociv|fogos|alertaportugal/.test(opt.host)) { return; }
  if (/api\.ipma\.pt/.test(opt.host)) { return respond(cb, 200, '[]'); }
  if (/prociv\.gov\.pt/.test(opt.host)) { return respond(cb, 200, ''); }
  if (/api\.fogos\.pt/.test(opt.host)) { return respond(cb, 200, JSON.stringify({ success: true, data: fires })); }
  if (/alertaportugal\.pt/.test(opt.host)) {
    return respond(cb, 200, '<html>' + row('1101 - Inc\u00EAndio em Habita\u00E7\u00F5es \u2013 Caldas da Rainha', 'Em curso', 'Nossa Senhora do P\u00F3pulo, Caldas da Rainha, Leiria') +
      row('1101 - Inc\u00EAndio em Habita\u00E7\u00F5es \u2013 Pombal', 'Em curso', 'Pombal, Pombal, Leiria') +
      row('9115 - Opera\u00E7\u00F5es Nacionais de Assist\u00EAncia \u2013 Leiria', 'Em curso', 'Leiria, Leiria, Leiria') + '</html>');
  }
  if (opt.host === '127.0.0.1' && /notification-center/.test(opt.path)) {
    return respond(cb, 200, JSON.stringify({ enums: { sound: ['chime'] } }));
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
  modules: { sport: false, weather: false, news: false }, lang: 'pt',
  civ: { enabled: true, district: 'LRA', concelho: 'Caldas da Rainha', fires: true, alertapt: true, levels: { yellow: false, orange: true, red: true },
    anepc: false, news: false, interval: 10, seconds: 20, sound: '', mode: '', volume: 0 }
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
function wait(ms) { return afterReplies(ms || 150); }
function assert(ok, msg) { if (!ok) { throw new Error('FAILED: ' + msg); } console.log('ok - ' + msg); }
function fire(id, district, concelho, nat) {
  return { id: id, isFire: true, active: true, district: district, concelho: concelho, localidade: 'Vale', natureza: nat, status: 'Em Curso', hour: '10:00' };
}

(async function () {
  shard.start(); await wait();
  fires = [fire('1', 'Leiria', 'Caldas Da Rainha', 'Mato'), fire('2', 'Leiria', 'Pombal', 'Florestal'), fire('3', 'Aveiro', 'Caldas Da Rainha', 'Mato')];
  await post('poll', { module: 'civ', manual: false }); await wait(400);
  var st = await get('state');
  assert(st.config.civ.concelho === 'Caldas da Rainha' && st.config.civ.fires === true && st.config.civ.alertapt === true, 'concelho and both switches are in the config');
  var fg = st.civ.filter(function (a) { return a.source === 'Fogos.pt'; });
  assert(fg.length === 1 && /Mato/.test(fg[0].title), 'only the fire of the chosen district and municipality (' + fg.length + ')');
  var ap = st.civ.filter(function (a) { return a.source === 'Alerta Portugal'; });
  assert(ap.length === 1 && /Caldas da Rainha/.test(ap[0].title), 'Alerta Portugal: relevant occurrence of the municipality only (' + ap.length + ')');
  assert(sent.length === 0, 'the first read is only a baseline');

  fires.push(fire('4', 'Leiria', 'Caldas Da Rainha', 'Agricola'));
  await wait(1200);
  await post('poll', { module: 'civ', manual: true }); await wait(500);
  assert(sent.some(function (x) { return /Agricola/.test(x.message); }), 'a new fire in the municipality is announced');

  await post('config', { civ: { concelho: '' } });
  var s2 = await get('state');
  assert(s2.config.civ.concelho === '', 'an empty municipality means the whole district');

  await post('config', { civ: { fires: false, alertapt: false } });
  var s3 = await get('state');
  assert(s3.config.civ.fires === false && s3.config.civ.alertapt === false, 'both new sources can be switched off');

  // Test button: banner even if the sources never answer (no network wait). The sequence's first
  // (yellow) banner is discreet and goes through the 1 s send gap, so wait past that gap.
  hang = true; sent = [];
  await post('test', { kind: 'civ' }); await wait(1500);
  assert(sent.length >= 1 && /Teste/.test(sent[0].message || sent[0].title || ''), 'the Test button does not wait for the network');
  console.log('ALL GOOD');
  process.exit(0);
})().catch(function (e) { console.error(e); process.exit(1); });
