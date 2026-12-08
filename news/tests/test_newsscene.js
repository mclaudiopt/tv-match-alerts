'use strict';
// News widget scene: a dark blue glass card with the source colour, the source name, the age and
// the whole headline in up to three big lines. Every scene passes the hub's strict checker.
var assert = require('assert'), fs = require('fs'), path = require('path');
var news = require('../newsscene');
var scenes = require('../../shared/scenes');

function texts(sc) { return sc.els.filter(function (e) { return e.t === 'text'; }).map(function (e) { return e.v; }); }
function animated(sc) { return sc.els.filter(function (e) { return !!e.anim; }); }

// A valid scene, built from a normal headline.
var at = Date.now() - 7 * 60000;
var r = news.build({ title: 'Governo anuncia novas medidas para as famílias portuguesas', source: 'Publico (PT)', at: at }, { hold: 10, key: 'publico', lang: 'pt' });
assert(r.ok, r.error);
assert(scenes.validate(r.body.scene).ok, 'scene passes the strict checker');
assert.strictEqual(r.body.scene.area.anchor, 'tr');
assert.strictEqual(r.body.scene.area.w, 720, 'the card is now 720 wide');
assert.strictEqual(r.body.scene.area.h, 360, 'the card keeps 360 tall');
assert.strictEqual(r.body.lane, 'corner');
assert.strictEqual(r.body.replace, 'news-publico');
assert(r.body.ttl > r.body.scene.hold, 'ttl outlives the hold');
assert.strictEqual(r.body.scene.hold, 10);
assert(r.bytes <= scenes.LIMITS.bytes && r.elements <= scenes.LIMITS.elements, 'within the hub byte and element limits');
assert(r.elements <= 12 && animated(r.body.scene).length === r.elements, 'every element slides (under the animated limit)');
assert(texts(r.body.scene).indexOf('Publico (PT)') >= 0, 'the source name is on the card');
assert(texts(r.body.scene).indexOf('h\u00E1 7 min') >= 0, 'the age in minutes, Portuguese');
assert(texts(r.body.scene).some(function (v) { return v.indexOf('Governo anuncia') >= 0; }), 'the headline is on the card');
// The headline is drawn a little smaller (34) so three lines still fit comfortably.
assert(r.body.scene.els.some(function (e) { return e.t === 'text' && e.s === 34; }), 'the headline is drawn at size 34');
// The source dot uses a stable palette colour.
assert(/^[0-9a-f]{6}$/.test(news.sourceColor('Publico (PT)')), 'the source colour is a valid hex');

// Same source keeps the same colour; different sources usually differ (at least the palette is respected).
assert.strictEqual(news.sourceColor('Publico (PT)'), news.sourceColor('Publico (PT)'), 'colour is stable per source');

// Age: minutes under an hour, hours above, now when there is no readable time.
assert.strictEqual(news.ageLabel(0, 'pt'), 'agora');
assert.strictEqual(news.ageLabel(0, 'en'), 'now');
assert.strictEqual(news.ageLabel(Date.now() - 5 * 60000, 'pt'), 'h\u00E1 5 min');
assert.strictEqual(news.ageLabel(Date.now() - 5 * 60000, 'en'), '5 min ago');
assert.strictEqual(news.ageLabel(Date.now() - 3 * 3600000, 'pt'), 'h\u00E1 3 h');
assert.strictEqual(news.ageLabel(Date.now() - 3 * 3600000, 'en'), '3 h ago');

// A headline is never split in half: it is cut into at most three short lines with an ellipsis.
var long = 'uma manchete muito comprida que nao cabe em tres linhas de vinte e tal caracteres cada uma e continua ainda mais para garantir que o corte acontece no fim com reticencias';
var ls = news.lines(long, 26, 3);
assert.strictEqual(ls.length, 3, 'at most three lines');
assert(ls.every(function (x) { return x.length <= 26; }), 'every line fits the width');
assert(/…$/.test(ls[ls.length - 1]), 'the last line ends with an ellipsis');

// A word that does not fit is broken with a hyphen, at least four letters on each side, instead
// of jumping a line or being cut.
assert.deepStrictEqual(news.lines('extraordinariamente', 8, 3), ['extraor-', 'dinaria-', 'mente'],
    'a long word is hyphenated with 4+ letters each side');
// A word too short to hyphenate (fewer than 4+4 letters) still jumps to the next line whole.
assert.deepStrictEqual(news.lines('abcdefgh xyz', 10, 2), ['abcdefgh', 'xyz'],
    'a short word that does not fit jumps whole, not split');

// A very long headline still builds a valid, small scene (never refused, never over the limits).
var lr = news.build({ title: new Array(300).join('palavra '), source: 'Google News (PT)', date: new Date().toISOString() }, { key: 'gnewspt' });
assert(lr.ok, lr.error);
assert(lr.bytes <= scenes.LIMITS.bytes && lr.elements <= scenes.LIMITS.elements, 'within the hub limits');

// No headline is refused.
assert(!news.build({ source: 'RTP' }, {}).ok, 'a scene without a headline is refused');

// A scene from a date string (not only ms) also reads the age.
var dr = news.build({ title: 'Manchete', source: 'BBC World (EN)', date: new Date(Date.now() - 2 * 3600000).toISOString() }, { lang: 'en', key: 'bbc' });
assert(dr.ok && texts(dr.body.scene).indexOf('2 h ago') >= 0, 'age read from the date string');

// ES5 only, no shipped logos, ASCII source.
var src = fs.readFileSync(path.join(__dirname, '..', 'newsscene.js'), 'utf8');
assert(!/\b(let|const|class|async|await|yield)\b|=>|`|\.\.\.|\?\.|\?\?/.test(src), 'newsscene.js is ES5');
assert(/^[\x00-\x7F]*$/.test(src), 'newsscene.js source is ASCII');
console.log('ALL GOOD');
