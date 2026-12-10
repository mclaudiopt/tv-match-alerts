'use strict';
// The "Show the source logo" switch (news.logo).
// 1) Config: on by default, news.logo:false is stored, a value that is not a boolean is ignored
//    (the previous value stays) and the user's choice travels in GET /api/state.
// 2) Migration: an old state without the key migrates with the logo on.
// 3) Sending: with the switch off a headline from a feed that has a logo goes out exactly like a
//    feed without one (no "image" in the body, no img in the scene, headline across the card).
// 4) The panel: the switch is in the News tab, with the PT and EN texts.
// The logo map itself and the with/without-logo layout are covered by test_news_logo.js.
var https = require('https'), http = require('http');
var assert = require('assert'), fs = require('fs'), path = require('path');
var logos = require('../logos');
var scenes = require('../../shared/scenes');
var factory = require('../index.js');

// ---- mocks (the same shape the other news tests use) ------------------------------------------
function emitter() {
  var h = {};
  return { on: function (e, f) { (h[e] = h[e] || []).push(f); return this; },
    emit: function (e, a) { (h[e] || []).forEach(function (f) { f(a); }); },
    setEncoding: function () {}, resume: function () {}, destroy: function () {}, statusCode: 200 };
}
function respond(cb, code, text) {
  var r = emitter(); r.statusCode = code;
  setImmediate(function () { r.emit('data', text); r.emit('end'); });
  cb(r); return r;
}
var HEADLINE = 'Manchete da RTP para o teste do logo';
function xml() {
  return '<?xml version="1.0"?><rss><channel><item><title>' + HEADLINE + '</title>' +
    '<link>https://www.rtp.pt/noticias/teste-logo</link>' +
    '<pubDate>' + new Date().toUTCString() + '</pubDate></item></channel></rss>';
}
https.get = function (opt, cb) {
  return respond(cb, opt.host === 'www.rtp.pt' ? 200 : 500, opt.host === 'www.rtp.pt' ? xml() : '');
};
http.get = function (opt, cb) {
  if (opt.host === '127.0.0.1' && /notification-center/.test(opt.path)) {
    return respond(cb, 200, JSON.stringify({
      enums: { sound: ['soft'], mode: ['banner', 'full', 'overlay', 'glass'] },
      features: ['scene', 'dismiss']
    }));
  }
  return respond(cb, 500, '');
};
var sent = [];
http.request = function (opt, cb) {
  var rq = emitter(), body = '';
  rq.write = function (d) { body += d; };
  rq.end = function () { sent.push(JSON.parse(body)); if (cb) { cb(emitter()); } };
  return rq;
};
var afterReplies = require('./after_replies');
function wait(ms) { return afterReplies(ms || 900); }

// ---- helpers -----------------------------------------------------------------------------------
function makeStore(news) {
  var s = { modules: { sport: false, weather: false, news: true }, lang: 'pt',
    news: { feeds: ['rtp'], interval: 60, count: 3, seconds: 8, sound: false, mode: '', volume: 50 },
    football: { clubs: [] }, civ: { enabled: false } };
  if (news) { Object.keys(news).forEach(function (k) { s.news[k] = news[k]; }); }
  return s;
}
// The store is swapped by the Shard on every save, so it is read through the box, never the value.
function makeShard(st) {
  var box = { st: st };
  var sh = factory({ config: { get: function () { return box.st; }, set: function (s) { box.st = s; } } });
  return { sh: sh, store: function () { return box.st; } };
}
function get(sh, sub) {
  return new Promise(function (resolve) {
    var res = { writeHead: function () {}, end: function (p) { resolve(p ? JSON.parse(p) : null); } };
    sh.route({ method: 'GET', url: '/' + sub, on: function () {}, destroy: function () {} }, res, sub);
  });
}
function post(sh, sub, body) {
  return new Promise(function (resolve) {
    var res = { writeHead: function () {}, end: function (p) { resolve(p ? JSON.parse(p) : null); } };
    var req = { method: 'POST', on: function (e, f) {
      if (e === 'data') { this._d = f; }
      if (e === 'end') { var self = this; setImmediate(function () { self._d(JSON.stringify(body)); f(); }); }
    }, destroy: function () {} };
    sh.route(req, res, sub);
  });
}
async function pollFeed(news) {
  var m = makeShard(makeStore(news));
  m.sh.start(); await wait(160);
  sent = [];
  await post(m.sh, 'poll', { module: 'news', manual: true });
  await wait(900);
  m.sh.stop();
  return sent;
}

function images(sc) { return sc.els.filter(function (e) { return e.t === 'img'; }); }
function headlines(sc) { return sc.els.filter(function (e) { return e.t === 'text' && e.s === 34; }); }

(async function () {
  // ---- 1) config ------------------------------------------------------------------------------
  var m1 = makeShard(makeStore());                     // no logo key at all: a fresh / old install
  var st1 = await get(m1.sh, 'state');
  assert.strictEqual(st1.config.news.logo, true, 'the source logo is on by default');
  assert.strictEqual(m1.store().news.logo, undefined, 'a state without the key is not rewritten by a read');

  var off = await post(m1.sh, 'config', { news: { logo: false } });
  assert(off && off.config, 'POST /api/config answers with the public config');
  assert.strictEqual(off.config.news.logo, false, 'the switch off comes back in the public config');
  assert.strictEqual(m1.store().news.logo, false, 'news.logo:false is stored');
  var st2 = await get(m1.sh, 'state');
  assert.strictEqual(st2.config.news.logo, false, 'GET /api/state carries the switch off');

  // Anything that is not a real boolean is ignored: the previous value (off) stays.
  var bad = await post(m1.sh, 'config', { news: { logo: 'no' } });
  assert.strictEqual(bad.config.news.logo, false, 'a string is ignored and the previous value stays');
  bad = await post(m1.sh, 'config', { news: { logo: 0 } });
  assert.strictEqual(bad.config.news.logo, false, 'a number is ignored and the previous value stays');
  assert.strictEqual(m1.store().news.logo, false, 'the ignored values never reach the store');

  var on = await post(m1.sh, 'config', { news: { logo: true } });
  assert.strictEqual(on.config.news.logo, true, 'the switch on comes back in the public config');
  assert.strictEqual(m1.store().news.logo, true, 'news.logo:true is stored');

  // A saved state with a value that is not a boolean falls back to the default (on).
  var m2 = makeShard(makeStore({ logo: 'yes' }));
  var st3 = await get(m2.sh, 'state');
  assert.strictEqual(st3.config.news.logo, true, 'a saved value that is not a boolean reads as on');

  // ---- 2) migration ---------------------------------------------------------------------------
  // The old combined Shard has no news.logo: the whole news block migrates, so the key is written
  // as its default and the logo stays on.
  var m3 = makeShard(makeStore());
  delete m3.store().news.logo;
  var mig = await post(m3.sh, 'migrate', { force: true, config: { news: { feeds: ['rtp'], interval: 45, count: 2 } } });
  assert(mig && mig.ok, 'the migration is accepted: ' + JSON.stringify(mig));
  assert(mig.migrated.indexOf('news') >= 0, 'the news block is migrated');
  assert.strictEqual(m3.store().news.logo, true, 'an old state without the key migrates with the logo on');
  assert.strictEqual(m3.store().news.interval, 45, 'the rest of the news block is migrated as before');
  var st4 = await get(m3.sh, 'state');
  assert.strictEqual(st4.config.news.logo, true, 'the migrated state reports the logo on');

  // ---- 3) sending -----------------------------------------------------------------------------
  // Switch off, feed with a logo: the body and the scene are the ones of a feed without a logo.
  var gotOff = await pollFeed({ logo: false });
  assert.strictEqual(gotOff.length, 1, 'one notification with the switch off');
  assert(!('image' in gotOff[0]), 'no image field when the switch is off');
  assert(!(gotOff[0].image), 'the image field is empty and dropped');
  assert(gotOff[0].scene && scenes.validate(gotOff[0].scene).ok, 'the scene is still valid');
  assert.strictEqual(images(gotOff[0].scene).length, 0, 'no img element in the scene with the switch off');
  assert(!gotOff[0].scene.els.some(function (e) { return e.src === 'image'; }), 'nothing points at the image field');
  var dot = gotOff[0].scene.els.filter(function (e) { return e.t === 'box' && e.h === 34; })[0];
  assert(dot && dot.x === 18, 'the source badge is back at the left edge');
  var head = headlines(gotOff[0].scene);
  assert(head.length >= 1, 'the headline is on the card');
  head.forEach(function (e) {
    assert.strictEqual(e.x, 18, 'the headline starts at the left edge (x ' + e.x + ')');
    assert.strictEqual(e.w, 720 - 36, 'the headline uses the whole card width');
  });
  assert.strictEqual(gotOff[0].replace, 'news-rtp', 'the replace key is unchanged');
  assert.strictEqual(gotOff[0].title, 'RTP Noticias (PT)', 'the title is still only the source');

  // Switch on (the default): the feed logo is back in the body and in the scene.
  var gotOn = await pollFeed({ logo: true });
  assert.strictEqual(gotOn.length, 1, 'one notification with the switch on');
  assert.strictEqual(gotOn[0].image, logos.logoUrl('rtp'), 'the body carries the feed logo again');
  assert.strictEqual(images(gotOn[0].scene).length, 1, 'the scene draws the logo again');
  assert.strictEqual(images(gotOn[0].scene)[0].src, 'image', 'the img source is the image field');
  assert(headlines(gotOn[0].scene).every(function (e) { return e.y >= images(gotOn[0].scene)[0].y + images(gotOn[0].scene)[0].h; }),
    'the headline moves back below the logo band');

  

  // ---- 4) the panel ---------------------------------------------------------------------------
  var html = fs.readFileSync(path.join(__dirname, '..', 'ui.html'), 'utf8');
  var src = fs.readFileSync(path.join(__dirname, '..', 'ui.src.html'), 'utf8');
  function has(text, s, msg) { assert.ok(text.indexOf(s) >= 0, msg + ' (missing: ' + s + ')'); }
  has(html, 'id="n-logo"', 'the generated panel has the switch');
  has(html, '<input type="checkbox" role="switch" id="n-logo"', 'the switch is a role=switch toggle');
  has(html, 'newsLogo:"Show the source logo"', 'English label');
  has(html, 'newsLogo:"Mostrar logo da fonte"', 'Portuguese label');
  has(html, 'newsLogoNote:"Available for RTP, BBC, Sky, CNN and ESPN"', 'English note');
  has(html, 'newsLogoNote:"Dispon\\u00EDvel para RTP, BBC, Sky, CNN e ESPN"', 'Portuguese note');
  has(html, 'logo: $("n-logo").checked', 'the panel posts news.logo');
  has(html, '$("n-logo").checked = c.news.logo !== false', 'the panel reads news.logo back');
  assert.ok(html.indexOf('{{') < 0, 'no unresolved {{...}} marker in the generated ui.html');
  has(src, 'id="n-logo"', 'the panel source has the switch too');
  has(src, 'newsLogo:"Mostrar logo da fonte"', 'the panel source has the Portuguese label');
  // The switch belongs to the News tab, not to Settings, Weather or Emergency.
  var tabStart = html.indexOf('id="tab-news"'), tabEnd = html.indexOf('id="tab-weather"');
  var at = html.indexOf('id="n-logo"');
  assert(tabStart > 0 && tabEnd > tabStart, 'the News tab is found');
  assert(at > tabStart && at < tabEnd, 'the switch is inside the News tab');

  console.log('\nALL GOOD');
})().catch(function (e) { console.error(e.stack || e.message); process.exit(1); });