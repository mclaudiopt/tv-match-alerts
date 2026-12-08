'use strict';
// Feed logos for the news scene (9c).
// 1) The logo map: the five feeds with a file in tv-logo/tv-logos, nothing for the rest (and never
//    for a prototype key such as "constructor"), https only, at most 290 characters.
// 2) The scene: with a logo it draws one img whose src is the notify body's "image" field, on the
//    left inside the card, with the text column moved to its right; without a logo the card is
//    exactly the old one (same numbers, no img element).
// 3) The body sent to the hub: image only when the feed has a logo, and it is that logo.
var https = require('https'), http = require('http');
var assert = require('assert'), fs = require('fs'), path = require('path');
var logos = require('../logos');
var news = require('../newsscene');
var scenes = require('../../shared/scenes');
var factory = require('../index.js');

// ---- 1) the map ------------------------------------------------------------------------------
var BASE = 'https://raw.githubusercontent.com/tv-logo/tv-logos/main/countries/';
assert.strictEqual(logos.LOGO_BASE, BASE, 'the logo base is the public tv-logos countries folder');
assert.strictEqual(logos.logoUrl('rtp'), BASE + 'portugal/rtp-noticias-pt.png', 'rtp has a logo');
assert.strictEqual(logos.logoUrl('bbc'), BASE + 'united-kingdom/bbc-world-news-uk.png', 'bbc has a logo');
assert.strictEqual(logos.logoUrl('sky'), BASE + 'united-kingdom/sky-news-uk.png', 'sky has a logo');
assert.strictEqual(logos.logoUrl('cnn'), BASE + 'united-states/cnn-us.png', 'cnn has a logo');
assert.strictEqual(logos.logoUrl('espn'), BASE + 'united-states/espn-us.png', 'espn has a logo');
['publico', 'record', 'maisfutebol', 'nyt',
  'constructor', 'toString', 'hasOwnProperty', '__proto__', 'unknown', ''].forEach(function (id) {
  assert.strictEqual(logos.logoUrl(id), '', 'no logo for ' + JSON.stringify(id));
});
assert.strictEqual(logos.logoUrl(undefined), '', 'no logo for an undefined feed');
assert.strictEqual(logos.logoUrl('RTP'), '', 'the map is case-sensitive (ids are lower case)');
Object.keys(logos.LOGO_FILES).forEach(function (id) {
  var u = logos.logoUrl(id);
  assert(/^https:\/\//.test(u), 'the logo URL is https: ' + id);
  assert(u.length <= 290, 'the logo URL is at most 290 characters: ' + id);
  assert(/\.png$/.test(u), 'the logo is a PNG: ' + id);
});
assert.deepStrictEqual(Object.keys(logos.LOGO_FILES).sort(), ['ap', 'bbc', 'cmtv', 'cnn', 'espn', 'gnewspt', 'observador', 'reuters', 'rtp', 'sky', 'wsj'],
  'only the feeds with a checked public file are mapped');
assert.strictEqual(logos.logoUrl('cmtv'), BASE + 'portugal/cmtv-pt.png', 'cmtv has a logo');
Object.keys(logos.LOGO_FILES).forEach(function (id) {
  assert(typeof logos.LOGO_RATIO[id] === 'number' && logos.LOGO_RATIO[id] > 0.5, 'a measured ratio for ' + id);
});

// ---- 2) the scene ----------------------------------------------------------------------------
function els(sc) { return sc.els; }
function images(sc) { return sc.els.filter(function (e) { return e.t === 'img'; }); }
function headlineEls(sc) { return sc.els.filter(function (e) { return e.t === 'text' && (e.s === 34 || e.s === 40); }); }
var at = Date.now() - 7 * 60000;
var logo = logos.logoUrl('rtp');
var item = { title: 'Governo anuncia novas medidas para as famílias portuguesas', source: 'RTP Noticias (PT)', at: at };

var rl = news.build({ title: item.title, source: item.source, at: at, logo: logo, logoRatio: logos.logoRatio('rtp') }, { hold: 10, key: 'rtp', lang: 'pt' });
assert(rl.ok, rl.error);
var v = scenes.validate(rl.body.scene);
assert(v.ok, 'the scene with a logo passes the strict checker: ' + v.error);
assert(rl.bytes <= scenes.LIMITS.bytes, 'the scene with a logo is within the byte limit (' + rl.bytes + ')');
assert(rl.elements <= scenes.LIMITS.elements, 'the scene with a logo is within the element limit (' + rl.elements + ')');
assert(els(rl.body.scene).length <= 12, 'the scene with a logo is within the animated limit');
var im = images(rl.body.scene);
assert.strictEqual(im.length, 1, 'the scene with a logo has exactly one image');
assert.strictEqual(im[0].src, 'image', 'the img source is the notify body image field');
assert(im[0].h <= 90 && im[0].w <= 420 && Math.abs(im[0].w / im[0].h - 8.83) < 0.2, 'the logo band keeps the real shape of the RTP logo (' + im[0].w + 'x' + im[0].h + ')');
assert(im[0].x >= 18 && im[0].x + im[0].w <= rl.body.scene.area.w, 'the logo is inside the card');
assert.strictEqual(im[0].y, 18, 'the logo band is at the top of the card');
// The text starts below the logo band and keeps the full card width, so nothing is drawn over it.
assert(headlineEls(rl.body.scene).length >= 1, 'the headline is on the card');
headlineEls(rl.body.scene).forEach(function (e) {
  assert(e.y >= im[0].y + im[0].h && e.x === 18, 'the headline starts below the logo (y ' + e.y + ')');
});
// A square logo is capped at 90 px high and a wide one keeps its shape.
var sq = images(news.build({ title: item.title, source: item.source, at: at, logo: logo, logoRatio: 1 }, { hold: 10, key: 'x' }).body.scene)[0];
assert(sq.w === 90 && sq.h === 90, 'a square logo is 90 x 90');
assert.strictEqual(rl.body.scene.area.h, 360 + im[0].h + 12 - 44, 'the card grows by the logo band (it replaces the 44 px header row)');
// The card keeps the same plate and colours as before.
assert.strictEqual(rl.body.scene.area.w, 720, 'the card stays 720 wide');
assert(rl.body.scene.els.some(function (e) { return e.t === 'box' && e.c === '0b1832' && e.c2 === '173560'; }),
  'the dark blue gradient plate is unchanged');
// The scene element itself carries no URL: the address travels in the notify body (item 3).
assert(JSON.stringify(rl.body.scene).indexOf('raw.githubusercontent') < 0, 'no URL is stored inside the scene');

// Without a logo the card is exactly the old layout: no img, the dot at x 18, the source at x 46,
// the rule and the headline across W-36.
var rn = news.build({ title: item.title, source: item.source, at: at }, { hold: 10, key: 'publico', lang: 'pt' });
assert(rn.ok, rn.error);
assert.strictEqual(images(rn.body.scene).length, 0, 'without a logo there is no img element (and no empty space)');
assert.deepStrictEqual(Object.keys(rn.body).sort(), ['lane', 'replace', 'scene', 'ttl'], 'without a logo the body is the old one');
var dot = rn.body.scene.els.filter(function (e) { return e.t === 'box' && e.h === 34; })[0];   // the badge with the abbreviation (#14)
assert(dot && dot.x === 18 && dot.y === 16, 'the source badge stays at x 18');
assert(headlineEls(rn.body.scene).every(function (e) { return e.x === 18 && e.w === 720 - 36; }),
  'the headline uses the whole card width');
assert.strictEqual(rn.body.scene.els.filter(function (e) { return e.t === 'box' && e.h === 3; })[0].w, 720 - 36,
  'the rule keeps the whole card width');
// The old scene is byte-for-byte the same regardless of an invalid/absent logo value.
['', 'not a url', 'ftp://example.com/x.png'].forEach(function (bad) {
  var rb = news.build({ title: item.title, source: item.source, at: at, logo: bad }, { hold: 10, key: 'x', lang: 'pt' });
  assert(rb.ok && images(rb.body.scene).length === 0, 'an unusable logo value draws nothing: ' + JSON.stringify(bad));
  assert.strictEqual(rb.bytes, rn.bytes, 'an unusable logo leaves the old scene untouched');
});

// A long headline with a logo still fits: the narrower column reflows instead of cutting lines.
var rLong = news.build({ title: new Array(200).join('palavra '), source: 'RTP Noticias (PT)', at: at, logo: logo }, { key: 'rtp' });
assert(rLong.ok, rLong.error);
assert(rLong.bytes <= scenes.LIMITS.bytes && rLong.elements <= scenes.LIMITS.elements, 'a long headline with a logo stays within the limits');
assert(scenes.validate(rLong.body.scene).ok, 'a long headline with a logo passes the checker');

// ES5 only, ASCII source, and no logo file shipped in the repository.
var src = fs.readFileSync(path.join(__dirname, '..', 'logos.js'), 'utf8');
assert(!/\b(let|const|class|async|await|yield)\b|=>|`|\.\.\.|\?\.|\?\?/.test(src), 'logos.js is ES5');
assert(/^[\x00-\x7F]*$/.test(src), 'logos.js source is ASCII');
assert.strictEqual(fs.readdirSync(path.join(__dirname, '..')).filter(function (f) { return /\.(png|jpe?g|gif|svg)$/i.test(f); }).length, 0,
  'no image is shipped in the news folder');

// ---- 3) the body sent to the hub -------------------------------------------------------------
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
function xml(title, link) {
  return '<?xml version="1.0"?><rss><channel><item><title>' + title + '</title><link>' + link +
    '</link><pubDate>' + new Date().toUTCString() + '</pubDate></item></channel></rss>';
}
var sent = [];
var FEED = {
  'www.rtp.pt': xml('Manchete da RTP para a cena', 'https://www.rtp.pt/noticias/teste-1'),
  'feeds.feedburner.com': xml('Manchete do Publico para a cena', 'https://publico.pt/teste-1')
};
https.get = function (opt, cb) { return respond(cb, FEED[opt.host] ? 200 : 500, FEED[opt.host] || ''); };
http.get = function (opt, cb) {
  if (opt.host === '127.0.0.1' && /notification-center/.test(opt.path)) {
    return respond(cb, 200, JSON.stringify({
      enums: { sound: ['soft'], mode: ['banner', 'full', 'overlay', 'glass'] },
      features: ['scene', 'dismiss']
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
var afterReplies = require('./after_replies');
function wait(ms) { return afterReplies(ms || 900); }
function makeShard(feeds, mode) {
  var store = { modules: { sport: false, weather: false, news: true }, lang: 'pt',
    news: { feeds: feeds, interval: 60, count: 3, seconds: 8, sound: false, mode: mode || '', volume: 50 },
    football: { clubs: [] }, civ: { enabled: false } };
  return factory({ config: { get: function () { return store; }, set: function (s) { store = s; } } });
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
async function pollFeed(feed, mode) {
  var sh = makeShard([feed], mode);
  sh.start(); await wait(160);
  sent = [];
  await post(sh, 'poll', { module: 'news', manual: true });
  await wait(900);
  sh.stop();
  return sent;
}

(async function () {
  var got = await pollFeed('rtp');
  assert.strictEqual(got.length, 1, 'a headline from a feed with a logo sends one notification');
  assert.strictEqual(got[0].image, logos.logoUrl('rtp'), 'the body carries the feed logo in image');
  assert(/^https:\/\//.test(got[0].image) && got[0].image.length <= 290, 'the sent logo URL is https and <= 290 characters');
  assert(got[0].scene && scenes.validate(got[0].scene).ok, 'the sent scene is valid');
  assert(got[0].scene.els.some(function (e) { return e.t === 'img' && e.src === 'image'; }), 'the sent scene draws the logo');
  assert.strictEqual(got[0].replace, 'news-rtp', 'the replace key is unchanged');
  assert.strictEqual(got[0].title, 'RTP Noticias (PT)', 'the title is still only the source');

  var got2 = await pollFeed('publico');
  assert.strictEqual(got2.length, 1, 'a headline from a feed without a logo sends one notification');
  assert(!('image' in got2[0]), 'no image field when the feed has no logo');
  assert(!got2[0].scene.els.some(function (e) { return e.t === 'img'; }), 'no logo in the scene when the feed has no logo');
  assert.strictEqual(got2[0].replace, 'news-publico', 'the replace key is unchanged without a logo');

  // A scene with a logo only appears where the scene is used at all: the Samsung banner mode keeps
  // the plain text banner, and the body still carries the logo image for the hub.
  var got3 = await pollFeed('rtp', 'banner');
  assert.strictEqual(got3.length, 1, 'one notification in banner mode');
  assert(!got3[0].scene, 'banner mode sends no scene');
  assert.strictEqual(got3[0].image, logos.logoUrl('rtp'), 'the banner body keeps the logo image');
  assert.strictEqual(got3[0].mode, 'banner', 'banner mode is kept in the body');

  // With a logo the source name and its colour dot are not drawn (the logo says the source); without one they stay.
  var withL = news.build({ title: item.title, source: item.source, at: at, logo: logo, logoRatio: 8.83 }, { hold: 10, key: 'rtp' }).body.scene.els;
  var noL = news.build({ title: item.title, source: item.source, at: at }, { hold: 10, key: 'rtp' }).body.scene.els;
  function hasSrc(es) { return es.some(function (e) { return e.t === 'text' && e.v === item.source; }); }
  function hasDot(es) { return es.some(function (e) { return e.t === 'box' && (e.h === 34 || (e.w === 16 && e.h === 16)); }); }
  assert(!hasSrc(withL) && !hasDot(withL), 'with a logo there is no source name and no dot');
  assert(hasSrc(noL) && hasDot(noL), 'without a logo the source name and dot stay');

  console.log('\nALL GOOD');
})().catch(function (e) { console.error(e.stack || e.message); process.exit(1); });