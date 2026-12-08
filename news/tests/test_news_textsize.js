'use strict';
// News headline text size. Normal (34 px text / 62 px lines / ~35 chars) is the default; Larger
// (40 px / 72 px / ~30 chars, the old look) is chosen with news.textSize = 'large'. An old config
// without the field and any invalid value fall back to Normal, and the panel gets a two-option
// Normal / Larger selector saved through the normal config route.
var assert = require('assert'), fs = require('fs'), path = require('path');
var news = require('../newsscene');
var scenes = require('../../shared/scenes');
var factory = require('../index.js');

// The headline elements of the card: the source name is 26 px and the age is 20 px, so the big
// lines are exactly the 34 px (Normal) or 40 px (Larger) text.
function headlines(sc) {
  return sc.els.filter(function (e) { return e.t === 'text' && (e.s === 34 || e.s === 40); });
}

var item = { title: 'Governo anuncia novas medidas para as fam\u00EDlias portuguesas', source: 'Publico (PT)', at: Date.now() - 60000 };

// 1) Normal is the default (size omitted, or 'normal'): 34 px text and 62 px lines.
var rn = news.build(item, { key: 'publico', lang: 'pt' });
assert(rn.ok, rn.error);
assert(headlines(rn.body.scene).length >= 1 && headlines(rn.body.scene).every(function (e) { return e.s === 34 && e.h === 62; }),
  'Normal (default) headline is 34 px text / 62 px lines');
var rn2 = news.build(item, { key: 'publico', lang: 'pt', size: 'normal' });
assert(rn2.ok && headlines(rn2.body.scene).every(function (e) { return e.s === 34 && e.h === 62; }),
  'size "normal" keeps the 34/62 look');

// 2) Larger: 40 px text, 72 px lines, and the card stays the same size.
var rl = news.build(item, { key: 'publico', lang: 'pt', size: 'large' });
assert(rl.ok, rl.error);
assert(headlines(rl.body.scene).length >= 1 && headlines(rl.body.scene).every(function (e) { return e.s === 40 && e.h === 72; }),
  'Larger headline is 40 px text / 72 px lines');
assert.strictEqual(rl.body.scene.area.w, 720, 'the card keeps its 720 width in both sizes');
assert.strictEqual(rl.body.scene.area.h, 360, 'the card keeps its 360 height in both sizes');

// 3) An invalid size falls back to Normal.
var ri = news.build({ title: 'Manchete', source: 'RTP' }, { key: 'x', size: 'gigantic' });
assert(ri.ok && headlines(ri.body.scene).every(function (e) { return e.s === 34; }),
  'an invalid size falls back to Normal');

// 4) A long headline still passes the strict checker in both sizes (<= 4096 bytes, <= 40 elements).
var longTitle = new Array(220).join('palavra ');
var rnLong = news.build({ title: longTitle, source: 'Google News (PT)', date: new Date().toISOString() }, { key: 'g', size: 'normal' });
assert(rnLong.ok && rnLong.bytes <= scenes.LIMITS.bytes && rnLong.elements <= scenes.LIMITS.elements,
  'Normal long headline stays within the hub limits');
var rlLong = news.build({ title: longTitle, source: 'Google News (PT)', date: new Date().toISOString() }, { key: 'g', size: 'large' });
assert(rlLong.ok && rlLong.bytes <= scenes.LIMITS.bytes && rlLong.elements <= scenes.LIMITS.elements &&
  scenes.validate(rlLong.body.scene).ok, 'Larger long headline stays within the hub limits and passes the checker');

// 5) At the larger width (~30 chars) a word that does not fit is still hyphenated, never cut.
var hyp = news.lines(new Array(35).join('a'), 30, 3);
assert(hyp.length >= 2 && /-$/.test(hyp[0]) && hyp.every(function (x) { return x.length <= 30; }),
  'a word over the large line width is hyphenated and every line stays within 30 chars');

// ---- config level: the Shard normalizes news.textSize ----
function makeShard(st) { return factory({ config: { get: function () { return st; }, set: function (s) { st = s; } } }); }
function getState(sh) {
  var out = null;
  sh.route({ method: 'GET', on: function () {} }, { writeHead: function () {}, end: function (p) { out = JSON.parse(p); } }, 'state');
  return out;
}
var store = { modules: { sport: false, weather: false, news: true }, lang: 'en',
  news: { feeds: ['gnewspt'], interval: 30, seconds: 0, count: 1, sound: '', mode: '', volume: 0 },
  football: { clubs: [] }, civ: { enabled: false } };
var shard = makeShard(store);

// 6) An old config without the field reads as Normal.
assert.strictEqual(getState(shard).config.news.textSize, 'normal', 'a config without textSize reads as Normal');

// 7) Large is kept.
store.news.textSize = 'large';
assert.strictEqual(getState(shard).config.news.textSize, 'large', 'textSize "large" is kept');

// 8) An invalid value reads as Normal (the write side rejects it below).
store.news.textSize = 'huge';
assert.strictEqual(getState(shard).config.news.textSize, 'normal', 'an invalid textSize reads as Normal');

// 9) The config route accepts "large" and rejects an unknown value.
function postConfig(sh, body) {
  return new Promise(function (resolve) {
    var res = { writeHead: function () {}, end: function (p) { resolve(p ? JSON.parse(p) : null); } };
    var req = { method: 'POST', on: function (e, f) {
      if (e === 'data') { this._d = f; }
      if (e === 'end') { var self = this; setImmediate(function () { self._d(JSON.stringify(body)); f(); }); }
    }, destroy: function () {} };
    sh.route(req, res, 'config');
  });
}
var afterReplies = require('./after_replies');
function wait(ms) { return afterReplies(ms || 50); }

// 10) ui.html: the panel has the two-option Normal / Larger selector, translated EN/PT, wired to
//     fill() and body().
var html = fs.readFileSync(path.join(__dirname, '..', 'ui.html'), 'utf8');
['id="n-text-size"', 'data-t="newsTextSize"', 'data-t="textSizeNormal"', 'data-t="textSizeLarge"',
  'newsTextSize:"Headline text"', 'textSizeNormal:"Normal"', 'textSizeLarge:"Larger"',
  'newsTextSize:"Tamanho da manchete"', 'textSizeLarge:"Maior"',
  '$("n-text-size").value = c.news.textSize', 'textSize: $("n-text-size").value'
].forEach(function (s) { assert(html.indexOf(s) >= 0, 'ui.html contains ' + s); });

(async function () {
  var ok = await postConfig(shard, { news: { textSize: 'large' } });
  assert(ok && ok.config.news.textSize === 'large', 'config route accepts "large"');
  var bad = await postConfig(shard, { news: { textSize: 'huge' } });
  assert(bad && bad.error, 'config route rejects an unknown text size');
  shard.stop();
  console.log('\nALL GOOD');
})().catch(function (e) { console.error(e.stack); process.exit(1); });
